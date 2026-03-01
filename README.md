# NovaBanque - Application bancaire IA (CopilotKit + Google ADK)

Application minimale testable avec les 4 patterns CopilotKit:

1. Shared State (`useAgent`) via `BankingState`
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
- Ollama en cours d'execution avec le modele souhaite (ex: `ollama run minimax-m2.5:cloud`)

> **Note:**  Le LLM est servi
> localement via Ollama, aussi bien pour l'agent Python (LiteLLM) que pour
> le runtime CopilotKit (OpenAIAdapter compatible).

## Installation

```bash
npm install
npm run install:agent
```

## Configuration

```bash
cp .env.example .env.local
```

Puis renseigner `.env.local` avec les valeurs suivantes (adapter les URLs si Ollama
tourne sur un autre port ou une autre machine) :

```env
# ── Connexion frontend → agent ───────────────────────────────────
AGENT_URL=http://127.0.0.1:8000/adk

# ── Backend Python : Google ADK / LiteLLM ────────────────────────
# Prefixe "ollama/" obligatoire pour que LiteLLM route vers Ollama
LITELLM_MODEL=ollama/minimax-m2.5:cloud
LITELLM_API_BASE=http://127.0.0.1:11434
LITELLM_API_KEY=ollama

# SDK Python openai (lu par adk_agui_middleware au moment de l'import)
# Sans ces deux variables, le SDK part vers api.openai.com -> erreur 401
OPENAI_API_KEY=ollama
OPENAI_BASE_URL=http://127.0.0.1:11434/v1

# ── Frontend Next.js : CopilotKit runtime → Ollama ───────────────
OLLAMA_MODEL=minimax-m2.5:cloud
OLLAMA_BASE_URL=http://127.0.0.1:11434/v1
OLLAMA_API_KEY=ollama
```

### Les variables df'environnements

Trois couches distinctes consomment chacune leur propre configuration :

| Couche | Variables lues | Raison |
|---|---|---|
| `agent.py` (LiteLLM) | `LITELLM_MODEL`, `LITELLM_API_BASE`, `LITELLM_API_KEY` | LiteLLM route l'appel vers Ollama |
| `agent.py` (SDK openai interne) | `OPENAI_API_KEY`, `OPENAI_BASE_URL` | `adk_agui_middleware` crée un client `openai.OpenAI()` implicite ; sans ces variables il appelle `api.openai.com` |
| `route.ts` (CopilotKit runtime) | `OLLAMA_MODEL`, `OLLAMA_BASE_URL`, `OLLAMA_API_KEY` | `OpenAIAdapter` configuré avec un client OpenAI pointant vers Ollama |

### Erreur 401 "Incorrect API key" — cause et solution

Si vous voyez cette erreur dans les logs :

```
Agent execution failed: [Error [AI_APICallError]: Incorrect API key provided]
url: 'https://api.openai.com/v1/responses'
```

Cela signifie que `OPENAI_API_KEY` et/ou `OPENAI_BASE_URL` ne sont pas définies.
Le SDK Python `openai` (≥ 1.x) lit ces variables **au moment de l'import du module**,
avant même l'exécution de votre code. `adk_agui_middleware` instancie alors un client
qui pointe vers `api.openai.com` par défaut.

Le patch dans `agent.py` force ces variables avant les imports ADK :

```python
_ollama_base = os.getenv("LITELLM_API_BASE", "http://localhost:11434")
os.environ.setdefault("OPENAI_API_KEY", os.getenv("LITELLM_API_KEY", "ollama"))
os.environ.setdefault("OPENAI_BASE_URL", _ollama_base.rstrip("/") + "/v1")

from google.adk.agents import LlmAgent   # import APRES le patch
from adk_agui_middleware import ...
```

## Demarrage

```bash
npm run dev
```

- UI: `http://localhost:3000`
- Agent: `http://localhost:8000`
- Sante agent: `http://localhost:8000/health`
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
- `Montre mes revenus`
- `Liste mes prelevements automatiques`

## Notes sur les patterns CopilotKit

### `useAgent` (ex `useCoAgent`)

`useCoAgent` est deprecated depuis CopilotKit 1.8. Le projet utilise `useAgent`
importe depuis `@copilotkit/react-core` :

```ts
import { useAgent } from "@copilotkit/react-core";

const { agent } = useAgent({ agentId: "default" });
// Lire l'etat : agent.state
// Ecrire l'etat : agent.setState(newState)
```

## Structure du projet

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
