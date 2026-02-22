import { BankingState, formatCurrency } from "@/types/banking";

interface AnalyticsViewProps {
  state: BankingState;
}

export function AnalyticsView({ state }: AnalyticsViewProps) {
  return (
    <div className="p-6">
      <h2 className="mb-4 text-2xl font-semibold">Analytique</h2>

      {!state.analyticsData ? (
        <p className="text-sm text-slate-400">Aucune analyse. Demandez: "Analyse mes depenses".</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-[#1C2E50] p-4">
            <p className="mb-2 font-semibold">Depenses mensuelles</p>
            <ul className="space-y-2 text-sm">
              {state.analyticsData.monthlyExpenses.map((row) => (
                <li key={row.month} className="flex justify-between">
                  <span>{row.month}</span>
                  <span>{formatCurrency(row.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg border border-[#1C2E50] p-4">
            <p className="mb-2 font-semibold">Top categories</p>
            <ul className="space-y-2 text-sm">
              {state.analyticsData.categoryBreakdown.slice(0, 8).map((row) => (
                <li key={row.category} className="flex justify-between">
                  <span>{row.category}</span>
                  <span>{formatCurrency(row.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}