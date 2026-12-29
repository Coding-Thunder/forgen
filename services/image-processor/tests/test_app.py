import base64
import io

from fastapi.testclient import TestClient
from PIL import Image

from app.main import app


def _make_png_b64(width: int, height: int, color: tuple[int, int, int]) -> str:
    img = Image.new("RGB", (width, height), color=color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def test_health_endpoint_returns_ok_for_loopback():
    client = TestClient(app)
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["loopbackOnly"] is True


def test_internal_capabilities_enforces_token_when_configured(monkeypatch):
    monkeypatch.setenv("IMAGE_PROCESSOR_INTERNAL_TOKEN", "test-loopback-secret")
    client = TestClient(app)

    assert client.get("/internal/capabilities").status_code == 401
    assert (
        client.get(
            "/internal/capabilities",
            headers={"x-internal-token": "wrong-token"},
        ).status_code
        == 401
    )

    allowed = client.get(
        "/internal/capabilities",
        headers={"x-internal-token": "test-loopback-secret"},
    )
    assert allowed.status_code == 200
    body = allowed.json()
    assert body["pipelinesReady"] is True
    assert "opencv" in body


def test_composite_surface_produces_valid_png_with_auth_and_rejects_bad_input(monkeypatch):
    monkeypatch.setenv("IMAGE_PROCESSOR_INTERNAL_TOKEN", "loopback-key")
    client = TestClient(app)

    room_b64 = _make_png_b64(320, 240, (210, 210, 200))
    product_b64 = _make_png_b64(64, 64, (140, 70, 40))

    unauthorized = client.post(
        "/internal/composite-surface",
        json={"roomImageBase64": room_b64, "productImageBase64": product_b64},
    )
    assert unauthorized.status_code == 401

    bad = client.post(
        "/internal/composite-surface",
        headers={"x-internal-token": "loopback-key"},
        json={"roomImageBase64": "not-base64!!!", "productImageBase64": product_b64},
    )
    assert bad.status_code == 400

    res = client.post(
        "/internal/composite-surface",
        headers={"x-internal-token": "loopback-key"},
        json={
            "roomImageBase64": room_b64,
            "productImageBase64": product_b64,
            "targetSurface": "floor",
            "repeatScale": 4,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["mimeType"] == "image/png"
    assert data["metadata"]["pipeline"] == "surface_composite_opencv_v1"

    decoded = base64.b64decode(data["imageBase64"])
    with Image.open(io.BytesIO(decoded)) as out_img:
        assert out_img.size == (320, 240)
        # Floor pixel should visibly shift toward the product's warm brown hue.
        r, g, b = out_img.getpixel((160, 200))
        assert r > b
