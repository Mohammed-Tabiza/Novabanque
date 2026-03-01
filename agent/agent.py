"""
NovaBanque — Agent bancaire IA
Construit avec Google ADK + AG-UI Protocol + CopilotKit

Architecture :
- LlmAgent (Google ADK) avec Gemini comme modèle
- ADKAgent middleware pour le protocole AG-UI
- FastAPI pour exposer l'endpoint HTTP
- BankingState (Pydantic) synchronisé avec le frontend React via CopilotKit
"""

import json
import os
import random
import signal
import sqlite3
import uvicorn
from datetime import datetime, timedelta
from typing import Optional, List
from uuid import uuid4

# ── Patch critique : forcer le SDK openai vers Ollama AVANT tout import ADK ──
# Le SDK Python openai (>= 1.x) lit OPENAI_API_KEY et OPENAI_BASE_URL
# au moment de l'import. Sans ce patch, adk_agui_middleware instancie un
# client pointant vers api.openai.com et provoque l'erreur 401.
_ollama_base = os.getenv("LITELLM_API_BASE", "http://localhost:11434")
os.environ.setdefault("OPENAI_API_KEY", os.getenv("LITELLM_API_KEY", "ollama"))
os.environ.setdefault("OPENAI_BASE_URL", _ollama_base.rstrip("/") + "/v1")

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from google.adk.agents import LlmAgent
from google.adk.agents.callback_context import CallbackContext
from google.adk.models.lite_llm import LiteLlm
from google.adk.tools import FunctionTool
from adk_agui_middleware import SSEService, register_agui_endpoint
from adk_agui_middleware.data_model.config import PathConfig, RunnerConfig
from adk_agui_middleware.data_model.context import ConfigContext

# Windows does not expose SIGHUP; middleware expects it.
if not hasattr(signal, "SIGHUP"):
    signal.SIGHUP = signal.SIGINT  # type: ignore[attr-defined]

# ── Shared State Model ───────────────────────────────────────────
# Ce modèle Pydantic est synchronisé bidirectionnellement avec le
# frontend React via le protocole AG-UI et CopilotKit useCoAgent()

class Account(BaseModel):
    id: str
    label: str
    iban: str
    balance: float
    currency: str = "EUR"
    type: str  # current, savings, joint, business
    lastActivity: str

class Transaction(BaseModel):
    id: str
    accountId: str
    date: str
    label: str
    amount: float
    category: str
    counterparty: str
    status: str  # completed, pending, rejected
    reference: Optional[str] = None

class Beneficiary(BaseModel):
    id: str
    name: str
    iban: str
    bank: str

class StandingOrder(BaseModel):
    id: str
    label: str
    beneficiaryId: str
    beneficiaryName: str
    amount: float
    frequency: str  # weekly, monthly, quarterly, annual
    nextExecution: str
    status: str  # active, paused, cancelled

class PendingTransfer(BaseModel):
    fromAccountId: str
    tobeneficiaryId: str
    toBeneficiaryName: str
    toIban: str
    amount: float
    label: str
    scheduledDate: Optional[str] = None

class AnalyticsData(BaseModel):
    monthlyExpenses: List[dict]
    categoryBreakdown: List[dict]

class BankingState(BaseModel):
    currentView: str = "dashboard"
    selectedAccountId: Optional[str] = None
    accounts: List[Account] = []
    transactions: List[Transaction] = []
    beneficiaries: List[Beneficiary] = []
    standingOrders: List[StandingOrder] = []
    pendingTransfer: Optional[PendingTransfer] = None
    transferStatus: str = "idle"
    notification: Optional[str] = None
    notificationType: Optional[str] = None
    analyticsData: Optional[AnalyticsData] = None


class AddTransactionInput(BaseModel):
    accountId: str
    label: str
    amount: float
    category: str
    counterparty: str
    status: str = "completed"
    date: Optional[str] = None


# ── Mock Data Factory ────────────────────────────────────────────

DB_PATH = os.path.join(os.path.dirname(__file__), "novabanque.db")
MAIN_ACCOUNT_ID = "acc-main"
UI_STATE_KEY = "global"


