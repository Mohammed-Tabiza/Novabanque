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

    return (
        [Account(**dict(row)) for row in account_rows],
        [Beneficiary(**dict(row)) for row in beneficiary_rows],
        [Transaction(**dict(row)) for row in transaction_rows],
        [StandingOrder(**dict(row)) for row in standing_order_rows],
    )


def create_transaction_in_database(payload: AddTransactionInput) -> tuple[Transaction, Account]:
    with get_db_connection() as conn:
        account_row = conn.execute(
            "SELECT * FROM accounts WHERE id = ?",
            (payload.accountId,),
        ).fetchone()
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
                payload.accountId,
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
            (new_balance, datetime.now().isoformat(), payload.accountId),
        )

        updated_account_row = conn.execute(
            "SELECT * FROM accounts WHERE id = ?",
            (payload.accountId,),
        ).fetchone()

    transaction = Transaction(
        id=tx_id,
        accountId=payload.accountId,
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
            id="acc-001",
            label="Compte Courant Principal",
            iban="FR7630001007941234567890185",
            balance=12_847.63,
            currency="EUR",
            type="current",
            lastActivity=(datetime.now() - timedelta(days=1)).isoformat(),
        ),
        Account(
            id="acc-002",
            label="Livret A Épargne",
            iban="FR7630001007949876543210185",
            balance=35_200.00,
            currency="EUR",
            type="savings",
            lastActivity=(datetime.now() - timedelta(days=5)).isoformat(),
        ),
        Account(
            id="acc-003",
            label="Compte Professionnel",
            iban="FR7630001007945678901234185",
            balance=8_960.40,
            currency="EUR",
            type="business",
            lastActivity=(datetime.now() - timedelta(days=2)).isoformat(),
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
    for acc in accounts[:2]:  # Only generate for first 2 accounts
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

# ── Agent Tools ──────────────────────────────────────────────────
# Ces tools sont appelés par l'agent LLM pour modifier l'état partagé.
# Le frontend React voit les changements en temps réel via AG-UI.

def load_banking_data(context: CallbackContext) -> dict:
    """
    Charge toutes les données bancaires mock et met à jour l'état partagé.
    Navigue automatiquement vers le tableau de bord.
    """
    init_database()
    seed_database_if_empty()
    accounts, beneficiaries, transactions, standing_orders = load_data_from_database()

    state = BankingState(
        currentView="dashboard",
        accounts=accounts,
        transactions=transactions,
        beneficiaries=beneficiaries,
        standingOrders=standing_orders,
        notification="Données bancaires chargées avec succès",
        notificationType="success",
    )
    context.state["banking_agent"] = state.model_dump()
    return {"success": True, "accounts_count": len(accounts), "transactions_count": len(transactions)}


def get_accounts(context: CallbackContext) -> dict:
    """
    Retourne la liste des comptes bancaires et navigue vers la vue comptes.
    """
    state_data = context.state.get("banking_agent", {})
    state = BankingState(**state_data) if state_data else BankingState()

    if not state.accounts:
        # Auto-load data if not loaded
        load_banking_data(context)
        state_data = context.state.get("banking_agent", {})
        state = BankingState(**state_data)

    state.currentView = "accounts"
    context.state["banking_agent"] = state.model_dump()

    return {
        "accounts": [acc.model_dump() for acc in state.accounts],
        "total_balance": sum(acc.balance for acc in state.accounts),
    }


def get_transactions(context: CallbackContext, account_id: Optional[str] = None) -> dict:
    """
    Retourne les transactions, optionnellement filtrées par compte.
    Navigue vers la vue opérations.
    """
    state_data = context.state.get("banking_agent", {})
    state = BankingState(**state_data) if state_data else BankingState()

    if not state.transactions:
        load_banking_data(context)
        state_data = context.state.get("banking_agent", {})
        state = BankingState(**state_data)

    state.currentView = "transactions"
    state.selectedAccountId = account_id
    context.state["banking_agent"] = state.model_dump()

    txs = state.transactions
    if account_id:
        txs = [t for t in txs if t.accountId == account_id]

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
    state_data = context.state.get("banking_agent", {})
    state = BankingState(**state_data) if state_data else BankingState()

    if not state.accounts:
        load_banking_data(context)
        state_data = context.state.get("banking_agent", {})
        state = BankingState(**state_data)

    state.currentView = "transfer"
    state.transferStatus = "idle"
    context.state["banking_agent"] = state.model_dump()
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
    state_data = context.state.get("banking_agent", {})
    state = BankingState(**state_data) if state_data else BankingState()

    beneficiary = next((b for b in state.beneficiaries if b.id == beneficiary_id), None)
    account = next((a for a in state.accounts if a.id == from_account_id), None)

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
    context.state["banking_agent"] = state.model_dump()

    return {
        "status": "awaiting_confirmation",
        "message": f"Demande de confirmation pour un virement de {amount:.2f}€ vers {beneficiary.name}. Le client doit confirmer via le modal.",
    }


def confirm_transfer(context: CallbackContext) -> dict:
    """
    Exécute le virement après confirmation utilisateur.
    Met à jour le solde et ajoute la transaction.
    """
    state_data = context.state.get("banking_agent", {})
    state = BankingState(**state_data) if state_data else BankingState()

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

    context.state["banking_agent"] = state.model_dump()
    return {"success": True, "transaction_id": new_tx.id}

def get_standing_orders(context: CallbackContext) -> dict:
    """
    Retourne les prélèvements programmés et navigue vers cette vue.
    """
    state_data = context.state.get("banking_agent", {})
    state = BankingState(**state_data) if state_data else BankingState()

    if not state.standingOrders:
        load_banking_data(context)
        state_data = context.state.get("banking_agent", {})
        state = BankingState(**state_data)

    state.currentView = "standing-orders"
    context.state["banking_agent"] = state.model_dump()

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
    state_data = context.state.get("banking_agent", {})
    state = BankingState(**state_data) if state_data else BankingState()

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

    context.state["banking_agent"] = state.model_dump()

    return {"success": True, "order_id": new_order.id}

def show_analytics(context: CallbackContext) -> dict:
    """
    Calcule et affiche les analytiques financières. Navigue vers la vue analytique.
    """
    state_data = context.state.get("banking_agent", {})
    state = BankingState(**state_data) if state_data else BankingState()

    if not state.transactions:
        load_banking_data(context)
        state_data = context.state.get("banking_agent", {})
        state = BankingState(**state_data)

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
    context.state["banking_agent"] = state.model_dump()

    return {
        "monthly_data": monthly,
        "category_breakdown": category_breakdown[:5],
        "top_category": category_breakdown[0]["category"] if category_breakdown else None,
    }


def search_transactions(
    context: CallbackContext,
    query: str,
    max_results: int = 5,
) -> dict:
    """
    Recherche des transactions par libellé, catégorie ou contrepartie.
    """
    state_data = context.state.get("banking_agent", {})
    state = BankingState(**state_data) if state_data else BankingState()

    query_lower = query.lower()
    results = [
        t for t in state.transactions
        if query_lower in t.label.lower()
        or query_lower in t.counterparty.lower()
        or query_lower in t.category.lower()
    ][:max_results]

    state.currentView = "transactions"
    context.state["banking_agent"] = state.model_dump()

    return {
        "results": [t.model_dump() for t in results],
        "count": len(results),
        "query": query,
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
    FunctionTool(func=search_transactions),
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

**Comportement :**
- Réponds toujours en français
- Utilise immédiatement les tools disponibles pour répondre aux demandes
- Pour un virement, utilise TOUJOURS `initiate_transfer` qui déclenche la confirmation sécurisée
- Si les données ne sont pas chargées, appelle d'abord `load_banking_data`
- Sois précis avec les montants (toujours 2 décimales)
- Rassure le client sur la sécurité de chaque opération
- L'expérience est chat-first: traduis l'intention utilisateur en changement d'interface via l'état partagé (currentView, selectedAccountId, transferStatus, analyticsData)
- Après chaque action tool, confirme explicitement ce qui vient d'être affiché dans l'interface
- Pour un rendu riche dans le chat, appelle les actions frontend:
  - `display_account_summary` pour chaque compte affiché
  - `display_transaction` pour les opérations importantes (jusqu'à 5)

**Navigation automatique :**
- "mes comptes" → `get_accounts` (navigue vers accounts)
- "mes opérations / transactions" → `get_transactions` (navigue vers transactions)
- "virement / payer" → `navigate_to_transfer` puis `initiate_transfer`
- "prélèvements" → `get_standing_orders`
- "analytique / dépenses" → `show_analytics`
"""

LITELLM_MODEL = os.getenv("LITELLM_MODEL", "ollama/minimax-m2.5:cloud")
LITELLM_API_BASE = os.getenv("LITELLM_API_BASE", "http://localhost:11434")

banking_llm_agent = LlmAgent(
    name="banking_agent",
    model=LiteLlm(
        model=LITELLM_MODEL,
        api_base=LITELLM_API_BASE,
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
    return {"success": True, "transaction": transaction.model_dump(), "account": account.model_dump()}


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)

