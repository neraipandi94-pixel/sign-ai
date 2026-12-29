from contextlib import asynccontextmanager
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database.database import initialize_database
from app.routes import auth, health, history, predict, samples, speech, statistics, train


@asynccontextmanager
async def lifespan(_: FastAPI):
    initialize_database()
    yield


app = FastAPI(
    title="SignBridge AI API",
    description="ASL alphabet hand-landmark recognition and translation history.",
    version="1.0.0",
    lifespan=lifespan,
)

cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "SIGNBRIDGE_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(health.router, prefix="/api")
app.include_router(predict.router, prefix="/api")
app.include_router(samples.router, prefix="/api")
app.include_router(history.router, prefix="/api")
app.include_router(statistics.router, prefix="/api")
app.include_router(speech.router, prefix="/api")
app.include_router(train.router, prefix="/api")
