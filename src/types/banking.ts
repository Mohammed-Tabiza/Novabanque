export type BankingView =
  | "dashboard"
  | "accounts"
  | "transactions"
  | "transfer"
  | "standing-orders"
  | "analytics";

export type NotificationType = "success" | "error" | "info" | null;

export interface Account {
  id: string;
  label: string;
  iban: string;
  balance: number;
  currency: string;
  type: string;
  lastActivity: string;
}

export interface Transaction {
  id: string;
  accountId: string;
  date: string;
  label: string;
  amount: number;
  category: string;
  counterparty: string;
  status: string;
  reference?: string | null;
}

export interface Beneficiary {
  id: string;
  name: string;
  iban: string;
  bank: string;
}

export interface StandingOrder {
  id: string;
  label: string;
  beneficiaryId: string;
  beneficiaryName: string;
  amount: number;
  frequency: string;
  nextExecution: string;
  status: string;
}

export interface PendingTransfer {
  fromAccountId: string;
  tobeneficiaryId: string;
  toBeneficiaryName: string;
  toIban: string;
  amount: number;
  label: string;
  scheduledDate?: string | null;
}

export interface AnalyticsData {
  monthlyExpenses: Array<{ month: string; amount: number }>;
  categoryBreakdown: Array<{ category: string; amount: number; color: string }>;
}

export interface BankingState {
  currentView: BankingView;
  selectedAccountId: string | null;
  accounts: Account[];
  transactions: Transaction[];
  beneficiaries: Beneficiary[];
  standingOrders: StandingOrder[];
  pendingTransfer: PendingTransfer | null;
  transferStatus: "idle" | "awaiting_confirmation" | "processing" | "completed";
  notification: string | null;
  notificationType: NotificationType;
  analyticsData: AnalyticsData | null;
}

const DEMO_ACCOUNTS: Account[] = [
  {
    id: "acc-main",
    label: "Compte Courant Principal",
    iban: "FR7612345678901234567890185",
    balance: 3245.77,
    currency: "EUR",
    type: "current",
    lastActivity: "2026-02-21T14:18:00Z",
  },
  {
    id: "acc-savings",
    label: "Epargne Projet Maison",
    iban: "FR2617542390014567890123456",
    balance: 18540.0,
    currency: "EUR",
    type: "savings",
    lastActivity: "2026-02-19T09:10:00Z",
  },
  {
    id: "acc-joint",
    label: "Compte Joint Famille",
    iban: "FR9018265000019988776655443",
    balance: 1298.42,
    currency: "EUR",
    type: "joint",
    lastActivity: "2026-02-20T18:05:00Z",
  },
];

const DEMO_BENEFICIARIES: Beneficiary[] = [
  {
    id: "ben-landlord",
    name: "SCI Bellevue",
    iban: "FR7630001007941234567890185",
    bank: "BNP Paribas",
  },
  {
    id: "ben-energy",
    name: "EDF Service Clients",
    iban: "FR3030004000031234567890143",
    bank: "Société Générale",
  },
  {
    id: "ben-insurance",
    name: "AXA Assurance Auto",
    iban: "FR7630057002011234567890112",
    bank: "Banque Populaire",
  },
  {
    id: "ben-sister",
    name: "Lea Martin",
    iban: "FR1420041010050500013M02606",
    bank: "Crédit Agricole",
  },
];

