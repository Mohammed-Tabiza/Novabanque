import type { Dispatch, SetStateAction } from "react";
import { BankingState, formatCurrency } from "@/types/banking";

interface StandingOrdersViewProps {
  state: BankingState;
  setState: Dispatch<SetStateAction<BankingState>>;
}

export function StandingOrdersView({ state }: StandingOrdersViewProps) {
  return (
    <div className="p-6">
      <h2 className="mb-4 text-2xl font-semibold">Prelevements</h2>
      <div className="space-y-3">
        {state.standingOrders.length === 0 ? (
          <p className="text-sm text-slate-400">Aucun prelevement.</p>
        ) : (
          state.standingOrders.map((order) => (
            <div key={order.id} className="glass-card rounded-lg p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold">{order.label}</p>
                  <p className="text-xs text-slate-400">{order.beneficiaryName} - {order.frequency}</p>
                </div>
                <span className={`rounded px-2 py-1 text-xs ${order.status === "active" ? "bg-emerald-500/20 text-emerald-200" : "bg-slate-700 text-slate-300"}`}>
                  {order.status}
                </span>
              </div>
              <p className="mt-3 text-sm">{formatCurrency(order.amount)} - Prochaine execution: {order.nextExecution}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}