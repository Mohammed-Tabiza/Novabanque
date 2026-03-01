"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useCopilotAction } from "@copilotkit/react-core";
import { useAgent } from "@copilotkit/react-core/v2";
import { CopilotSidebar } from "@copilotkit/react-ui";

import { BankingState, INITIAL_BANKING_STATE } from "@/types/banking";
import { Sidebar } from "@/components/Sidebar";
import { Dashboard } from "@/components/Dashboard";
import { AccountsView } from "@/components/AccountsView";
import { TransactionsView } from "@/components/TransactionsView";
import { TransferView } from "@/components/TransferView";
import { StandingOrdersView } from "@/components/StandingOrdersView";
import { AnalyticsView } from "@/components/AnalyticsView";
import { Notification } from "@/components/Notification";
import { AccountSummaryCard } from "@/components/generative/AccountSummaryCard";
import { TransactionCard } from "@/components/generative/TransactionCard";
import { TransferConfirmModal } from "@/components/TransferConfirmModal";
import { BeneficiaryCard }    from "@/components/generative/BeneficiaryCard"; 

const agentBaseUrl = process.env.NEXT_PUBLIC_AGENT_BASE_URL ?? "http://localhost:8000";
const CENTRAL_RENDER_WINDOW_MS = 1200;
type CentralSection = "accounts" | "transactions" | "standingOrders" | "analytics" | "beneficiaries";

type AssistantCardsState = {
  accounts: Array<Parameters<typeof AccountSummaryCard>[0]>;
  transactions: Array<Parameters<typeof TransactionCard>[0]>;
  standingOrders: Array<{
    id: string;
    label: string;
    beneficiaryName: string;
    amount: number;
    frequency: string;
    nextExecution: string;
    status: string;
  }>;
  analytics: {
    title: string;
    totalOperations: number;
    pendingOperations: number;
    topCategory: string;
    topCategoryAmount: number;
    totalCredits: number;
    totalDebits: number;
    monthlyExpenses: Array<{ month: string; amount: number }>;
    categoryBreakdown: Array<{ category: string; amount: number; color: string }>;
  } | null;
  incomeAnalytics: {
    title: string;
    totalIncome: number;
    incomeTransactions: number;
    topSource: string;
    topSourceAmount: number;
    monthlyIncome: Array<{ month: string; amount: number }>;
    recentIncomeItems: Array<{ id: string; label: string; counterparty: string; amount: number }>;
  } | null;

  beneficiaries: Array<{
      id: string;
      name: string;
      iban: string;
      bank: string;
    }>;
};

type TransferResultState = {
  id: string;
  amount: number;
  beneficiaryName: string;
  fromAccountLabel: string;
  label: string;
  reference: string;
  executedAt: string;
  status: "completed";
};



function parseAgentState(value: unknown): Partial<BankingState> {
  if (!value) return {};

  const normalize = (raw: Partial<BankingState>): Partial<BankingState> => {
    const accounts = (raw.accounts ?? []).map((account) => {
      const candidate = account as BankingState["accounts"][number] & { accountId?: string };
      return {
        ...candidate,
        id: candidate.id ?? candidate.accountId ?? "",
      };
    });

    return {
      ...raw,
      accounts,
      selectedAccountId: raw.selectedAccountId ?? accounts[0]?.id ?? null,
    };
  };

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return typeof parsed === "object" && parsed !== null ? normalize(parsed as Partial<BankingState>) : {};
    } catch {
      return {};
    }
  }

  return typeof value === "object" && value !== null ? normalize(value as Partial<BankingState>) : {};
}

