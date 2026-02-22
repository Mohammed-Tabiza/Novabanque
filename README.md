# NovaBanque - Application bancaire IA (CopilotKit + Google ADK)

Application minimale testable avec les 4 patterns CopilotKit:

1. Shared State (`useCoAgent`) via `BankingState`
2. Frontend Actions (`useCopilotAction`)
3. Generative UI (cards React dans le chat)
4. Human-in-the-Loop (confirmation de virement)

## Architecture

```txt
React Frontend (Next.js + CopilotKit)
  src/app/page.tsx
  src/app/api/copilotkit/route.ts
      |
      | AG-UI protocol (Copilot runtime -> ADK endpoint)
      v
Python Backend (FastAPI + Google ADK)
  agent/agent.py
  agent/novabanque.db (SQLite, auto-seed)
```

## Prerequis

- Node.js 18+
- Python 3.12+
- Cle Google API (`GOOGLE_API_KEY`)

## Installation

```bash
npm install
npm run install:agent
```

## Configuration

```bash
cp .env.example .env.local
```

Puis renseigner:

```env
GOOGLE_API_KEY=votre_cle
AGENT_URL=http://localhost:8000/adk
```

## Demarrage

```bash
npm run dev
```

- UI: `http://localhost:3000`
- Agent: `http://localhost:8000`
- Donnees fictives: stockees en SQLite dans `agent/novabanque.db`

## Reinitialiser les donnees fictives

```bash
rm agent/novabanque.db
```

Sous Windows PowerShell:

```powershell
Remove-Item agent/novabanque.db
```

## Prompts de test

- `Affiche mes comptes`
- `Montre mes dernieres transactions`
- `Je veux faire un virement de 500 EUR a Marie Dupont`
- `Analyse mes depenses`

## Structure creee

```txt
agent/
  agent.py
  requirements.txt
src/
  app/
    layout.tsx
    page.tsx
    globals.css
    api/copilotkit/route.ts
  components/
    Sidebar.tsx
    Dashboard.tsx
    AccountsView.tsx
    TransactionsView.tsx
    TransferView.tsx
    StandingOrdersView.tsx
    AnalyticsView.tsx
    Notification.tsx
    TransferConfirmModal.tsx
    generative/
      AccountSummaryCard.tsx
      TransactionCard.tsx
  types/
    banking.ts
```
