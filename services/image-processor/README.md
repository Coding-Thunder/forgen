# FORGE Image Processor (Internal Loopback Service)

Private FastAPI service handling OpenCV, Pillow, and NumPy image processing for FORGE.

## Security Rules
- Always bind to loopback (`127.0.0.1`). **Never expose publicly.**
- API docs (`/docs`, `/openapi.json`) are disabled.
- Set `IMAGE_PROCESSOR_INTERNAL_TOKEN` to require header authentication between `apps/api` and this service.

## Local Setup (Python 3.12+)
```bash
cd services/image-processor
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8001
```

## Tests
```bash
source .venv/bin/activate
pytest
```
