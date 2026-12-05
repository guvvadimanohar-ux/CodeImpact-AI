# CodeImpact AI

CodeImpact AI traces how a hypothetical Python function change may affect its callers,
endpoints, and tests. It parses ZIP archives in memory, builds a directed call graph,
and uses reverse breadth-first traversal to find affected callers. The frontend displays
the graph, risk scores, call paths, and a downloadable Markdown report.

## Run locally

Open two terminals from the project root. The backend was verified using Python 3.14
and targets Python 3.13 on Render. The frontend uses the Node version supported by
its Vite dependency.

**Backend**

```sh
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp -n .env.example .env
python -m uvicorn app.main:app --reload --port 8000
```

FastAPI docs are at [localhost:8000/docs](http://localhost:8000/docs).

**Frontend**

```sh
cd frontend
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). If the API uses a different URL, copy
`frontend/.env.example` to `frontend/.env`, set `VITE_API_BASE_URL`, and restart Vite.

## Demo

1. Open the dashboard and select **Load demo repository** and open `calculate_price`.
2. Change the return expression to `price * quantity * 1.18` in the **After** editor.
3. Run **Analyze impact**. The demo finds 10 affected callers, including 5 of 8 detected tests.
4. Inspect `generate_invoice` and its call chain. The invoice already applies tax to the order subtotal.
5. Optionally generate AI explanations and export the Markdown report.

AI explanations require `GROQ_API_KEY` in `backend/.env` and consent in the dashboard.
The static workflow runs without that key. The provider model can be set with `GROQ_MODEL`.

## Propose a new function

1. Load a repository and click **Add function** beside **Analyze impact**.
2. Pick an existing Python file or enter a new repository-relative path.
3. Paste one top-level function and click **Add to file preview**. Review the combined file.
4. Click **Analyze project impact** and inspect the proposed node, existing dependencies, and any callers that now resolve.

For example, in the built-in demo select `demo_repo/services/pricing.py`:

```python
def bulk_total(price, quantity):
    return calculate_price(price, quantity) * 0.9
```

The proposal calls `calculate_price` but has no existing callers in the demo.
You can request an AI explanation or export the result like any other analysis.
Proposals do not modify the uploaded repository.

## Landing page and dashboard

Open `/` for the public overview, or go straight to `/dashboard`. No account
is required. The first repository request creates a temporary guest session so
different browsers cannot access one another's uploaded code.

The backend uses SQLite for session metadata. By default it creates
`backend/data/auth.sqlite3` when launched from the backend folder. Repositories
and analyses are held in memory. Configure the frontend host to serve
`index.html` for SPA routes such as `/dashboard`.

## Workspace assistant

Open the chat icon in the dashboard to ask about CodeImpact's workflow or the
current analysis. Enable the consent checkbox before sending. The backend
looks up the report in the current workspace and sends the chat and selected
report metadata through the existing Groq configuration. Uploaded source
files are not attached to chat requests. Compatible browsers offer dictation
that you can review before sending.

## Verification

From `backend` with its environment active:

```sh
python -m unittest discover -s tests -v
```

From `frontend`, use `npm run build` for the production bundle.

## Deployment configuration

The Render blueprint uses `backend/` and a single Uvicorn process. For the frontend,
use Vercel's Vite preset with root directory `frontend` and set `VITE_API_BASE_URL`
to the Render URL ending in `/api/v1`. Add the Vercel origin to Render's
`ALLOWED_ORIGINS` JSON list.

Repository sessions expire after one hour by default and are cleared by a server restart.
Use the bundled demo or nonconfidential code for a public hackathon deployment.
Static analysis resolves common direct and imported calls and may miss Python's runtime
dispatch. The app does not execute uploaded source or tests.