export default function BankingAppPage() {
  const { agent } = useAgent({ agentId: "default" });
  const [assistantCards, setAssistantCards] = useState<AssistantCardsState>(
    {
    accounts: [],
    transactions: [],
    standingOrders: [],
    analytics: null,
    incomeAnalytics: null,
    beneficiaries: [],
  }
);
  const [isTransferProcessing, setIsTransferProcessing] = useState(false);
  const [transferResult, setTransferResult] = useState<TransferResultState | null>(null);
  const lastCentralRenderAtRef = useRef(0);
  const currentCentralSectionRef = useRef<CentralSection | null>(null);

  useEffect(() => {
    if (!agent) return;
    const current = parseAgentState(agent.state);
    const hasData =
      (current.accounts?.length ?? 0) > 0 ||
      (current.transactions?.length ?? 0) > 0 ||
      (current.beneficiaries?.length ?? 0) > 0;

    if (Object.keys(current).length === 0 || !hasData) {
      agent.setState(INITIAL_BANKING_STATE);
    }
  }, [agent, agent?.state]);

  const setState: Dispatch<SetStateAction<BankingState>> = useCallback(
    (nextState) => {
      if (!agent) return;

      const current: BankingState = {
        ...INITIAL_BANKING_STATE,
        ...parseAgentState(agent.state),
      };

      const next = typeof nextState === "function" ? (nextState as (prev: BankingState) => BankingState)(current) : nextState;
      agent.setState(next);
    },
    [agent],
  );

  const state = useMemo(() => parseAgentState(agent?.state), [agent?.state]);

  const safeState: BankingState = {
    ...INITIAL_BANKING_STATE,
    ...(state ?? {}),
    accounts: state?.accounts ?? [],
    transactions: state?.transactions ?? [],
    beneficiaries: state?.beneficiaries ?? [],
    standingOrders: state?.standingOrders ?? [],
    currentView: state?.currentView ?? "dashboard",
    selectedAccountId: state?.selectedAccountId ?? null,
    pendingTransfer: state?.pendingTransfer ?? null,
    transferStatus: state?.transferStatus ?? "idle",
    notification: state?.notification ?? null,
    notificationType: state?.notificationType ?? null,
    analyticsData: state?.analyticsData ?? null,
  };

  useEffect(() => {
    if (!safeState.notification) return;
    const t = window.setTimeout(() => {
      setState((prev) => ({ ...prev, notification: null, notificationType: null }));
    }, 4000);
    return () => window.clearTimeout(t);
  }, [safeState.notification, setState]);

  const clearCentralCards = useCallback(() => {
    currentCentralSectionRef.current = null;
    lastCentralRenderAtRef.current = 0;
    setAssistantCards({
      accounts: [],
      transactions: [],
      standingOrders: [],
      analytics: null,
      incomeAnalytics: null,
      beneficiaries: [],
    });
  }, []);

  useEffect(() => {
    const section = currentCentralSectionRef.current;
    if (!section) return;

    const sectionMatchesView =
      (section === "accounts" && safeState.currentView === "accounts") ||
      (section === "transactions" && safeState.currentView === "transactions") ||
      (section === "standingOrders" && safeState.currentView === "standing-orders") ||
      (section === "analytics" && safeState.currentView === "analytics");

    if (!sectionMatchesView) {
      clearCentralCards();
    }
  }, [clearCentralCards, safeState.currentView]);

  const updateCentralCards = useCallback(
    (section: CentralSection, updater: (prev: AssistantCardsState) => AssistantCardsState) => {
      const now = Date.now();
      const isContinuation =
        currentCentralSectionRef.current === section &&
        now - lastCentralRenderAtRef.current <= CENTRAL_RENDER_WINDOW_MS;

      const base: AssistantCardsState = {
        accounts: [],
        transactions: [],
        standingOrders: [],
        analytics: null,
        beneficiaries: [],
        incomeAnalytics: null,
      };

      setAssistantCards((prev) => updater(isContinuation ? prev : base));
      currentCentralSectionRef.current = section;
      lastCentralRenderAtRef.current = now;
    },
    [],
  );

  useCopilotAction({
    name: "navigate_to_view",
    description: "Naviguer vers une vue bancaire specifique",
    parameters: [
      { name: "view", type: "string", required: true },
      { name: "accountId", type: "string", required: false },
    ],
    handler: ({ view, accountId }) => {
      setState((prev) => ({
        ...prev,
        currentView: view as BankingState["currentView"],
        selectedAccountId: accountId ?? prev.selectedAccountId,
      }));
    },
  });

  useCopilotAction({
    name: "show_notification",
    description: "Afficher une notification dans l'UI",
    parameters: [
      { name: "message", type: "string", required: true },
      { name: "type", type: "string", required: false },
    ],
    handler: ({ message, type }) => {
      setState((prev) => ({
        ...prev,
        notification: message,
        notificationType: (type as BankingState["notificationType"]) ?? "info",
      }));
    },
  });

  useCopilotAction({
    name: "display_account_summary",
    description: "Affiche une carte compte dans la zone centrale.",
    available: "enabled",
    parameters: [
      { name: "accountId", type: "string", required: true },
      { name: "label", type: "string", required: true },
      { name: "balance", type: "number", required: true },
      { name: "iban", type: "string", required: true },
      { name: "currency", type: "string", required: true },
      { name: "type", type: "string", required: true },
      { name: "lastActivity", type: "string", required: true },
    ],
    handler: (args) => {
      const payload = args as Parameters<typeof AccountSummaryCard>[0];
      updateCentralCards("accounts", (prev) => {
        const next = [...prev.accounts];
        const index = next.findIndex((item) => item.accountId === payload.accountId);
        if (index >= 0) next[index] = payload;
        else next.unshift(payload);
        return {
          ...prev,
          accounts: next.slice(0, 6),
          transactions: [],
          standingOrders: [],
          analytics: null,
          incomeAnalytics: null,
        };
      });
      setState((prev) => ({ ...prev, currentView: "accounts" }));
    },
  });

  useCopilotAction({
    name: "display_transaction",
    description: "Affiche une carte transaction dans la zone centrale.",
    available: "enabled",
    parameters: [
      { name: "id", type: "string", required: true },
      { name: "date", type: "string", required: true },
      { name: "label", type: "string", required: true },
      { name: "amount", type: "number", required: true },
      { name: "category", type: "string", required: true },
      { name: "counterparty", type: "string", required: true },
      { name: "status", type: "string", required: true },
    ],
    handler: (args) => {
      const payload = args as Parameters<typeof TransactionCard>[0];
      updateCentralCards("transactions", (prev) => {
        const next = [...prev.transactions];
        const index = next.findIndex((item) => item.id === payload.id);
        if (index >= 0) next[index] = payload;
        else next.unshift(payload);
        return {
          ...prev,
          accounts: [],
          transactions: next.slice(0, 8),
          standingOrders: [],
          analytics: null,
          incomeAnalytics: null,
        };
      });
      setState((prev) => ({ ...prev, currentView: "transactions" }));
    },
  });

  useCopilotAction({
    name: "display_standing_order",
    description: "Affiche un prelevement dans la zone centrale.",
    available: "enabled",
    parameters: [
      { name: "id", type: "string", required: true },
      { name: "label", type: "string", required: true },
      { name: "beneficiaryName", type: "string", required: true },
      { name: "amount", type: "number", required: true },
      { name: "frequency", type: "string", required: true },
      { name: "nextExecution", type: "string", required: true },
      { name: "status", type: "string", required: true },
    ],
    handler: (args) => {
      const payload = args as AssistantCardsState["standingOrders"][number];
      updateCentralCards("standingOrders", (prev) => {
        const next = [...prev.standingOrders];
        const index = next.findIndex((item) => item.id === payload.id);
        if (index >= 0) next[index] = payload;
        else next.unshift(payload);
        return {
          ...prev,
          accounts: [],
          transactions: [],
          standingOrders: next.slice(0, 10),
          analytics: null,
          incomeAnalytics: null,
        };
      });
      setState((prev) => ({ ...prev, currentView: "standing-orders" }));
    },
  });

  useCopilotAction({
    name: "display_analytics_summary",
    description: "Affiche un resume analytique dans la zone centrale.",
    available: "enabled",
    parameters: [
      { name: "title", type: "string", required: true },
      { name: "totalOperations", type: "number", required: true },
      { name: "pendingOperations", type: "number", required: true },
      { name: "topCategory", type: "string", required: true },
      { name: "topCategoryAmount", type: "number", required: true },
      { name: "totalCredits", type: "number", required: true },
      { name: "totalDebits", type: "number", required: true },
    ],
    handler: (args) => {
      updateCentralCards("analytics", (prev) => ({
        ...prev,
        accounts: [],
        transactions: [],
        standingOrders: [],
        analytics: {
          title: String(args.title),
          totalOperations: Number(args.totalOperations),
          pendingOperations: Number(args.pendingOperations),
          topCategory: String(args.topCategory),
          topCategoryAmount: Number(args.topCategoryAmount),
          totalCredits: Number(args.totalCredits),
          totalDebits: Number(args.totalDebits),
          monthlyExpenses: safeState.analyticsData?.monthlyExpenses ?? [],
          categoryBreakdown: safeState.analyticsData?.categoryBreakdown ?? [],
        },
        incomeAnalytics: null,
      }));
      setState((prev) => ({ ...prev, currentView: "analytics" }));
    },
  });

  useCopilotAction({
    name: "display_income_summary",
    description: "Affiche une synthese des revenus dans la zone centrale.",
    available: "enabled",
    parameters: [
      { name: "title", type: "string", required: true },
      { name: "totalIncome", type: "number", required: true },
      { name: "incomeTransactions", type: "number", required: true },
      { name: "topSource", type: "string", required: true },
      { name: "topSourceAmount", type: "number", required: true },
    ],
    handler: (args) => {
      const incomeTxs = safeState.transactions
        .filter((tx) => tx.amount > 0)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      const recentIncomeItems = incomeTxs.slice(0, 5).map((tx) => ({
        id: tx.id,
        label: tx.label,
        counterparty: tx.counterparty,
        amount: tx.amount,
      }));

      const now = new Date();
      const monthlyIncome = Array.from({ length: 5 }).map((_, idx) => {
        const d = new Date(now.getFullYear(), now.getMonth() - (4 - idx), 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const amount = incomeTxs
          .filter((tx) => tx.date.startsWith(key))
          .reduce((sum, tx) => sum + tx.amount, 0);
        return {
          month: d.toLocaleDateString("fr-FR", { month: "short" }),
          amount: Number(amount.toFixed(2)),
        };
      });

      const computedTotalIncome = Number(incomeTxs.reduce((sum, tx) => sum + tx.amount, 0).toFixed(2));
      const computedIncomeTransactions = incomeTxs.length;
      const bySource = incomeTxs.reduce<Record<string, number>>((acc, tx) => {
        acc[tx.counterparty] = (acc[tx.counterparty] ?? 0) + tx.amount;
        return acc;
      }, {});
      const topSourceEntry = Object.entries(bySource).sort((a, b) => b[1] - a[1])[0];

      updateCentralCards("analytics", (prev) => ({
        ...prev,
        accounts: [],
        transactions: [],
        standingOrders: [],
        analytics: null,
        incomeAnalytics: {
          title: String(args.title),
          totalIncome: computedTotalIncome || Number(args.totalIncome),
          incomeTransactions: computedIncomeTransactions || Number(args.incomeTransactions),
          topSource: topSourceEntry?.[0] ?? String(args.topSource),
          topSourceAmount: topSourceEntry?.[1] ?? Number(args.topSourceAmount),
          monthlyIncome,
          recentIncomeItems,
        },
      }));
      setState((prev) => ({ ...prev, currentView: "analytics" }));
    },
  });

  useCopilotAction({
    name: "request_transfer_confirmation",
    description: "Demande une confirmation humaine dans l'IHM principale.",
    available: "enabled",
    parameters: [
      { name: "amount", type: "number", required: true },
      { name: "beneficiaryName", type: "string", required: true },
      { name: "beneficiaryId", type: "string", required: false },
      { name: "iban", type: "string", required: true },
      { name: "label", type: "string", required: false },
      { name: "fromAccountLabel", type: "string", required: false },
      { name: "scheduledDate", type: "string", required: false },
    ],
    handler: (args) => {
      setTransferResult(null);
      const fromAccount =
        safeState.accounts.find((acc) => acc.label === args.fromAccountLabel) ??
        safeState.accounts[0] ??
        null;
      const beneficiary =
        safeState.beneficiaries.find((b) => b.id === args.beneficiaryId) ??
        safeState.beneficiaries.find((b) => b.name === args.beneficiaryName) ??
        null;

      setState((prev) => ({
        ...prev,
        currentView: "transfer",
        selectedAccountId: fromAccount?.id ?? prev.selectedAccountId,
        pendingTransfer: {
          fromAccountId: fromAccount?.id ?? prev.selectedAccountId ?? "",
          tobeneficiaryId: beneficiary?.id ?? args.beneficiaryId ?? "",
          toBeneficiaryName: args.beneficiaryName,
          toIban: args.iban,
          amount: Number(args.amount),
          label: args.label ?? "Virement",
          scheduledDate: args.scheduledDate ?? null,
        },
        transferStatus: "awaiting_confirmation",
      }));

      setIsTransferProcessing(false);
      return { status: "awaiting_confirmation" };
    },
  });

  useCopilotAction({
    // Le nom DOIT correspondre exactement à ce que l'agent appellera depuis Python
    name: "display_beneficiary",
    description: "Affiche une carte bénéficiaire dans la zone centrale.",
    available: "enabled",
    parameters: [
      // Chaque paramètre correspond à une prop du composant BeneficiaryCard
      { name: "id",   type: "string", required: true },
      { name: "name", type: "string", required: true },
      { name: "iban", type: "string", required: true },
      { name: "bank", type: "string", required: true },
    ],
    handler: (args) => {
      const payload = args as AssistantCardsState["beneficiaries"][number];

      updateCentralCards("beneficiaries", (prev) => {
        const next = [...prev.beneficiaries];
        const index = next.findIndex((item) => item.id === payload.id);
        if (index >= 0) next[index] = payload;   // mise à jour si déjà présent
        else next.unshift(payload);              // ajout en tête sinon
        return {
          ...prev,
          // Vider les autres sections pour garder la zone propre
          accounts: [],
          transactions: [],
          standingOrders: [],
          analytics: null,
          incomeAnalytics: null,
          beneficiaries: next.slice(0, 10),      // max 10 cartes
        };
      });
    },
  });
  const handleTransferCancel = useCallback(() => {
    setIsTransferProcessing(false);
    setTransferResult(null);
    setState((prev) => ({
      ...prev,
      pendingTransfer: null,
      transferStatus: "idle",
      notification: "Virement annule.",
      notificationType: "info",
    }));
  }, [setState]);

  const handleTransferConfirm = useCallback(() => {
    if (!safeState.pendingTransfer || isTransferProcessing) return;
    const transfer = safeState.pendingTransfer;

    setIsTransferProcessing(true);
    setState((prev) => ({
      ...prev,
      transferStatus: "processing",
      notification: "Virement en cours de traitement...",
      notificationType: "info",
    }));

    window.setTimeout(() => {
      setState((prev) => {
        if (!prev.pendingTransfer) return { ...prev, transferStatus: "idle" };

        const currentTransfer = prev.pendingTransfer;
        const txId = `tx-sim-${Date.now()}`;
        const reference = `SIM-${Math.floor(Math.random() * 1_000_000).toString().padStart(6, "0")}`;
        const executedAtIso = new Date().toISOString();
        const nextAccounts = prev.accounts.map((acc) =>
          acc.id === currentTransfer.fromAccountId
            ? {
                ...acc,
                balance: Math.round((acc.balance - currentTransfer.amount) * 100) / 100,
                lastActivity: executedAtIso,
              }
            : acc,
        );
        const fromAccountLabel =
          prev.accounts.find((acc) => acc.id === currentTransfer.fromAccountId)?.label ??
          currentTransfer.fromAccountId;

        setTransferResult({
          id: txId,
          amount: currentTransfer.amount,
          beneficiaryName: currentTransfer.toBeneficiaryName,
          fromAccountLabel,
          label: currentTransfer.label || "Virement sortant",
          reference,
          executedAt: executedAtIso,
          status: "completed",
        });

        return {
          ...prev,
          accounts: nextAccounts,
          transactions: [
            {
              id: txId,
              accountId: currentTransfer.fromAccountId,
              date: new Date().toISOString(),
              label: currentTransfer.label || "Virement sortant",
              amount: -Math.abs(currentTransfer.amount),
              category: "Virement",
              counterparty: currentTransfer.toBeneficiaryName,
              status: "completed",
              reference,
            },
            ...prev.transactions,
          ],
          pendingTransfer: null,
          transferStatus: "completed",
          notification: `Virement de ${currentTransfer.amount.toFixed(2)} EUR execute vers ${currentTransfer.toBeneficiaryName}.`,
          notificationType: "success",
        };
      });

      setIsTransferProcessing(false);

      void fetch(`${agentBaseUrl}/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: transfer.fromAccountId,
          label: transfer.label || "Virement sortant",
          amount: -Math.abs(transfer.amount),
          category: "Virement",
          counterparty: transfer.toBeneficiaryName,
          status: "completed",
          date: new Date().toISOString().slice(0, 10),
        }),
      }).catch(() => undefined);

      window.setTimeout(() => {
        setState((prev) => ({ ...prev, transferStatus: "idle" }));
      }, 1200);
    }, 1800);
  }, [isTransferProcessing, safeState.pendingTransfer, setState]);

  const renderView = () => {
    switch (safeState.currentView) {
      case "dashboard":
        return <Dashboard state={safeState} />;
      case "accounts":
        return <AccountsView state={safeState} setState={setState} />;
      case "transactions":
        return <TransactionsView state={safeState} setState={setState} />;
      case "transfer":
        return <TransferView state={safeState} setState={setState} />;
      case "standing-orders":
        return <StandingOrdersView state={safeState} setState={setState} />;
      case "analytics":
        return <AnalyticsView state={safeState} />;
      default:
        return <Dashboard state={safeState} />;
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-navy-950">
      <Sidebar currentView={safeState.currentView} accounts={safeState.accounts} />

      <main className="relative flex-1 overflow-y-auto">
        {safeState.notification && <Notification message={safeState.notification} type={safeState.notificationType ?? "info"} />}

        {(assistantCards.accounts.length > 0 ||
        assistantCards.transactions.length > 0 ||
        assistantCards.standingOrders.length > 0 ||
        assistantCards.analytics !== null ||
        assistantCards.incomeAnalytics !== null ||
        assistantCards.beneficiaries.length > 0) && (
        <section className="mx-6 mt-6 rounded-lg border border-[#1C2E50] bg-[#0A1224] p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-100">Rendus agent (zone centrale)</p>
            <button
              type="button"
              className="rounded border border-[#1C2E50] px-2 py-1 text-xs text-slate-300"
              onClick={clearCentralCards}
            >
              Effacer
            </button>
          </div>
          <div className="flex flex-wrap gap-3">
            {assistantCards.accounts.map((card) => (
              <AccountSummaryCard
                key={card.accountId}
                {...card}
                onNavigate={() =>
                  setState((prev) => ({
                    ...prev,
                    currentView: "transactions",
                    selectedAccountId: card.accountId,
                  }))
                }
              />
            ))}
            {assistantCards.transactions.map((card) => (
              <TransactionCard key={card.id} {...card} />
            ))}
            {assistantCards.standingOrders.map((order) => (
              <StandingOrderAgentCard key={order.id} {...order} />
            ))}
            {assistantCards.beneficiaries.map((b) => (
              <BeneficiaryCard key={b.id} {...b} />
            ))}
            {assistantCards.analytics && <AnalyticsAgentCard {...assistantCards.analytics} />}
            {assistantCards.incomeAnalytics && <IncomeAnalyticsAgentCard {...assistantCards.incomeAnalytics} />}
          </div>
        </section>
      )}


        {safeState.currentView === "transfer" && transferResult && (
          <section className="mx-6 mt-6 rounded-lg border border-emerald-700/40 bg-emerald-950/10 p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold text-emerald-300">Resultat du virement</p>
              <span className="rounded bg-emerald-500/20 px-2 py-1 text-xs font-semibold text-emerald-200">
                Execute
              </span>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded border border-[#1C2E50] bg-[#0d1529] p-3 text-sm">
                <p className="text-slate-400">Beneficiaire</p>
                <p className="font-semibold text-slate-100">{transferResult.beneficiaryName}</p>
                <p className="mt-2 text-slate-400">Compte debite</p>
                <p className="font-semibold text-slate-100">{transferResult.fromAccountLabel}</p>
              </div>
              <div className="rounded border border-[#1C2E50] bg-[#0d1529] p-3 text-sm">
                <p className="text-slate-400">Montant</p>
                <p className="font-semibold text-emerald-300">-{transferResult.amount.toFixed(2)} EUR</p>
                <p className="mt-2 text-slate-400">Reference</p>
                <p className="font-semibold text-slate-100">{transferResult.reference}</p>
              </div>
            </div>
            <div className="mt-3 rounded border border-[#1C2E50] bg-[#0d1529] p-3 text-sm">
              <p className="text-slate-400">Motif</p>
              <p className="font-semibold text-slate-100">{transferResult.label}</p>
              <p className="mt-2 text-slate-400">Execution</p>
              <p className="font-semibold text-slate-100">
                {new Date(transferResult.executedAt).toLocaleString("fr-FR")}
              </p>
            </div>
          </section>
        )}

        {safeState.pendingTransfer &&
          (safeState.transferStatus === "awaiting_confirmation" || safeState.transferStatus === "processing") && (
            <TransferConfirmModal
              transfer={safeState.pendingTransfer}
              fromAccountLabel={
                safeState.accounts.find((acc) => acc.id === safeState.pendingTransfer?.fromAccountId)?.label
              }
              isProcessing={isTransferProcessing || safeState.transferStatus === "processing"}
              onConfirm={handleTransferConfirm}
              onCancel={handleTransferCancel}
            />
          )}

        <div className="animate-fade-in">{renderView()}</div>
      </main>

      <CopilotSidebar
        className="copilotKitSidebar"
        defaultOpen
        labels={{
          title: "Assistant NovaBanque",
          placeholder: "Que puis-je faire pour vous ?",
          initial: "Bonjour. Je peux afficher vos comptes, operations, virements, prelevements et analyses.",
        }}
      />
    </div>
  );
}

function StandingOrderAgentCard({
  label,
  beneficiaryName,
  amount,
  frequency,
  nextExecution,
  status,
}: AssistantCardsState["standingOrders"][number]) {
  const isActive = status.toLowerCase() === "active";
  return (
    <div className="w-[330px] rounded-lg border border-[#1C2E50] bg-[#0d1529] p-4">
      <p className="text-sm text-slate-400">Prelevement</p>
      <p className="mt-1 text-lg font-semibold text-slate-100">{label}</p>
      <p className="mt-1 text-sm text-slate-300">{beneficiaryName}</p>
      <div className="mt-3 flex items-center justify-between text-sm">
        <span className="text-slate-400">Montant</span>
        <span className="font-semibold text-slate-100">{amount.toFixed(2)} EUR</span>
      </div>
      <div className="mt-1 flex items-center justify-between text-sm">
        <span className="text-slate-400">Frequence</span>
        <span className="text-slate-200">{frequency}</span>
      </div>
      <div className="mt-1 flex items-center justify-between text-sm">
        <span className="text-slate-400">Prochaine execution</span>
        <span className="text-slate-200">{nextExecution}</span>
      </div>
      <div className="mt-3 inline-flex rounded px-2 py-1 text-xs font-semibold text-slate-100">
        <span className={isActive ? "text-emerald-300" : "text-amber-300"}>
          {isActive ? "Actif" : "En pause"}
        </span>
      </div>
    </div>
  );
}

function AnalyticsAgentCard({
  title,
  totalOperations,
  pendingOperations,
  topCategory,
  topCategoryAmount,
  totalCredits,
  totalDebits,
  monthlyExpenses,
  categoryBreakdown,
}: NonNullable<AssistantCardsState["analytics"]>) {
  const topCategories = categoryBreakdown.slice(0, 4);
  const totalCategories = topCategories.reduce((sum, row) => sum + row.amount, 0);
  const maxMonthly = Math.max(1, ...monthlyExpenses.map((row) => row.amount));
  const creditDebitTotal = Math.max(1, totalCredits + totalDebits);
  const creditRatio = (totalCredits / creditDebitTotal) * 100;
  const debitRatio = (totalDebits / creditDebitTotal) * 100;
  const donutGradient =
    topCategories.length > 0
      ? (() => {
          let cursor = 0;
          const parts = topCategories.map((row) => {
            const start = cursor;
            const ratio = totalCategories > 0 ? (row.amount / totalCategories) * 100 : 0;
            cursor += ratio;
            return `${row.color} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`;
          });
          return `conic-gradient(${parts.join(", ")})`;
        })()
      : "conic-gradient(#1C2E50 0% 100%)";

  return (
    <div className="w-[360px] rounded-lg border border-[#1C2E50] bg-[#0d1529] p-4">
      <p className="text-xs uppercase tracking-wide text-slate-400">{title}</p>
      <p className="mt-2 text-lg font-semibold text-slate-100">Synthese analytique</p>
      <div className="mt-4 space-y-2 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Operations analysees</span>
          <span className="font-semibold text-slate-100">{totalOperations}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">En attente</span>
          <span className="font-semibold text-amber-300">{pendingOperations}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Categorie dominante</span>
          <span className="font-semibold text-slate-100">{topCategory}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Montant categorie dominante</span>
          <span className="font-semibold text-slate-100">{topCategoryAmount.toFixed(2)} EUR</span>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded border border-[#1C2E50] bg-[#091126] p-2">
          <p className="text-xs text-slate-400">Credits</p>
          <p className="mt-1 font-semibold text-emerald-300">+{totalCredits.toFixed(2)} EUR</p>
        </div>
        <div className="rounded border border-[#1C2E50] bg-[#091126] p-2">
          <p className="text-xs text-slate-400">Debits</p>
          <p className="mt-1 font-semibold text-rose-300">-{totalDebits.toFixed(2)} EUR</p>
        </div>
      </div>

      <div className="mt-4">
        <p className="mb-2 text-xs text-slate-400">Flux credits/debits</p>
        <div className="h-2 overflow-hidden rounded-full bg-[#091126]">
          <div
            className="h-full bg-emerald-400"
            style={{ width: `${Math.max(4, creditRatio)}%`, float: "left" }}
          />
          <div
            className="h-full bg-rose-400"
            style={{ width: `${Math.max(4, debitRatio)}%`, float: "left" }}
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-[100px_1fr] gap-3">
        <div className="flex items-center justify-center">
          <div
            className="relative h-20 w-20 rounded-full"
            style={{ background: donutGradient }}
          >
            <div className="absolute inset-[10px] rounded-full bg-[#0d1529]" />
          </div>
        </div>
        <div className="space-y-1">
          {topCategories.length === 0 ? (
            <p className="text-xs text-slate-500">Aucune categorie</p>
          ) : (
            topCategories.map((row) => (
              <div key={row.category} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: row.color }}
                  />
                  <span className="text-slate-300">{row.category}</span>
                </div>
                <span className="text-slate-200">{row.amount.toFixed(0)} EUR</span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="mt-4">
        <p className="mb-2 text-xs text-slate-400">Tendance depenses mensuelles</p>
        <div className="flex items-end gap-2">
          {monthlyExpenses.length === 0 ? (
            <p className="text-xs text-slate-500">Aucune tendance disponible</p>
          ) : (
            monthlyExpenses.slice(-6).map((row) => (
              <div key={row.month} className="flex w-10 flex-col items-center gap-1">
                <div
                  className="w-7 rounded-t bg-gradient-to-t from-[#2A3F6E] to-[#63B3ED]"
                  style={{ height: `${Math.max(8, (row.amount / maxMonthly) * 72)}px` }}
                />
                <span className="text-[10px] text-slate-400">{row.month}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function IncomeAnalyticsAgentCard({
  title,
  totalIncome,
  incomeTransactions,
  topSource,
  topSourceAmount,
  monthlyIncome,
  recentIncomeItems,
}: NonNullable<AssistantCardsState["incomeAnalytics"]>) {
  const maxMonthly = Math.max(1, ...monthlyIncome.map((row) => row.amount));
  return (
    <div className="w-[360px] rounded-lg border border-[#1C2E50] bg-[#0d1529] p-4">
      <p className="text-xs uppercase tracking-wide text-slate-400">{title}</p>
      <p className="mt-2 text-lg font-semibold text-slate-100">Synthese revenus</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded border border-[#1C2E50] bg-[#091126] p-2">
          <p className="text-xs text-slate-400">Revenus recents</p>
          <p className="mt-1 font-semibold text-emerald-300">+{totalIncome.toFixed(2)} EUR</p>
        </div>
        <div className="rounded border border-[#1C2E50] bg-[#091126] p-2">
          <p className="text-xs text-slate-400">Nb transactions</p>
          <p className="mt-1 font-semibold text-slate-100">{incomeTransactions}</p>
        </div>
      </div>
      <div className="mt-3 rounded border border-[#1C2E50] bg-[#091126] p-2 text-sm">
        <p className="text-slate-400">Source principale</p>
        <p className="mt-1 font-semibold text-slate-100">{topSource}</p>
        <p className="text-emerald-300">+{topSourceAmount.toFixed(2)} EUR</p>
      </div>
      <div className="mt-4">
        <p className="mb-2 text-xs text-slate-400">Tendance revenus</p>
        <div className="flex items-end gap-2">
          {monthlyIncome.length === 0 ? (
            <p className="text-xs text-slate-500">Aucune tendance disponible</p>
          ) : (
            monthlyIncome.slice(-6).map((row) => (
              <div key={row.month} className="flex w-10 flex-col items-center gap-1">
                <div
                  className="w-7 rounded-t bg-gradient-to-t from-[#1D7F5E] to-[#68D391]"
                  style={{ height: `${Math.max(8, (row.amount / maxMonthly) * 72)}px` }}
                />
                <span className="text-[10px] text-slate-400">{row.month}</span>
              </div>
            ))
          )}
        </div>
      </div>
      <div className="mt-4">
        <p className="mb-2 text-xs text-slate-400">Derniers revenus</p>
        <div className="space-y-1">
          {recentIncomeItems.length === 0 ? (
            <p className="text-xs text-slate-500">Aucun revenu recent</p>
          ) : (
            recentIncomeItems.map((item) => (
              <div key={item.id} className="flex items-center justify-between text-xs">
                <div className="truncate pr-3 text-slate-300">
                  {item.label} ({item.counterparty})
                </div>
                <div className="font-semibold text-emerald-300">+{item.amount.toFixed(2)} EUR</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}