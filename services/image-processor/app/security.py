import hmac
import os
from typing import Optional

from fastapi import Header, HTTPException, Request
from fastapi.responses import JSONResponse

LOOPBACK_HOSTS = {"127.0.0.1", "::1", "localhost", "testclient"}


def verify_loopback_client(request: Request) -> None:
    client_host = request.client.host if request.client else ""
    if client_host not in LOOPBACK_HOSTS:
        raise HTTPException(
            status_code=403,
            detail="Image processor accepts loopback connections only.",
        )


def verify_internal_token(
    x_internal_token: Optional[str] = Header(default=None),
) -> None:
    expected = os.getenv("IMAGE_PROCESSOR_INTERNAL_TOKEN", "").strip()
    if not expected:
        return
    if not x_internal_token or not hmac.compare_digest(x_internal_token, expected):
        raise HTTPException(status_code=401, detail="Invalid internal token.")


def create_safe_error_response(status_code: int, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"success": False, "error": {"message": message}},
    )