const DEMO_TRANSACTIONS: Transaction[] = [
  {
    id: "tx-001",
    accountId: "acc-main",
    date: "2026-02-21T08:12:00Z",
    label: "Salaire Fevrier",
    amount: 3200,
    category: "Revenus",
    counterparty: "NovaTech SAS",
    status: "completed",
    reference: "PAY-2026-02",
  },
  {
    id: "tx-002",
    accountId: "acc-main",
    date: "2026-02-21T12:04:00Z",
    label: "Courses hebdomadaires",
    amount: -86.43,
    category: "Alimentation",
    counterparty: "Carrefour City",
    status: "completed",
    reference: "CB-7821",
  },
  {
    id: "tx-003",
    accountId: "acc-main",
    date: "2026-02-20T07:32:00Z",
    label: "Abonnement Navigo",
    amount: -84.1,
    category: "Transport",
    counterparty: "IDFM Mobilites",
    status: "completed",
    reference: "SEPA-TRP-22",
  },
  {
    id: "tx-004",
    accountId: "acc-main",
    date: "2026-02-20T19:15:00Z",
    label: "Restaurant equipe",
    amount: -54.8,
    category: "Loisirs",
    counterparty: "Bistro Republique",
    status: "completed",
    reference: "CB-4490",
  },
  {
    id: "tx-005",
    accountId: "acc-main",
    date: "2026-02-19T10:22:00Z",
    label: "Loyer",
    amount: -1120,
    category: "Logement",
    counterparty: "SCI Bellevue",
    status: "completed",
    reference: "SEPA-LOYER",
  },
  {
    id: "tx-006",
    accountId: "acc-main",
    date: "2026-02-18T16:48:00Z",
    label: "Facture Electricite",
    amount: -93.7,
    category: "Services",
    counterparty: "EDF",
    status: "completed",
    reference: "SEPA-EDF-02",
  },
  {
    id: "tx-007",
    accountId: "acc-main",
    date: "2026-02-17T13:06:00Z",
    label: "Transfert vers epargne",
    amount: -500,
    category: "Epargne",
    counterparty: "Epargne Projet Maison",
    status: "completed",
    reference: "VIR-EPG-001",
  },
  {
    id: "tx-008",
    accountId: "acc-main",
    date: "2026-02-16T15:29:00Z",
    label: "Remboursement Lea",
    amount: 45,
    category: "Virement",
    counterparty: "Lea Martin",
    status: "completed",
    reference: "VIR-REC-912",
  },
  {
    id: "tx-009",
    accountId: "acc-main",
    date: "2026-02-22T09:10:00Z",
    label: "Achat en ligne",
    amount: -67.9,
    category: "Autres",
    counterparty: "Marketplace FR",
    status: "pending",
    reference: "CB-ENC-3321",
  },
  {
    id: "tx-010",
    accountId: "acc-main",
    date: "2026-02-15T11:50:00Z",
    label: "Pharmacie",
    amount: -24.2,
    category: "Sante",
    counterparty: "Pharmacie Centrale",
    status: "completed",
    reference: "CB-1208",
  },
  {
    id: "tx-011",
    accountId: "acc-savings",
    date: "2026-02-17T13:07:00Z",
    label: "Alimentation epargne",
    amount: 500,
    category: "Epargne",
    counterparty: "Compte Courant Principal",
    status: "completed",
    reference: "VIR-IN-EPG-001",
  },
  {
    id: "tx-012",
    accountId: "acc-savings",
    date: "2026-01-30T09:30:00Z",
    label: "Interets mensuels",
    amount: 22.75,
    category: "Revenus",
    counterparty: "NovaBanque",
    status: "completed",
    reference: "INT-2026-01",
  },
  {
    id: "tx-013",
    accountId: "acc-joint",
    date: "2026-02-20T18:03:00Z",
    label: "Supermarche famille",
    amount: -132.58,
    category: "Alimentation",
    counterparty: "Monoprix",
    status: "completed",
    reference: "CB-JNT-8832",
  },
  {
    id: "tx-014",
    accountId: "acc-joint",
    date: "2026-02-18T08:21:00Z",
    label: "Creche",
    amount: -380,
    category: "Services",
    counterparty: "Creche Les Poussins",
    status: "completed",
    reference: "SEPA-CRCH-02",
  },
  {
    id: "tx-015",
    accountId: "acc-joint",
    date: "2026-02-14T09:10:00Z",
    label: "Participation Noel",
    amount: 250,
    category: "Virement",
    counterparty: "Thomas Martin",
    status: "completed",
    reference: "VIR-IN-JNT-04",
  },
];

const DEMO_STANDING_ORDERS: StandingOrder[] = [
  {
    id: "so-001",
    label: "Loyer mensuel",
    beneficiaryId: "ben-landlord",
    beneficiaryName: "SCI Bellevue",
    amount: 1120,
    frequency: "mensuel",
    nextExecution: "2026-03-05",
    status: "active",
  },
  {
    id: "so-002",
    label: "Assurance auto",
    beneficiaryId: "ben-insurance",
    beneficiaryName: "AXA Assurance Auto",
    amount: 89.9,
    frequency: "mensuel",
    nextExecution: "2026-03-12",
    status: "active",
  },
  {
    id: "so-003",
    label: "Virement epargne",
    beneficiaryId: "acc-savings",
    beneficiaryName: "Epargne Projet Maison",
    amount: 500,
    frequency: "mensuel",
    nextExecution: "2026-03-18",
    status: "paused",
  },
];

const DEMO_ANALYTICS: AnalyticsData = {
  monthlyExpenses: [
    { month: "Oct", amount: 2150 },
    { month: "Nov", amount: 2375 },
    { month: "Dec", amount: 2810 },
    { month: "Jan", amount: 2485 },
    { month: "Fev", amount: 2068 },
  ],
  categoryBreakdown: [
    { category: "Logement", amount: 1120, color: "#E6B422" },
    { category: "Alimentation", amount: 448, color: "#48BB78" },
    { category: "Services", amount: 312, color: "#ED8936" },
    { category: "Transport", amount: 178, color: "#4299E1" },
    { category: "Loisirs", amount: 132, color: "#9F7AEA" },
    { category: "Sante", amount: 92, color: "#F56565" },
  ],
};

export const INITIAL_BANKING_STATE: BankingState = {
  currentView: "dashboard",
  selectedAccountId: DEMO_ACCOUNTS[0].id,
  accounts: DEMO_ACCOUNTS,
  transactions: DEMO_TRANSACTIONS,
  beneficiaries: DEMO_BENEFICIARIES,
  standingOrders: DEMO_STANDING_ORDERS,
  pendingTransfer: null,
  transferStatus: "idle",
  notification: "Mode demonstration active: donnees fictives chargees.",
  notificationType: "info",
  analyticsData: DEMO_ANALYTICS,
};

export const formatCurrency = (amount: number, currency = "EUR") =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
