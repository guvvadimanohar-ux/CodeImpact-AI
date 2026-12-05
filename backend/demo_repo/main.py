from fastapi import FastAPI

from .routes.checkout import router

app = FastAPI(title="CodeImpact Demo Shop")
app.include_router(router)
