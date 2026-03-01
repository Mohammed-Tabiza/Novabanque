"use client";

import type { Dispatch, SetStateAction } from "react";
import type { BankingState } from "@/types/banking";

interface NewComponentViewProps {
  state: BankingState;
  setState: Dispatch<SetStateAction<BankingState>>;
}

export function NewComponentView({ state, setState }: NexComponentViewProps) {
  return (
    <div className="p-6">
      <div className="mb-4">
        <h2 className="text-2xl font-semibold">Nex Component</h2>
        <p className="text-sm text-slate-400">
          Exemple de nouvelle vue principale branchée sur currentView.
        </p>
      </div>

      <div className="glass-card rounded-lg p-4">
        <p className="text-sm text-slate-400">Lecture d’état</p>
        <p className="mt-1 text-sm">
          Vue courante : <span className="font-semibold">{state.currentView}</span>
        </p>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            className="btn-primary rounded px-3 py-2 text-sm"
            onClick={() =>
              setState((prev) => ({
                ...prev,
                notification: "Action depuis NexComponentView",
                notificationType: "info",
              }))
            }
          >
            Déclencher une notification
          </button>

          <button
            type="button"
            className="rounded border border-slate-700 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800/40"
            onClick={() =>
              setState((prev) => ({
                ...prev,
                currentView: "dashboard",
              }))
            }
          >
            Retour Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
