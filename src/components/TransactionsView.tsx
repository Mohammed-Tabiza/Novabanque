import { useEffect, useMemo, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { FormEvent } from "react";
import { BankingState, formatCurrency } from "@/types/banking";

interface TransactionsViewProps {
  state: BankingState;
  setState: Dispatch<SetStateAction<BankingState>>;
}

const agentBaseUrl = process.env.NEXT_PUBLIC_AGENT_BASE_URL ?? "http://localhost:8000";

export function TransactionsView({ state, setState }: TransactionsViewProps) {
  const filtered = state.selectedAccountId
    ? state.transactions.filter((tx) => tx.accountId === state.selectedAccountId)
    : state.transactions;

  const defaultAccountId = useMemo(() => {
    if (state.selectedAccountId) {
      return state.selectedAccountId;
    }
    return state.accounts[0]?.id ?? "";
  }, [state.accounts, state.selectedAccountId]);

  const [accountId, setAccountId] = useState(defaultAccountId);
  const [label, setLabel] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [category, setCategory] = useState("Autres");
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<"debit" | "credit">("debit");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accountId && defaultAccountId) {
      setAccountId(defaultAccountId);
    }
  }, [accountId, defaultAccountId]);

  const handleCreateTransaction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!accountId || !label.trim() || !counterparty.trim() || !category.trim()) {
      setError("Tous les champs sont obligatoires.");
      return;
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Le montant doit etre superieur a 0.");
      return;
    }

    setSubmitting(true);
    try {
      const signedAmount = kind === "debit" ? -Math.abs(numericAmount) : Math.abs(numericAmount);
      const response = await fetch(`${agentBaseUrl}/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId,
          label: label.trim(),
          amount: signedAmount,
          category: category.trim(),
          counterparty: counterparty.trim(),
          status: "completed",
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { detail?: string } | null;
        throw new Error(payload?.detail ?? "Impossible d'enregistrer l'operation.");
      }

      const payload = (await response.json()) as {
        transaction: BankingState["transactions"][number];
        account: BankingState["accounts"][number];
      };

      setState((prev) => ({
        ...prev,
        transactions: [payload.transaction, ...prev.transactions],
        accounts: prev.accounts.map((acc) => (acc.id === payload.account.id ? payload.account : acc)),
        selectedAccountId: accountId,
        currentView: "transactions",
        notification: "Operation ajoutee et enregistree.",
        notificationType: "success",
      }));

      setLabel("");
      setCounterparty("");
      setCategory("Autres");
      setAmount("");
      setKind("debit");
    } catch (submissionError) {
      const message = submissionError instanceof Error ? submissionError.message : "Erreur inconnue";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6">
      <h2 className="mb-4 text-2xl font-semibold">Operations</h2>

      <form className="mb-5 rounded-lg border border-[#1C2E50] p-4" onSubmit={handleCreateTransaction}>
        <p className="mb-3 text-sm font-semibold">Ajouter une operation</p>
        <div className="grid gap-3 md:grid-cols-3">
          <select className="bank-input rounded px-3 py-2 text-sm" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {state.accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.label}
              </option>
            ))}
          </select>
          <input className="bank-input rounded px-3 py-2 text-sm" placeholder="Libelle" value={label} onChange={(e) => setLabel(e.target.value)} />
          <input className="bank-input rounded px-3 py-2 text-sm" placeholder="Contrepartie" value={counterparty} onChange={(e) => setCounterparty(e.target.value)} />
          <input className="bank-input rounded px-3 py-2 text-sm" placeholder="Categorie" value={category} onChange={(e) => setCategory(e.target.value)} />
          <input
            className="bank-input rounded px-3 py-2 text-sm"
            placeholder="Montant"
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <select className="bank-input rounded px-3 py-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value as "debit" | "credit")}>
            <option value="debit">Debit</option>
            <option value="credit">Credit</option>
          </select>
        </div>

        {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}

        <div className="mt-3 flex justify-end">
          <button type="submit" className="btn-primary rounded px-3 py-2 text-sm" disabled={submitting}>
            {submitting ? "Enregistrement..." : "Ajouter"}
          </button>
        </div>
      </form>

      <div className="overflow-hidden rounded-lg border border-[#1C2E50]">
        <div className="grid grid-cols-[1.2fr_1fr_0.8fr_0.8fr] gap-2 border-b border-[#1C2E50] bg-[#0d1529] p-3 text-xs uppercase text-slate-400">
          <p>Libelle</p>
          <p>Contrepartie</p>
          <p>Date</p>
          <p className="text-right">Montant</p>
        </div>
        {filtered.length === 0 ? (
          <p className="p-3 text-sm text-slate-400">Aucune operation.</p>
        ) : (
          filtered.map((tx) => (
            <div key={tx.id} className="table-row-hover grid grid-cols-[1.2fr_1fr_0.8fr_0.8fr] gap-2 border-b border-[#1C2E50] p-3 text-sm last:border-0">
              <p>{tx.label}</p>
              <p className="text-slate-300">{tx.counterparty}</p>
              <p className="text-slate-400">{tx.date}</p>
              <p className={`text-right ${tx.amount < 0 ? "text-rose-300" : "text-emerald-300"}`}>
                {formatCurrency(tx.amount)}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
