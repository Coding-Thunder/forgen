import base64
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Request
from pydantic import BaseModel, Field

from app.pipelines.surface_composite import composite_surface
from app.security import (
    create_safe_error_response,
    verify_internal_token,
    verify_loopback_client,
)

app = FastAPI(
    title="FORGE Internal Image Processor",
    version="0.2.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


class CompositeSurfaceRequest(BaseModel):
    roomImageBase64: str = Field(min_length=8, max_length=20_000_000)
    productImageBase64: str = Field(min_length=8, max_length=20_000_000)
    targetSurface: Literal["floor", "wall"] = "floor"
    repeatScale: int = Field(default=4, ge=1, le=12)
    blendStrength: float = Field(default=0.88, ge=0.1, le=1.0)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, _exc: Exception):
    return create_safe_error_response(500, "Internal image processor error")


@app.get("/health")
async def health(request: Request):
    verify_loopback_client(request)
    return {
        "status": "ok",
        "service": "forge-image-processor",
        "version": "0.2.0",
        "loopbackOnly": True,
    }


@app.get(
    "/internal/capabilities",
    dependencies=[Depends(verify_loopback_client), Depends(verify_internal_token)],
)
async def capabilities():
    import cv2  # noqa: PLC0415
    import numpy as np  # noqa: PLC0415
    from PIL import Image  # noqa: PLC0415

    return {
        "opencv": cv2.__version__,
        "numpy": np.__version__,
        "pillow": getattr(Image, "__version__", "unknown"),
        "pipelinesReady": True,
        "pipelines": ["surface_composite_opencv_v1"],
    }


@app.post(
    "/internal/composite-surface",
    dependencies=[Depends(verify_loopback_client), Depends(verify_internal_token)],
)
async def composite_surface_endpoint(payload: CompositeSurfaceRequest):
    try:
        room_bytes = base64.b64decode(payload.roomImageBase64, validate=True)
        product_bytes = base64.b64decode(payload.productImageBase64, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid base64 image payload.") from exc

    try:
        output_bytes, metadata = composite_surface(
            room_bytes=room_bytes,
            product_bytes=product_bytes,
            target_surface=payload.targetSurface,
            repeat_scale=payload.repeatScale,
            blend_strength=payload.blendStrength,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=422, detail="Unable to process provided images.") from exc

    return {
        "imageBase64": base64.b64encode(output_bytes).decode("ascii"),
        "mimeType": "image/png",
        "metadata": metadata,
    }
