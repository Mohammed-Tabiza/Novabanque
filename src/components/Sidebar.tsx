import { Account, BankingView, formatCurrency } from "@/types/banking";

interface SidebarProps {
  currentView: BankingView;
  accounts?: Account[];
}

const navItems: Array<{ key: BankingView; label: string }> = [
  { key: "dashboard", label: "Tableau de bord" },
  { key: "accounts", label: "Comptes" },
  { key: "transactions", label: "Operations" },
  { key: "transfer", label: "Virement" },
  { key: "standing-orders", label: "Prelevements" },
  { key: "analytics", label: "Analytique" },
];

export function Sidebar({ currentView, accounts }: SidebarProps) {
  const safeAccounts = accounts ?? [];
  const total = safeAccounts.reduce((sum, account) => sum + account.balance, 0);

  return (
    <aside className="w-72 border-r border-[#1C2E50] bg-[#080D1A] p-4">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-gradient-gold">NovaBanque</h1>
        <p className="text-xs text-slate-400">Banque augmentee par IA</p>
      </div>

      <div className="glass-card mb-6 rounded-lg p-3">
        <p className="text-xs text-slate-400">Patrimoine total</p>
        <p className="text-lg font-semibold">{formatCurrency(total)}</p>
      </div>

      <nav className="space-y-1">
        {navItems.map((item) => (
          <div
            key={item.key}
            className={`nav-item w-full rounded-md px-3 py-2 text-left text-sm ${
              currentView === item.key ? "active" : ""
            }`}
          >
            {item.label}
          </div>
        ))}
      </nav>

      <div className="mt-6 rounded-lg border border-[#1C2E50] p-3 text-xs text-slate-400">
        Interface pilotee par le chat.
        <div className="mt-2 space-y-1">
          <p>Exemples:</p>
          <p>"Affiche mes comptes"</p>
          <p>"Je veux faire un virement"</p>
          <p>"Analyse mes depenses"</p>
        </div>
      </div>
    </aside>
  );
}
