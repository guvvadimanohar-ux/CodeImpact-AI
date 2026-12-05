from dataclasses import dataclass, field
from threading import RLock
from time import monotonic
from uuid import uuid4

from fastapi import HTTPException

from . import config
from .core.index import Repository


@dataclass
class Session:
    repo: Repository
    expires: float
    account: int | str
    analyses: dict[str, dict] = field(default_factory=dict)


class Store:
    def __init__(self):
        self.lock = RLock()
        self.sessions: dict[str, Session] = {}
        self.analysis_owners: dict[str, str] = {}

    def purge(self):
        now = monotonic()
        for repo_id, session in list(self.sessions.items()):
            if session.expires <= now:
                self.remove(repo_id)

    def remove(self, repo_id):
        for analysis_id in self.sessions.pop(repo_id).analyses:
            self.analysis_owners.pop(analysis_id)

    def create(self, repo, account):
        with self.lock:
            self.purge()
            if len(self.sessions) >= config.MAX_REPOSITORIES:
                raise HTTPException(429, "Repository capacity reached. Close an existing repository or retry later.")
            repo_id = str(uuid4())
            self.sessions[repo_id] = Session(repo, monotonic() + config.REPOSITORY_TTL, account)
            return repo.summary(repo_id)

    def session(self, repo_id, account):
        with self.lock:
            self.purge()
            session = self.sessions.get(repo_id)
            if not session or session.account != account:
                raise HTTPException(404, "Repository expired or was removed. Open it again.")
            return session

    def delete(self, repo_id, account):
        with self.lock:
            self.session(repo_id, account)
            self.remove(repo_id)

    def save_analysis(self, repo_id, result, after, account):
        with self.lock:
            session = self.session(repo_id, account)
            analysis_id = str(uuid4())
            if len(session.analyses) >= 30:
                oldest = next(iter(session.analyses))
                del session.analyses[oldest]
                del self.analysis_owners[oldest]
            result["analysis_id"] = analysis_id
            session.analyses[analysis_id] = {"result": result, "after": after}
            self.analysis_owners[analysis_id] = repo_id

    def analysis(self, analysis_id, account):
        with self.lock:
            self.purge()
            repo_id = self.analysis_owners.get(analysis_id)
            if repo_id is None:
                raise HTTPException(404, "Analysis expired or was removed. Run the analysis again.")
            session = self.session(repo_id, account)
            return session.repo, session.analyses[analysis_id]

    def save_explanation(self, analysis_id, explanation, account):
        with self.lock:
            _, entry = self.analysis(analysis_id, account)
            entry["result"] = {**entry["result"], **explanation}


store = Store()
