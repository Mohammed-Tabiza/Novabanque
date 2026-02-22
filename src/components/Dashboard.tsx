import { BankingState, formatCurrency } from "@/types/banking";

interface DashboardProps {
  state: BankingState;
}

export function Dashboard({ state }: DashboardProps) {
  const accounts = state.accounts ?? [];
  const transactions = state.transactions ?? [];
  const total = accounts.reduce((sum, account) => sum + account.balance, 0);
  const recent = transactions.slice(0, 6);

  return (
    <div className="p-6">
      <h2 className="mb-4 text-2xl font-semibold">Tableau de bord</h2>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="glass-card rounded-lg p-4">
          <p className="text-sm text-slate-400">Comptes</p>
          <p className="text-2xl font-semibold">{accounts.length}</p>
        </div>
        <div className="glass-card rounded-lg p-4">
          <p className="text-sm text-slate-400">Solde total</p>
          <p className="text-2xl font-semibold">{formatCurrency(total)}</p>
        </div>
        <div className="glass-card rounded-lg p-4">
          <p className="text-sm text-slate-400">Operations</p>
          <p className="text-2xl font-semibold">{transactions.length}</p>
        </div>
      </div>

      <div className="mt-6 rounded-lg border border-[#1C2E50]">
        <div className="flex items-center justify-between border-b border-[#1C2E50] p-3">
          <h3 className="font-semibold">Dernieres operations</h3>
          <p className="text-xs text-slate-400">Demandez dans le chat: "Montre mes operations"</p>
        </div>
        <div className="divide-y divide-[#1C2E50]">
          {recent.length === 0 ? (
            <p className="p-3 text-sm text-slate-400">Aucune donnee. Demandez: "Affiche mes comptes".</p>
          ) : (
            recent.map((tx) => (
              <div key={tx.id} className="table-row-hover flex items-center justify-between p-3 text-sm">
                <div>
                  <p>{tx.label}</p>
                  <p className="text-xs text-slate-400">{tx.date}</p>
                </div>
                <p className={tx.amount < 0 ? "text-rose-300" : "text-emerald-300"}>{formatCurrency(tx.amount)}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
