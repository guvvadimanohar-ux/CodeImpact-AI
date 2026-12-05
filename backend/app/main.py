from dataclasses import asdict
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from . import config, llm, report
from .auth import Account, router as auth_router
from .core.archive import read_archive
from .core.impact import analyze, analyze_addition, preview_addition
from .core.index import index_repository
from .schemas import AdditionRequest, AnalysisRequest, AssistantRequest, ExplainRequest
from .store import store

app = FastAPI(title="CodeImpact AI", version="1.0.0")
app.add_middleware(
    CORSMiddleware, allow_origins=config.ORIGINS, allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "Authorization"], expose_headers=["Content-Disposition"],
)
PREFIX = "/api/v1"
app.include_router(auth_router, prefix=PREFIX + "/auth")
REPO = PREFIX + "/repositories"
ANALYSIS = PREFIX + "/analysis"
DEMO = Path(__file__).resolve().parents[1] / "demo_repo"


@app.get("/health")
def health():
    return {"status": "healthy", "service": "CodeImpact AI"}


@app.post(REPO + "/upload")
def upload(account: Account, file: UploadFile = File(...)):
    name, sources = read_archive(file.filename or "", file.file)
    return store.create(index_repository(name, sources), account)


@app.post(REPO + "/demo")
def demo(account: Account):
    sources = {path.relative_to(DEMO.parent).as_posix(): path.read_bytes() for path in DEMO.rglob("*.py")}
    return store.create(index_repository("ecommerce-demo", sources), account)


@app.get(REPO + "/{repo_id}")
def summary(repo_id: str, account: Account):
    return store.session(repo_id, account).repo.summary(repo_id)


@app.get(REPO + "/{repo_id}/graph")
def graph(repo_id: str, account: Account):
    repo = store.session(repo_id, account).repo
    return {
        "nodes": [asdict(symbol) for symbol in repo.symbols.values()],
        "edges": [
            {"source": start, "target": end, **metadata}
            for start, end, metadata in repo.graph.edges(data=True)
        ],
    }


@app.get(REPO + "/{repo_id}/functions")
def functions(repo_id: str, account: Account):
    repo = store.session(repo_id, account).repo
    symbols = sorted(repo.symbols.values(), key=lambda item: (item.name, item.file, item.line))
    return {"functions": [asdict(symbol) for symbol in symbols], "files": sorted(repo.files)}


@app.get(REPO + "/{repo_id}/source")
def source(repo_id: str, function_id: str, account: Account):
    repo = store.session(repo_id, account).repo
    symbol = repo.symbols.get(function_id)
    if symbol is None:
        raise HTTPException(404, "Function not found in this repository.")
    return {
        "function_id": symbol.id, "file": symbol.file, "line": symbol.line,
        "source": symbol.source_from(repo.files[symbol.file]),
    }


@app.delete(REPO + "/{repo_id}", status_code=204)
def delete(repo_id: str, account: Account):
    store.delete(repo_id, account)
    return Response(status_code=204)


@app.post(ANALYSIS + "/run")
def run(request: AnalysisRequest, account: Account):
    if request.include_ai:
        raise HTTPException(400, "Request AI explanations separately with explicit consent.")
    repo = store.session(request.repository_id, account).repo
    result = analyze(repo, request.repository_id, request.function_id, request.after_code, request.before_code)
    store.save_analysis(request.repository_id, result, request.after_code, account)
    return result


@app.post(ANALYSIS + "/add/preview")
def preview(request: AdditionRequest, account: Account):
    repo = store.session(request.repository_id, account).repo
    return preview_addition(repo, request.file, request.after_code)


@app.post(ANALYSIS + "/add")
def add(request: AdditionRequest, account: Account):
    repo = store.session(request.repository_id, account).repo
    result = analyze_addition(repo, request.repository_id, request.file, request.after_code)
    store.save_analysis(request.repository_id, result, request.after_code, account)
    return result


@app.get(ANALYSIS + "/{analysis_id}")
def retrieve(analysis_id: str, account: Account):
    _, entry = store.analysis(analysis_id, account)
    return entry["result"]


@app.post(ANALYSIS + "/{analysis_id}/explain")
def explain(analysis_id: str, request: ExplainRequest, account: Account):
    if not request.allow_external_ai:
        raise HTTPException(400, "Allow external AI before requesting an explanation.")
    repo, entry = store.analysis(analysis_id, account)
    result = entry["result"]
    if result["ai_status"] == "complete":
        return {key: result[key] for key in ("analysis_id", "ai_status", "summary", "explanations", "checklist")}
    explanation = llm.explain(repo, entry)
    store.save_explanation(analysis_id, explanation, account)
    return explanation


@app.get(PREFIX + "/reports/{analysis_id}/markdown")
def download(analysis_id: str, account: Account):
    repo, entry = store.analysis(analysis_id, account)
    return Response(
        report.markdown(repo, entry["result"]),
        media_type="text/markdown",
        headers={"Content-Disposition": 'attachment; filename="codeimpact-report.md"', "Cache-Control": "no-store"},
    )


@app.post(PREFIX + "/assistant/chat")
def assistant(request: AssistantRequest, account: Account):
    if not request.allow_external_ai:
        raise HTTPException(400, "Allow AI processing before sending a question.")
    question = request.question.strip()
    if not question:
        raise HTTPException(422, "Enter a question.")
    result = None
    if request.analysis_id:
        _, entry = store.analysis(request.analysis_id, account)
        result = entry["result"]
    reply = llm.answer_question(question, [item.model_dump() for item in request.history], result)
    if not reply:
        raise HTTPException(503, "The assistant is unavailable. Check the Groq key or try again later.")
    return {"reply": reply}
