# CodeImpact AI

CodeImpact AI helps Python developers see what a proposed function change could affect before they merge it. Upload a repository ZIP or load the built-in demo, edit a function in the browser, and trace the impact through callers, API endpoints, and tests.

- **Live app:** [code-impact-ai.vercel.app](https://code-impact-ai.vercel.app/)
- **Try the demo:** [Open the dashboard](https://code-impact-ai.vercel.app/dashboard)
- **Backend:** [Health check](https://codeimpact-ai-backend.onrender.com/health)

## What you can do

- **Analyze a change.** Compare the original and proposed versions of a Python function and inspect direct and transitive callers.
- **Explore the dependency graph.** Follow call paths to affected functions, endpoints, and tests, and review the impact breakdown.
- **Preview a new function.** Propose a function in an existing or new Python file and inspect how it connects to the repository. Proposals leave the uploaded repository unchanged.
- **Explain and share results.** Request an AI explanation, ask the workspace assistant about a report, or export the analysis as Markdown. AI features require consent.

## Try it in two minutes

1. Open the [dashboard](https://code-impact-ai.vercel.app/dashboard) and select **Load demo repository**. No account is required.
2. Open `calculate_price`. In the **After** editor, replace the return line with `return price * quantity * 1.18`.
3. Select **Analyze impact** and inspect the path to `generate_invoice`. The invoice already applies tax to the subtotal, so adding tax in the pricing function could apply it twice.
4. Review the affected tests and export the report if you want to share the findings.

## How it works

FastAPI indexes Python files using the built-in `ast` module and builds a directed call graph. Starting from the changed function, a reverse breadth-first traversal finds direct callers first and then callers farther up the chain. The dashboard visualizes those paths and flags tests and endpoints for review. Groq powers optional explanations and workspace chat.

| Layer | Technologies |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, Monaco Editor, Cytoscape.js |
| Backend | Python, FastAPI, Pydantic, Uvicorn |
| Analysis and sessions | Python AST, reverse breadth-first traversal, SQLite guest-session metadata |
| AI and hosting | Groq, Vercel for the frontend, Render for the API |

## Architecture and request flow

```mermaid
flowchart TD
    Browser["React dashboard"] --> API["FastAPI API"]
    API --> Session["SQLite sessions"]
    API --> Index["Python AST and NetworkX"]
    Index --> Engine["Change and impact analysis"]
    Engine --> Store["In-memory workspace"]
    API --> Groq["Groq, with consent"]
```

1. The frontend obtains a guest bearer token and opens the bundled demo or uploads a ZIP. The API validates the archive and indexes Python source without executing it.
2. The index collects callable symbols and resolves supported local and imported calls. It stores a directed edge from each caller to its callee in NetworkX. Recognized tests and route handlers are identified in the graph.
3. For an edit, the backend compares the original and proposed function ASTs. It checks the signature, decorators, return expressions and annotations, and call changes. The report also includes a unified text diff.
4. Reverse breadth-first search visits graph predecessors from the changed function. Distance 1 means a direct caller. Distance 2 or more means a transitive caller. The visited set handles cycles, and the stored path shows how a caller reaches the changed function.
5. The result combines call chains, affected tests, and a heuristic risk score informed by distance, change severity, node type, and the number of callers. Use the score to prioritize review. It does not measure the probability of a regression.
6. The frontend renders the results and can request an AI explanation or download a Markdown report.

### Reading the results

| Result | What it tells you |
| --- | --- |
| Resolved call path | The analyzer found a chain of calls in the indexed Python code. |
| Affected caller or test | Review this code because it can reach the edited function. Run relevant tests separately. |
| AI explanation or checklist | A suggested failure scenario or validation step based on the supplied evidence. |
| Formatting-only change | The before and after text differs, but the parsed function AST is equivalent. |

### Preview a new function

In the dashboard, load the demo, click **Add function**, choose the pricing file, and paste:

```python
def bulk_total(price, quantity):
    return calculate_price(price, quantity) * 0.9
```

Click **Add to file preview**, review the combined source, then click **Analyze project impact**. The analysis shows the proposed function's dependency on `calculate_price`. The demo has no existing caller of `bulk_total`. For an addition, the backend indexes a temporary repository snapshot so it can report both dependencies of the proposed function and any existing callers that can now resolve it.

## Source map

| Path | Responsibility |
| --- | --- |
| `backend/app/main.py` | FastAPI routes, CORS, request orchestration, and report downloads |
| `backend/app/core/archive.py` | ZIP validation and Python source extraction |
| `backend/app/core/index.py` | AST indexing, call resolution, and NetworkX graph construction |
| `backend/app/core/impact.py` | Edit classification, reverse traversal, risk scoring, and addition previews |
| `backend/app/auth.py` | SQLite-backed accounts and session tokens, including guest sessions |
| `backend/app/store.py` | In-memory repositories and analysis results scoped to a workspace |
| `backend/app/schemas.py` | Pydantic models for requests and AI responses |
| `backend/app/llm.py` | Groq requests, explanation validation, and assistant context |
| `backend/app/report.py` | Markdown report generation |
| `backend/demo_repo/` | Example checkout, pricing, invoice, receipt, and inventory code with tests |
| `frontend/src/pages/` | Landing page, workspace entry, and dashboard |
| `frontend/src/components/` | Monaco editor, Cytoscape graph, results views, and assistant UI |
| `frontend/src/hooks/useAnalysis.js` | Analysis state and interaction flow |
| `frontend/src/services/api.js` | Axios client, guest tokens, API requests, and file downloads |
| `frontend/vercel.json` and `render.yaml` | Frontend route rewrites and backend deployment configuration |

## API reference

Open [Swagger UI](https://codeimpact-ai-backend.onrender.com/docs) for schemas and interactive requests. Application routes use the `/api/v1` prefix. Backend health is at `/health`.

| Method | Path after `/api/v1` | Purpose |
| --- | --- | --- |
| POST | `/auth/guest` | Create a guest workspace session and return its token |
| POST | `/auth/register`, `/auth/login` | Register or authenticate an account through the API |
| GET | `/auth/me` | Retrieve the current identity |
| POST | `/auth/logout` | End the current session |
| POST | `/repositories/upload` | Upload a ZIP in multipart field `file` |
| POST | `/repositories/demo` | Open the bundled demo repository |
| GET | `/repositories/{repo_id}` | Retrieve repository metadata |
| GET | `/repositories/{repo_id}/graph` | Retrieve the dependency graph |
| GET | `/repositories/{repo_id}/functions` | List functions and indexed files |
| GET | `/repositories/{repo_id}/source?function_id=…` | Read the selected function source |
| DELETE | `/repositories/{repo_id}` | Discard the current repository workspace |
| POST | `/analysis/run` | Analyze an edit using `repository_id`, `function_id`, and `after_code` |
| POST | `/analysis/add/preview` | Preview an addition using `repository_id`, `file`, and `after_code` |
| POST | `/analysis/add` | Analyze a proposed addition using the same payload as preview |
| GET | `/analysis/{analysis_id}` | Retrieve a saved analysis |
| POST | `/analysis/{analysis_id}/explain` | Generate an explanation with `allow_external_ai: true` |
| GET | `/reports/{analysis_id}/markdown` | Download the analysis as Markdown |
| POST | `/assistant/chat` | Ask about the app or pass an analysis ID for report context, with AI consent |

For protected routes, send `Authorization: Bearer <token>` using the token for the workspace that owns the repository and analysis.

## Run locally

Install Python 3.13 and a version of Node.js supported by the project's Vite dependency. Clone the repository and open two terminals in the project folder.

```bash
git clone https://github.com/guvvadimanohar-ux/CodeImpact-AI.git
cd CodeImpact-AI
```

**Terminal 1 — API**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

**Terminal 2 — Frontend**

```bash
cd frontend
npm ci
npm run dev
```

Open the [local dashboard](http://localhost:5173/dashboard) or the [local API docs](http://localhost:8000/docs). For AI features, set `GROQ_API_KEY` in the backend environment or in a local `backend/.env` file before starting the server. Keep that key out of Git. Static analysis works without it.

## AI, storage, and configuration

**Explain impact** sends bounded snippets of the edited function and selected related functions to Groq, along with graph evidence. The workspace assistant sends the question, recent chat messages, and selected report metadata when an analysis is attached. It does not attach uploaded source files. Static analysis and Markdown export can run without Groq.

| Variable | Where | Default or purpose |
| --- | --- | --- |
| `GROQ_API_KEY` | Backend | Enables external AI calls |
| `GROQ_MODEL` | Backend | `openai/gpt-oss-120b` |
| `ALLOWED_ORIGINS` | Backend | JSON array of allowed frontend origins. Defaults to local Vite origins on port 5173 |
| `AUTH_DB_PATH` | Backend | `data/auth.sqlite3` |
| `AUTH_SESSION_SECONDS` | Backend | `28800` seconds |
| `REPOSITORY_TTL_SECONDS` | Backend | `3600` seconds |
| `MAX_REPOSITORIES` | Backend | `10` |
| `MAX_UPLOAD_MB` | Backend | `10` MiB compressed |
| `MAX_UNCOMPRESSED_MB` | Backend | `30` MiB uncompressed |
| `MAX_PYTHON_FILES` | Backend | `500` |
| `VITE_API_BASE_URL` | Frontend | `http://localhost:8000/api/v1` |

SQLite stores account and session data. Repository source and analysis results live in the backend process. Reload the repository after workspace expiry or a backend restart. Keep one backend instance and one Uvicorn worker while using the in-memory store.

## Deployment configuration

| Host | Setting | Value |
| --- | --- | --- |
| Vercel | Root directory | `frontend` |
| Vercel | `VITE_API_BASE_URL` | `https://codeimpact-ai-backend.onrender.com/api/v1` |
| Render | Root directory | `backend` |
| Render | `ALLOWED_ORIGINS` | `["https://code-impact-ai.vercel.app"]` |
| Render | Health check path | `/health` |

Use `pip install -r requirements.txt` as the Render build command and `uvicorn app.main:app --host 0.0.0.0 --port $PORT` as the start command. Use `npm ci` and `npm run build` in Vercel and publish `dist`. Set production environment variables before deploying.

## Analysis scope

The graph covers statically resolvable Python calls. Dynamic dispatch can hide relationships, so treat findings as a guide for code review and test selection. The service analyzes uploaded source without executing it. Repositories and reports are held in memory and clear on restart. Use the bundled demo or nonconfidential code on the public deployment.

## Verify and troubleshoot

```bash
curl -fsS http://localhost:8000/health
```

Run `npm run build` from `frontend/` to check the production bundle. For an end-to-end check, load the demo, analyze the pricing edit, inspect the graph, and download the Markdown report. With Groq configured, request an explanation and try the assistant with consent enabled.

| Symptom | What to check |
| --- | --- |
| The API hostname shows a 404 | Use `/health` for service status or `/docs` for the API reference. |
| Dashboard loads, but the demo fails | Verify the deployed frontend's API base URL and the backend's exact allowed frontend origin. Rebuild the frontend after a Vite environment variable change. |
| Refreshing `/dashboard` gives 404 | Deploy the rewrite in `frontend/vercel.json` so direct navigation serves the Vite app. |
| The workspace disappeared | Reopen the demo or upload the ZIP again after expiry or restart. |
| AI is unavailable | Verify the backend Groq key, model, and dashboard consent. The static report remains available. |

## Future improvements

- Compare Git pull requests directly and post impact summaries during review.
- Improve static analysis for dynamic Python patterns and add support for other languages.
- Persist workspaces and move larger repository analyses to background jobs.
- Integrate with CI to suggest which tests to run, then show actual execution results alongside static findings.

