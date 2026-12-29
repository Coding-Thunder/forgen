# FORGE — AI-Disabled Operation Guide

**Audit Date:** 2026-12-29
**Configuration:** `AI_ENABLED=false`, `AI_DEFAULT_PROVIDER=mock`
**External AI Calls Made:** **0** (Gemini API key untouched; no paid APIs invoked)

## 1. How FORGE Operates Without AI

- **Hard Feature Gate (`src/modules/ai/service.ts`)**: When `AI_ENABLED=false`, every call through `AiGateway` synchronously throws `503 AI_FEATURE_DISABLED` **before** contacting any provider or reserving tenant credits.
- **Deterministic Non-AI Surface Visualizer (`src/server/providers/surface-composite.ts`)**:
  - Supports **Tiles, Marble, Granite, Flooring, Paint, Wallpaper, and Wall Panels** (`PIPELINE_TYPES.SURFACE_COMPOSITE`).
  - Runs in-process with Node.js `sharp` + exact inverse 3×3 projective homography warp, tiled texture mapping, feathered Gaussian mask (`.toColorspace('b-w')`), luminance lighting preservation, and tiny-image (`< 16px`) guard.
  - Awaited deterministically inside the request before returning `COMPLETED` (no fire-and-forget promises).
- **Non-Surface Generative Categories (`Furniture`, `Curtains`, `Kitchen Interiors`, `Bathroom Interiors`, `Complete Interior Redesign`)**:
  - Cleanly disabled on `/v/[tenantSlug]` with an honest explanation when AI is off.
  - Backend enforces `503 AI_FEATURE_DISABLED` if invoked directly via API (verified in integration suite 5).
- **Zero Customer-Facing Mock Badges**:
  - Verified `0` occurrences of `"Mock AI Mode"` on `/`, `/studio`, `/v/[tenantSlug]`, and `/share/[token]`.
  - Provider diagnostics (`provider: "mock"`, `enabled: false`, `mode: "in_process_sharp"`) appear **exclusively** inside super-admin `/admin/health`.

## 2. Deterministic `MockAIProvider` (Development & Testing Only)

- Implements the full `AIProvider` contract (`analyzeImage`, `generateImage`, `editImage`) with zero network calls and `usage.mocked: true`.
- Supports **deterministic success** and **simulated failure** (`new MockAIProvider({ simulateFailure: true })`, throwing `503 SERVICE_UNAVAILABLE`).
- Verified in `tests/unit/core.test.ts` (`8/8` passing).
- Credit ledger ACID grant, reserve, settle, and refund transactions live in `src/modules/credits/service.ts` (idempotent grant verified live on `forge_test`; reserve/settle/refund unit-integration expansion noted as optional follow-up).

## 3. Honest Surface-Preview Limitations

- Fixed-plane homography maps product textures onto default floor or wall trapezoids.
- Does **not** perform automatic semantic room segmentation, furniture/object occlusion, depth estimation, or photorealistic relighting.
- Always presented to users as an **approximate perspective surface preview** (never claimed as full AI-powered room redesign).

## 4. Verification Status

| Check | Status | Evidence |
| --- | --- | --- |
| `AI_ENABLED=false` hard gate returns `503 AI_FEATURE_DISABLED` | **PASS** | Unit test + integration suite 5 |
| `GeminiAIProvider` disabled when `AI_ENABLED=false` | **PASS** | Unit test |
| Zero customer-facing `"Mock AI Mode"` badges | **PASS** | Playwright E2E assertions on `/`, `/studio`, `/v/[tenantSlug]` |
| `MockAIProvider` deterministic success & failure simulation | **PASS** | Unit test (`tests/unit/core.test.ts`) |
| Real Sharp floor & wall homography pixel tests + `1x1` regression | **PASS** | Unit test + integration suite 5 + Playwright E2E (`naturalWidth > 0`) |
| Zero Gemini API calls made during audit | **PASS** | `GEMINI_API_KEY=REQUIRES_PROVIDER_CREDENTIAL`, `AI_ENABLED=false` |
