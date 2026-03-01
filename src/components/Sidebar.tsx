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
  { key: "new-component", label: "New Component" },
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

      <div className="mt-4 rounded-xl border border-[#E6B422]/25 bg-gradient-to-br from-[#121c36] to-[#0a1224] p-3 text-[11px] text-slate-300 shadow-[0_8px_24px_rgba(0,0,0,0.25)]">
        <p className="mb-2 inline-flex rounded-full border border-[#E6B422]/35 bg-[#E6B422]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#F5C842]">
          Credits
        </p>
        <p className="leading-relaxed">
          <span className="font-semibold text-slate-100">By Mohammed Tabiza</span>
          <br />
          avec l&apos;aide active de <span className="font-semibold text-[#F5C842]">GTP-5.3-Codex</span>
        </p>
      </div>
    </aside>
  );
}
