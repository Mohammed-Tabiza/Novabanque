import type { Dispatch, SetStateAction } from "react";
import { BankingState } from "@/types/banking";

interface TransferViewProps {
  state: BankingState;
  setState: Dispatch<SetStateAction<BankingState>>;
}

export function TransferView({ state }: TransferViewProps) {
  return (
    <div className="p-6">
      <h2 className="mb-2 text-2xl font-semibold">Virement</h2>
      <p className="mb-4 text-sm text-slate-400">
        Lancez un virement depuis le chat pour activer la confirmation securisee.
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-[#1C2E50] p-4">
          <p className="mb-2 font-semibold">Comptes disponibles</p>
          <ul className="space-y-2 text-sm">
            {state.accounts.map((account) => (
              <li key={account.id} className="rounded border border-[#1C2E50] p-2">
                {account.label}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg border border-[#1C2E50] p-4">
          <p className="mb-2 font-semibold">Beneficiaires</p>
          <ul className="space-y-2 text-sm">
            {state.beneficiaries.map((beneficiary) => (
              <li key={beneficiary.id} className="rounded border border-[#1C2E50] p-2">
                {beneficiary.name}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}