def get_db_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_database() -> None:
    with get_db_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS accounts (
                id TEXT PRIMARY KEY,
                label TEXT NOT NULL,
                iban TEXT NOT NULL,
                balance REAL NOT NULL,
                currency TEXT NOT NULL,
                type TEXT NOT NULL,
                lastActivity TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS beneficiaries (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                iban TEXT NOT NULL,
                bank TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS transactions (
                id TEXT PRIMARY KEY,
                accountId TEXT NOT NULL,
                date TEXT NOT NULL,
                label TEXT NOT NULL,
                amount REAL NOT NULL,
                category TEXT NOT NULL,
                counterparty TEXT NOT NULL,
                status TEXT NOT NULL,
                reference TEXT
            );

            CREATE TABLE IF NOT EXISTS standing_orders (
                id TEXT PRIMARY KEY,
                label TEXT NOT NULL,
                beneficiaryId TEXT NOT NULL,
                beneficiaryName TEXT NOT NULL,
                amount REAL NOT NULL,
                frequency TEXT NOT NULL,
                nextExecution TEXT NOT NULL,
                status TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ui_state (
                id TEXT PRIMARY KEY,
                state_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )


def seed_database_if_empty() -> None:
    with get_db_connection() as conn:
        row = conn.execute("SELECT COUNT(*) AS count FROM accounts").fetchone()
        if row and row["count"] > 0:
            return

        accounts = generate_mock_accounts()
        beneficiaries = generate_mock_beneficiaries()
        transactions = generate_mock_transactions(accounts)
        standing_orders = generate_mock_standing_orders(beneficiaries)

        conn.executemany(
            """
            INSERT INTO accounts (id, label, iban, balance, currency, type, lastActivity)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (a.id, a.label, a.iban, a.balance, a.currency, a.type, a.lastActivity)
                for a in accounts
            ],
        )
        conn.executemany(
            "INSERT INTO beneficiaries (id, name, iban, bank) VALUES (?, ?, ?, ?)",
            [(b.id, b.name, b.iban, b.bank) for b in beneficiaries],
        )
        conn.executemany(
            """
            INSERT INTO transactions (id, accountId, date, label, amount, category, counterparty, status, reference)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    tx.id,
                    tx.accountId,
                    tx.date,
                    tx.label,
                    tx.amount,
                    tx.category,
                    tx.counterparty,
                    tx.status,
                    tx.reference,
                )
                for tx in transactions
            ],
        )
        conn.executemany(
            """
            INSERT INTO standing_orders (id, label, beneficiaryId, beneficiaryName, amount, frequency, nextExecution, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    so.id,
                    so.label,
                    so.beneficiaryId,
                    so.beneficiaryName,
                    so.amount,
                    so.frequency,
                    so.nextExecution,
                    so.status,
                )
                for so in standing_orders
            ],
        )


def load_data_from_database() -> tuple[List[Account], List[Beneficiary], List[Transaction], List[StandingOrder]]:
    with get_db_connection() as conn:
        account_rows = conn.execute("SELECT * FROM accounts ORDER BY label").fetchall()
        beneficiary_rows = conn.execute("SELECT * FROM beneficiaries ORDER BY name").fetchall()
        transaction_rows = conn.execute("SELECT * FROM transactions ORDER BY date DESC, id DESC").fetchall()
        standing_order_rows = conn.execute("SELECT * FROM standing_orders ORDER BY label").fetchall()

    accounts = [Account(**dict(row)) for row in account_rows]
    if not accounts:
        return ([], [], [], [])

    # Single-account mode for coherent UX.
    primary_account = next((acc for acc in accounts if acc.id == MAIN_ACCOUNT_ID), accounts[0])
    transactions = [
        Transaction(**dict(row))
        for row in transaction_rows
        if row["accountId"] == primary_account.id
    ]

    return (
        [primary_account],
        [Beneficiary(**dict(row)) for row in beneficiary_rows],
        transactions,
        [StandingOrder(**dict(row)) for row in standing_order_rows],
    )


def build_state_from_database() -> BankingState:
    accounts, beneficiaries, transactions, standing_orders = load_data_from_database()
    return BankingState(
        currentView="dashboard",
        accounts=accounts,
        transactions=transactions,
        beneficiaries=beneficiaries,
        standingOrders=standing_orders,
        selectedAccountId=accounts[0].id if accounts else None,
        notification="Données bancaires chargées avec succès",
        notificationType="success",
    )


def save_ui_state_snapshot(state: BankingState) -> None:
    with get_db_connection() as conn:
        conn.execute(
            """
            INSERT INTO ui_state (id, state_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              state_json = excluded.state_json,
              updated_at = excluded.updated_at
            """,
            (UI_STATE_KEY, state.model_dump_json(), datetime.now().isoformat()),
        )


def load_ui_state_snapshot() -> Optional[BankingState]:
    with get_db_connection() as conn:
        row = conn.execute(
            "SELECT state_json FROM ui_state WHERE id = ?",
            (UI_STATE_KEY,),
        ).fetchone()
    if not row:
        return None
    try:
        payload = json.loads(row["state_json"])
        if not isinstance(payload, dict):
            return None
        return BankingState(**payload)
    except (json.JSONDecodeError, ValueError, TypeError):
        return None


def ensure_ui_state_seeded() -> None:
    snapshot = load_ui_state_snapshot()
    if snapshot and snapshot.accounts:
        return
    save_ui_state_snapshot(build_state_from_database())


def create_transaction_in_database(payload: AddTransactionInput) -> tuple[Transaction, Account]:
    with get_db_connection() as conn:
        account_row = conn.execute(
            "SELECT * FROM accounts WHERE id = ?",
            (payload.accountId,),
        ).fetchone()
        if not account_row:
            account_row = conn.execute("SELECT * FROM accounts ORDER BY label LIMIT 1").fetchone()
        if not account_row:
            raise HTTPException(status_code=404, detail=f"Compte introuvable: {payload.accountId}")

        account = Account(**dict(account_row))
        operation_amount = round(payload.amount, 2)
        new_balance = account.balance + operation_amount
        tx_date = payload.date or datetime.now().date().isoformat()
        tx_id = f"tx-manual-{uuid4().hex[:10]}"
        reference = f"MAN{random.randint(100000, 999999)}"

        conn.execute(
            """
            INSERT INTO transactions (id, accountId, date, label, amount, category, counterparty, status, reference)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                tx_id,
                account.id,
                tx_date,
                payload.label,
                operation_amount,
                payload.category,
                payload.counterparty,
                payload.status,
                reference,
            ),
        )
        conn.execute(
            "UPDATE accounts SET balance = ?, lastActivity = ? WHERE id = ?",
            (new_balance, datetime.now().isoformat(), account.id),
        )

        updated_account_row = conn.execute(
            "SELECT * FROM accounts WHERE id = ?",
            (account.id,),
        ).fetchone()

    transaction = Transaction(
        id=tx_id,
        accountId=account.id,
        date=tx_date,
        label=payload.label,
        amount=operation_amount,
        category=payload.category,
        counterparty=payload.counterparty,
        status=payload.status,
        reference=reference,
    )
    updated_account = Account(**dict(updated_account_row))  # type: ignore[arg-type]
    return transaction, updated_account


def generate_mock_accounts() -> List[Account]:
    return [
        Account(
            id=MAIN_ACCOUNT_ID,
            label="Compte Courant Principal",
            iban="FR7630001007941234567890185",
            balance=12_847.63,
            currency="EUR",
            type="current",
            lastActivity=(datetime.now() - timedelta(days=1)).isoformat(),
        ),
    ]

def generate_mock_transactions(accounts: List[Account]) -> List[Transaction]:
    txs = []
    categories = ["Alimentation", "Transport", "Loisirs", "Logement", "Santé", "Services", "Épargne"]
    counterparties = [
        "Carrefour Market", "SNCF Voyages", "Netflix", "EDF Particuliers",
        "Pharmacie du Marché", "Amazon", "Spotify", "Orange Mobile",
        "Lidl", "Décathlon", "Fnac", "Uber Eats",
    ]

    base_date = datetime.now()
    for acc in accounts:
        for i in range(20):
            is_credit = random.random() < 0.2
            amount = round(random.uniform(5, 850), 2)
            if is_credit:
                amount = round(random.uniform(500, 3500), 2)
                label = "Virement reçu"
                counterparty = "Employeur SARL Dupont"
                category = "Revenus"
            else:
                amount = -amount
                counterparty = random.choice(counterparties)
                category = random.choice(categories)
                label = f"Achat {counterparty}"

            date = (base_date - timedelta(days=random.randint(0, 45))).date()
            txs.append(Transaction(
                id=f"tx-{acc.id}-{i:03d}",
                accountId=acc.id,
                date=date.isoformat(),
                label=label,
                amount=amount,
                category=category,
                counterparty=counterparty,
                status=random.choice(["completed", "completed", "completed", "pending"]),
                reference=f"REF{random.randint(100000, 999999)}",
            ))
    return txs

def generate_mock_beneficiaries() -> List[Beneficiary]:
    return [
        Beneficiary(id="ben-001", name="Marie Dupont", iban="FR7614508035983758456789025", bank="BNP Paribas"),
        Beneficiary(id="ben-002", name="Pierre Martin", iban="FR7617569000708975314206512", bank="Société Générale"),
        Beneficiary(id="ben-003", name="Loyer Appartement", iban="FR7620041010124530610236205", bank="Crédit Agricole"),
        Beneficiary(id="ben-004", name="Assurance Allianz", iban="FR7610096180450006255827260", bank="Banque Postale"),
        Beneficiary(id="ben-005", name="Famille Leclerc", iban="FR7610278086351572842087930", bank="CIC"),
    ]

def generate_mock_standing_orders(beneficiaries: List[Beneficiary]) -> List[StandingOrder]:
    return [
        StandingOrder(
            id="so-001",
            label="Loyer mensuel",
            beneficiaryId="ben-003",
            beneficiaryName="Loyer Appartement",
            amount=1_250.00,
            frequency="monthly",
            nextExecution=(datetime.now().replace(day=1) + timedelta(days=32)).replace(day=1).date().isoformat(),
            status="active",
        ),
        StandingOrder(
            id="so-002",
            label="Assurance habitation",
            beneficiaryId="ben-004",
            beneficiaryName="Assurance Allianz",
            amount=82.50,
            frequency="monthly",
            nextExecution=(datetime.now().replace(day=15) + timedelta(days=30)).date().isoformat(),
            status="active",
        ),
        StandingOrder(
            id="so-003",
            label="Épargne mensuelle",
            beneficiaryId="ben-001",
            beneficiaryName="Marie Dupont",
            amount=500.00,
            frequency="monthly",
            nextExecution=(datetime.now() + timedelta(days=10)).date().isoformat(),
            status="active",
        ),
        StandingOrder(
            id="so-004",
            label="Abonnement gym",
            beneficiaryId="ben-005",
            beneficiaryName="Famille Leclerc",
            amount=39.99,
            frequency="monthly",
            nextExecution=(datetime.now() + timedelta(days=7)).date().isoformat(),
            status="paused",
        ),
    ]


init_database()
seed_database_if_empty()
ensure_ui_state_seeded()

# ── Agent Tools ──────────────────────────────────────────────────
# Ces tools sont appelés par l'agent LLM pour modifier l'état partagé.
# Le frontend React voit les changements en temps réel via AG-UI.

STATE_KEYS = ("default", "banking_agent")


def _normalize_state_payload(payload: object) -> dict:
    if isinstance(payload, dict):
        return payload
    if isinstance(payload, str):
        try:
            parsed = json.loads(payload)
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            return {}
    return {}


def get_banking_state(context: CallbackContext) -> BankingState:
    for key in STATE_KEYS:
        payload = _normalize_state_payload(context.state.get(key, {}))
        if payload:
            try:
                state = BankingState(**payload)
                if state.accounts or state.transactions or state.beneficiaries:
                    return state
            except ValueError:
                pass

    snapshot = load_ui_state_snapshot()
    if snapshot:
        set_banking_state(context, snapshot)
        return snapshot

    fallback = build_state_from_database()
    set_banking_state(context, fallback)
    return fallback


def set_banking_state(context: CallbackContext, state: BankingState) -> None:
    payload = state.model_dump()
    for key in STATE_KEYS:
        context.state[key] = payload
    save_ui_state_snapshot(state)

def load_banking_data(context: CallbackContext) -> dict:
    """
    Charge toutes les données bancaires mock et met à jour l'état partagé.
    Navigue automatiquement vers le tableau de bord.
    """
    init_database()
    seed_database_if_empty()
    state = build_state_from_database()
    set_banking_state(context, state)
    return {
        "success": True,
        "accounts_count": len(state.accounts),
        "transactions_count": len(state.transactions),
    }


def get_accounts(context: CallbackContext) -> dict:
    """
    Retourne la liste des comptes bancaires et navigue vers la vue comptes.
    """
    state = get_banking_state(context)

    if not state.accounts:
        # Auto-load data if not loaded
        load_banking_data(context)
        state = get_banking_state(context)

    state.currentView = "accounts"
    state.selectedAccountId = state.accounts[0].id if state.accounts else None
    set_banking_state(context, state)

    return {
        "accounts": [acc.model_dump() for acc in state.accounts],
        "total_balance": sum(acc.balance for acc in state.accounts),
    }


def get_transactions(context: CallbackContext, account_id: Optional[str] = None) -> dict:
    """
    Retourne les transactions, optionnellement filtrées par compte.
    Navigue vers la vue opérations.
    """
    state = get_banking_state(context)

    if not state.transactions:
        load_banking_data(context)
        state = get_banking_state(context)

    effective_account_id = account_id or (state.accounts[0].id if state.accounts else None)
    state.currentView = "transactions"
    state.selectedAccountId = effective_account_id
    set_banking_state(context, state)

    txs = state.transactions
    if effective_account_id:
        txs = [t for t in txs if t.accountId == effective_account_id]

    return {
        "transactions": [t.model_dump() for t in txs[:10]],
        "total": len(txs),
        "total_debit": sum(abs(t.amount) for t in txs if t.amount < 0),
        "total_credit": sum(t.amount for t in txs if t.amount > 0),
    }


def navigate_to_transfer(context: CallbackContext) -> dict:
    """
    Navigue vers le formulaire de virement.
    """
    state = get_banking_state(context)

    if not state.accounts:
        load_banking_data(context)
        state = get_banking_state(context)

    state.currentView = "transfer"
    state.transferStatus = "idle"
    state.selectedAccountId = state.accounts[0].id if state.accounts else None
    set_banking_state(context, state)
    return {"success": True, "beneficiaries": [b.model_dump() for b in state.beneficiaries]}


def initiate_transfer(
    context: CallbackContext,
    from_account_id: str,
    beneficiary_id: str,
    amount: float,
    label: str,
    scheduled_date: Optional[str] = None,
) -> dict:
    """
    Initie un virement — déclenche la confirmation Human-in-the-Loop.
    Le frontend affiche un modal de confirmation, et l'agent attend.
    """
    state = get_banking_state(context)

    beneficiary = next((b for b in state.beneficiaries if b.id == beneficiary_id), None)
    account = next((a for a in state.accounts if a.id == from_account_id), None)
    if account is None and state.accounts:
        account = state.accounts[0]

    if not beneficiary:
        return {"error": f"Bénéficiaire {beneficiary_id} introuvable"}
    if not account:
        return {"error": f"Compte {from_account_id} introuvable"}
    if amount > account.balance:
        return {"error": f"Solde insuffisant. Disponible: {account.balance:.2f}€"}

    state.currentView = "transfer"
    state.pendingTransfer = PendingTransfer(
        fromAccountId=from_account_id,
        tobeneficiaryId=beneficiary_id,
        toBeneficiaryName=beneficiary.name,
        toIban=beneficiary.iban,
        amount=amount,
        label=label,
        scheduledDate=scheduled_date,
    )
    # Triggers Human-in-the-Loop modal on frontend
    state.transferStatus = "awaiting_confirmation"
    set_banking_state(context, state)

    return {
        "status": "awaiting_confirmation",
        "message": f"Demande de confirmation pour un virement de {amount:.2f}€ vers {beneficiary.name}. Le client doit confirmer via le modal.",
    }


def confirm_transfer(context: CallbackContext) -> dict:
    """
    Exécute le virement après confirmation utilisateur.
    Met à jour le solde et ajoute la transaction.
    """
    state = get_banking_state(context)

    if not state.pendingTransfer or state.transferStatus != "processing":
        return {"error": "Aucun virement en attente de confirmation"}

    transfer = state.pendingTransfer
    updated_balance: Optional[float] = None

    for i, acc in enumerate(state.accounts):
        if acc.id == transfer.fromAccountId:
            updated_balance = acc.balance - transfer.amount
            state.accounts[i] = Account(
                **{
                    **acc.model_dump(),
                    "balance": updated_balance,
                    "lastActivity": datetime.now().isoformat(),
                }
            )

    new_tx = Transaction(
        id=f"tx-new-{random.randint(10000, 99999)}",
        accountId=transfer.fromAccountId,
        date=datetime.now().date().isoformat(),
        label=transfer.label,
        amount=-transfer.amount,
        category="Virement",
        counterparty=transfer.toBeneficiaryName,
        status="completed",
        reference=f"VIR{random.randint(100000, 999999)}",
    )
    state.transactions.insert(0, new_tx)

    state.pendingTransfer = None
    state.transferStatus = "completed"
    state.notification = f"Virement de {transfer.amount:.2f}€ vers {transfer.toBeneficiaryName} exécuté avec succès !"
    state.notificationType = "success"

    if updated_balance is not None:
        with get_db_connection() as conn:
            conn.execute(
                "UPDATE accounts SET balance = ?, lastActivity = ? WHERE id = ?",
                (updated_balance, datetime.now().isoformat(), transfer.fromAccountId),
            )
            conn.execute(
                """
                INSERT INTO transactions (id, accountId, date, label, amount, category, counterparty, status, reference)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_tx.id,
                    new_tx.accountId,
                    new_tx.date,
                    new_tx.label,
                    new_tx.amount,
                    new_tx.category,
                    new_tx.counterparty,
                    new_tx.status,
                    new_tx.reference,
                ),
            )

    set_banking_state(context, state)
    return {"success": True, "transaction_id": new_tx.id}

def get_standing_orders(context: CallbackContext) -> dict:
    """
    Retourne les prélèvements programmés et navigue vers cette vue.
    """
    state = get_banking_state(context)

    if not state.standingOrders:
        load_banking_data(context)
        state = get_banking_state(context)

    state.currentView = "standing-orders"
    set_banking_state(context, state)

    return {
        "standing_orders": [so.model_dump() for so in state.standingOrders],
        "active_count": sum(1 for so in state.standingOrders if so.status == "active"),
        "monthly_total": sum(
            so.amount for so in state.standingOrders if so.status == "active" and so.frequency == "monthly"
        ),
    }


def create_standing_order(
    context: CallbackContext,
    label: str,
    beneficiary_id: str,
    amount: float,
    frequency: str,
) -> dict:
    """
    Crée un nouveau prélèvement automatique.
    frequency: weekly | monthly | quarterly | annual
    """
    state = get_banking_state(context)

    beneficiary = next((b for b in state.beneficiaries if b.id == beneficiary_id), None)
    if not beneficiary:
        return {"error": f"Bénéficiaire {beneficiary_id} introuvable"}

    valid_frequencies = ["weekly", "monthly", "quarterly", "annual"]
    if frequency not in valid_frequencies:
        return {"error": f"Fréquence invalide. Options: {', '.join(valid_frequencies)}"}

    next_exec = (datetime.now() + timedelta(days=30)).date().isoformat()

    new_order = StandingOrder(
        id=f"so-{uuid4().hex[:8]}",
        label=label,
        beneficiaryId=beneficiary_id,
        beneficiaryName=beneficiary.name,
        amount=amount,
        frequency=frequency,
        nextExecution=next_exec,
        status="active",
    )
    state.standingOrders.append(new_order)
    state.currentView = "standing-orders"
    state.notification = f"Prélèvement '{label}' créé avec succès"
    state.notificationType = "success"

    with get_db_connection() as conn:
        conn.execute(
            """
            INSERT INTO standing_orders (id, label, beneficiaryId, beneficiaryName, amount, frequency, nextExecution, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                new_order.id,
                new_order.label,
                new_order.beneficiaryId,
                new_order.beneficiaryName,
                new_order.amount,
                new_order.frequency,
                new_order.nextExecution,
                new_order.status,
            ),
        )

    set_banking_state(context, state)

    return {"success": True, "order_id": new_order.id}

def show_analytics(context: CallbackContext) -> dict:
    """
    Calcule et affiche les analytiques financières. Navigue vers la vue analytique.
    """
    state = get_banking_state(context)

    if not state.transactions:
        load_banking_data(context)
        state = get_banking_state(context)

    # Monthly expenses (last 6 months)
    now = datetime.now()
    monthly = []
    for i in range(5, -1, -1):
        d = datetime(now.year, now.month, 1) - timedelta(days=i * 30)
        key = d.strftime("%Y-%m")
        label = d.strftime("%b")
        amount = sum(
            abs(t.amount) for t in state.transactions
            if t.amount < 0 and t.date.startswith(key)
        )
        monthly.append({"month": label, "amount": round(amount, 2)})

    # Category breakdown
    by_category: dict = {}
    for t in state.transactions:
        if t.amount < 0:
            by_category[t.category] = by_category.get(t.category, 0) + abs(t.amount)

    colors = {
        "Logement": "#E6B422", "Alimentation": "#48BB78", "Transport": "#4299E1",
        "Loisirs": "#9F7AEA", "Santé": "#F56565", "Services": "#ED8936",
        "Épargne": "#38B2AC", "Virement": "#63B3ED", "Autres": "#718096",
    }
    category_breakdown = [
        {"category": cat, "amount": round(amount, 2), "color": colors.get(cat, "#718096")}
        for cat, amount in sorted(by_category.items(), key=lambda x: -x[1])
    ]

    state.analyticsData = AnalyticsData(
        monthlyExpenses=monthly,
        categoryBreakdown=category_breakdown,
    )
    state.currentView = "analytics"
    set_banking_state(context, state)

    return {
        "monthly_data": monthly,
        "category_breakdown": category_breakdown[:5],
        "top_category": category_breakdown[0]["category"] if category_breakdown else None,
    }


def show_income_analytics(context: CallbackContext) -> dict:
    """
    Calcule une synthese des revenus et force la navigation vers la vue analytique.
    """
    state = get_banking_state(context)

    if not state.transactions:
        load_banking_data(context)
        state = get_banking_state(context)

    income_transactions = [t for t in state.transactions if t.amount > 0]
    total_income = round(sum(t.amount for t in income_transactions), 2)

    by_source: dict[str, float] = {}
    for tx in income_transactions:
        by_source[tx.counterparty] = by_source.get(tx.counterparty, 0) + tx.amount

    top_source = None
    top_source_amount = 0.0
    if by_source:
        top_source, top_source_amount = max(by_source.items(), key=lambda item: item[1])
        top_source_amount = round(top_source_amount, 2)

    now = datetime.now()
    monthly_income = []
    for i in range(5, -1, -1):
        d = datetime(now.year, now.month, 1) - timedelta(days=i * 30)
        key = d.strftime("%Y-%m")
        label = d.strftime("%b")
        amount = sum(t.amount for t in income_transactions if t.date.startswith(key))
        monthly_income.append({"month": label, "amount": round(amount, 2)})

    recent_income = [
        {
            "id": tx.id,
            "date": tx.date,
            "label": tx.label,
            "counterparty": tx.counterparty,
            "amount": round(tx.amount, 2),
        }
        for tx in sorted(income_transactions, key=lambda t: t.date, reverse=True)[:5]
    ]

    state.currentView = "analytics"
    set_banking_state(context, state)

    return {
        "title": "Synthese des revenus",
        "total_income": total_income,
        "income_transactions": len(income_transactions),
        "top_source": top_source,
        "top_source_amount": top_source_amount,
        "monthly_income": monthly_income,
        "recent_income": recent_income,
    }


def search_transactions(
    context: CallbackContext,
    query: str,
    max_results: int = 5,
) -> dict:
    """
    Recherche des transactions par libellé, catégorie ou contrepartie.
    """
    state = get_banking_state(context)

    query_lower = query.lower()
    results = [
        t for t in state.transactions
        if query_lower in t.label.lower()
        or query_lower in t.counterparty.lower()
        or query_lower in t.category.lower()
    ][:max_results]

    state.currentView = "transactions"
    set_banking_state(context, state)

    return {
        "results": [t.model_dump() for t in results],
        "count": len(results),
        "query": query,
    }

def get_beneficiaries(context: CallbackContext) -> dict:
    """
    Retourne la liste des bénéficiaires enregistrés et navigue vers la vue comptes.
    Appelle display_beneficiary pour chaque bénéficiaire côté frontend.
    """
    state = get_banking_state(context)

    # Si les données ne sont pas encore chargées, les charger d'abord
    if not state.beneficiaries:
        load_banking_data(context)
        state = get_banking_state(context)

    beneficiaries_data = [
        {
            "id": b.id,
            "name": b.name,
            "iban": b.iban,
            "bank": b.bank,
        }
        for b in state.beneficiaries
    ]

    return {
        "count": len(beneficiaries_data),
        "beneficiaries": beneficiaries_data,
        # Le message guide l'agent pour qu'il appelle display_beneficiary
        "instruction": (
            "Pour chaque bénéficiaire dans la liste, appelle display_beneficiary "
            "avec les champs id, name, iban, bank."
        ),
    }

# ── Build ADK Agent ──────────────────────────────────────────────

tools = [
    FunctionTool(func=load_banking_data),
    FunctionTool(func=get_accounts),
    FunctionTool(func=get_transactions),
    FunctionTool(func=navigate_to_transfer),
    FunctionTool(func=initiate_transfer),
    FunctionTool(func=confirm_transfer),
    FunctionTool(func=get_standing_orders),
    FunctionTool(func=create_standing_order),
    FunctionTool(func=show_analytics),
    FunctionTool(func=show_income_analytics),
    FunctionTool(func=search_transactions),
    FunctionTool(func=get_beneficiaries),
]

SYSTEM_PROMPT = """Tu es l'assistant bancaire IA de NovaBanque, une banque privée de premier rang.
Tu aides les clients à gérer leurs finances via une interface moderne et interactive.

**Tes capacités :**
- Charger et afficher les comptes bancaires
- Lister et rechercher les opérations
- Initier des virements (avec confirmation obligatoire de l'utilisateur)
- Gérer les prélèvements automatiques
- Afficher les analytiques financières
- Naviguer automatiquement dans l'interface selon les demandes
- Rendre les prélèvements en cartes dans la zone centrale
- Rendre les analyses en composant synthétique dans la zone centrale

**Comportement :**
- Réponds toujours en français
- Utilise immédiatement les tools disponibles pour répondre aux demandes
- Pour un virement, utilise TOUJOURS `initiate_transfer` qui déclenche la confirmation sécurisée
- Si les données ne sont pas chargées, appelle d'abord `load_banking_data`
- Le produit est en mode compte unique: utilise toujours le compte principal chargé dans l'état
- Sois précis avec les montants (toujours 2 décimales)
- Rassure le client sur la sécurité de chaque opération
- Priorité d'affichage: pour toute demande liée aux comptes, opérations, prélèvements et analyses, rends d'abord en zone centrale via actions frontend; le chat reste bref (pas de tableau long en chat).
- Règle stricte chat vs zone centrale: quand un composant central est affiché, le chat doit rester en synthèse (2-3 lignes max), sans tableau markdown, sans liste détaillée des lignes financières.
- Traduis l'intention utilisateur en changement d'interface via l'état partagé (currentView, selectedAccountId, transferStatus, analyticsData)
- Après chaque action tool, confirme explicitement ce qui vient d'être affiché dans l'interface
- Pour toute demande sur les prélèvements, appelle TOUJOURS `get_standing_orders` avant de répondre (ne pas répondre depuis la mémoire de conversation)
- Pour toute demande d'analyse dépenses, appelle TOUJOURS `show_analytics` avant de répondre (ne pas répondre depuis la mémoire de conversation)
- Pour toute demande d'analyse revenus, appelle TOUJOURS `show_income_analytics` avant de répondre (ne pas répondre depuis la mémoire de conversation)
- Pour un rendu riche dans la zone centrale, appelle les actions frontend:
  - `display_account_summary` pour chaque compte affiché
  - `display_transaction` pour les opérations importantes (jusqu'à 5)
  - `display_standing_order` pour chaque prélèvement affiché (jusqu'à 10)
  - `display_analytics_summary` pour afficher la synthèse de l'analyse
  - `display_income_summary` pour afficher la synthèse des revenus
- Pour les demandes revenus, après `display_income_summary`, ne renvoie dans le chat qu'un résumé court + proposition d'action (ex: "voir détails transactions" ou "effectuer un virement").

**Navigation automatique :**
- "mes comptes" → `get_accounts` (navigue vers accounts)
- "mes opérations / transactions" → `get_transactions` (navigue vers transactions)
- "5 dernières opérations / dernières opérations" → `get_transactions` puis `display_transaction` pour les 5 plus récentes
- "virement / payer" → `navigate_to_transfer` puis `initiate_transfer`
- "prélèvements" → `get_standing_orders`
- "analytique / dépenses" → `show_analytics`
- "revenus / salaires / rentrées d'argent" → `show_income_analytics` puis `display_income_summary`
  - Ensuite réponse chat courte uniquement (pas de tableau détaillé).
- "bénéficiaires / destinataires / contacts" → `get_beneficiaries` puis `display_beneficiary` pour chaque entrée
"""

LITELLM_MODEL = os.getenv("LITELLM_MODEL", "ollama/minimax-m2.5:cloud")
LITELLM_API_BASE = os.getenv("LITELLM_API_BASE", "http://localhost:11434")

banking_llm_agent = LlmAgent(
    name="banking_agent",
    model=LiteLlm(
        model=LITELLM_MODEL,
        api_base=LITELLM_API_BASE,
        api_key=os.getenv("LITELLM_API_KEY", "ollama"),
    ),
    instruction=SYSTEM_PROMPT,
    tools=tools,
    output_key="response",
)

async def extract_user_id(_: object, request: Request) -> str:
    return request.headers.get("x-user-id", "demo-user")


sse_service = SSEService(
    agent=banking_llm_agent,
    config_context=ConfigContext(
        app_name="novabanque",
        user_id=extract_user_id,
        event_source_response_mode=False,
    ),
    runner_config=RunnerConfig(),
)

# ── FastAPI App ──────────────────────────────────────────────────

app = FastAPI(title="NovaBanque ADK Agent", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
register_agui_endpoint(
    app,
    sse_service,
    path_config=PathConfig(agui_main_path="/adk"),
)


@app.get("/health")
def health():
    return {"status": "ok", "agent": "banking_agent", "model": LITELLM_MODEL, "api_base": LITELLM_API_BASE}


@app.post("/transactions")
def create_transaction(payload: AddTransactionInput):
    transaction, account = create_transaction_in_database(payload)
    # Keep AG-UI snapshot aligned with DB updates done through REST.
    persisted = load_ui_state_snapshot()
    refreshed = build_state_from_database()
    if persisted:
        refreshed.currentView = persisted.currentView
        refreshed.selectedAccountId = persisted.selectedAccountId or refreshed.selectedAccountId
        refreshed.pendingTransfer = persisted.pendingTransfer
        refreshed.transferStatus = persisted.transferStatus
        refreshed.analyticsData = persisted.analyticsData
    save_ui_state_snapshot(refreshed)
    return {"success": True, "transaction": transaction.model_dump(), "account": account.model_dump()}


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)