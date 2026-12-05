import hashlib
import hmac
import re
import secrets
import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path
from time import time
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from . import config

router = APIRouter()
bearer = HTTPBearer(auto_error=False)
EMAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


@contextmanager
def database():
    path = Path(config.AUTH_DB_PATH)
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS accounts (
                id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE,
                salt BLOB NOT NULL, password_hash BLOB NOT NULL
            );
            CREATE TABLE IF NOT EXISTS auth_sessions (
                token_hash BLOB PRIMARY KEY, account_id INTEGER NOT NULL, expires_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS guest_sessions (
                token_hash BLOB PRIMARY KEY, expires_at INTEGER NOT NULL
            );
        """)
        yield db


def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**15, r=8, p=3, maxmem=64 * 1024 * 1024)


def token_hash(token):
    return hashlib.sha256(token.encode()).digest()


def issue_session(account_id):
    token = secrets.token_urlsafe(32)
    now = int(time())
    with database() as db:
        db.execute("DELETE FROM auth_sessions WHERE expires_at <= ?", (now,))
        db.execute(
            "INSERT INTO auth_sessions VALUES (?, ?, ?)",
            (token_hash(token), account_id, now + config.AUTH_SESSION_SECONDS),
        )
    return token


def auth_result(response, account_id, email):
    response.headers["Cache-Control"] = "no-store"
    return {"token": issue_session(account_id), "user": {"email": email}}


@router.post("/register", status_code=201)
def register(credentials: Credentials, response: Response):
    email = credentials.email.strip().casefold()
    if not EMAIL.fullmatch(email) or len(credentials.password) < 8:
        raise HTTPException(422, "Enter a valid email and a password of at least 8 characters.")
    salt = secrets.token_bytes(16)
    digest = password_hash(credentials.password, salt)
    try:
        with database() as db:
            cursor = db.execute(
                "INSERT INTO accounts (email, salt, password_hash) VALUES (?, ?, ?)", (email, salt, digest)
            )
            account_id = cursor.lastrowid
    except sqlite3.IntegrityError as error:
        raise HTTPException(409, "An account already exists for this email. Sign in instead.") from error
    return auth_result(response, account_id, email)


@router.post("/login")
def login(credentials: Credentials, response: Response):
    email = credentials.email.strip().casefold()
    with database() as db:
        row = db.execute("SELECT id, salt, password_hash FROM accounts WHERE email = ?", (email,)).fetchone()
    digest = password_hash(credentials.password, row[1] if row else bytes(16))
    if row is None or not hmac.compare_digest(row[2], digest):
        raise HTTPException(401, "Email or password is incorrect.")
    return auth_result(response, row[0], email)


@router.post("/guest", status_code=201)
def guest(response: Response):
    token = secrets.token_urlsafe(32)
    now = int(time())
    with database() as db:
        db.execute("DELETE FROM guest_sessions WHERE expires_at <= ?", (now,))
        db.execute("INSERT INTO guest_sessions VALUES (?, ?)", (token_hash(token), now + config.AUTH_SESSION_SECONDS))
    response.headers["Cache-Control"] = "no-store"
    return {"token": token}


def current_session(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]):
    if credentials is None or len(credentials.credentials) > 128:
        raise HTTPException(401, "Open the dashboard to start a workspace session.")
    digest = token_hash(credentials.credentials)
    now = int(time())
    with database() as db:
        row = db.execute("""
            SELECT accounts.id, accounts.email FROM auth_sessions
            JOIN accounts ON accounts.id = auth_sessions.account_id
            WHERE token_hash = ? AND expires_at > ?
        """, (digest, now)).fetchone()
        if row:
            return row[0], row[1], digest
        if db.execute("SELECT 1 FROM guest_sessions WHERE token_hash = ? AND expires_at > ?", (digest, now)).fetchone():
            return digest.hex(), None, digest
    raise HTTPException(401, "Your workspace session expired. Reopen the repository.")


def current_account(session: Annotated[tuple, Depends(current_session)]):
    return session[0]


Account = Annotated[int | str, Depends(current_account)]


@router.get("/me")
def me(session: Annotated[tuple, Depends(current_session)], response: Response):
    response.headers["Cache-Control"] = "no-store"
    return {"email": session[1]}


@router.post("/logout", status_code=204)
def logout(session: Annotated[tuple, Depends(current_session)]):
    with database() as db:
        db.execute("DELETE FROM auth_sessions WHERE token_hash = ?", (session[2],))
        db.execute("DELETE FROM guest_sessions WHERE token_hash = ?", (session[2],))
    return Response(status_code=204)
