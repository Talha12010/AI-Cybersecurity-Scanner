from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import JSONResponse

from app.api.routes import router
from app.core.config import settings

logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("sentinel.scanner")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not settings.scanner_api_key:
        logger.warning("SENTINEL_SCANNER_API_KEY is not set; the scanner API is unauthenticated (development only)")
    logger.info("Sentinel AI scanner started on %s:%s", settings.host, settings.port)
    yield
    logger.info("Sentinel AI scanner shutting down")


app = FastAPI(
    title="Sentinel AI Scanner",
    version="1.0.0",
    description="Authorized, non-destructive website security scanning engine.",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url=None,
)
app.include_router(router)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request, exc: Exception):
    logger.exception("Unhandled scanner error")
    return JSONResponse(status_code=500, content={"error": {"code": "internal_error", "message": "Internal scanner error"}})


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host=settings.host, port=settings.port, reload=False)
