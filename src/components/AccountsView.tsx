import type { Dispatch, SetStateAction } from "react";
import { BankingState, formatCurrency } from "@/types/banking";

interface AccountsViewProps {
  state: BankingState;
  setState: Dispatch<SetStateAction<BankingState>>;
}

export function AccountsView({ state, setState }: AccountsViewProps) {
  return (
    <div className="p-6">
      <h2 className="mb-4 text-2xl font-semibold">Mes comptes</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        {state.accounts.map((account) => (
          <div key={account.id} className="glass-card rounded-lg p-4">
            <p className="text-sm text-slate-400">{account.type}</p>
            <p className="text-lg font-semibold">{account.label}</p>
            <p className="text-xs text-slate-400">{account.iban}</p>
            <p className="mt-3 text-2xl font-semibold">{formatCurrency(account.balance, account.currency)}</p>
            <button
              type="button"
              className="mt-3 rounded border border-[#1C2E50] px-2 py-1 text-xs"
              onClick={() => setState((s) => ({ ...s, currentView: "transactions", selectedAccountId: account.id }))}
            >
              Voir les operations
            </button>
          </div>
        ))}
      </div>
      {state.accounts.length === 0 && <p className="text-sm text-slate-400">Aucun compte charge.</p>}
    </div>
  );
}