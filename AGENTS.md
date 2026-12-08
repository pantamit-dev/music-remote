# AGENTS.md — Music Remote (Brave YouTube Remote)

Concise operational guide for AI agents working in this repository.

## Context Pointers
- **UI, colors, typography, dark/light tokens:** Read `docs/design-system.md` before changing visual styles or layout in `public/index.html`.
- **API contracts, Docker stack, and system requirements:** Read `docs/PROJECT_GUIDE.md` when modifying endpoints, env vars, or deployment files.

## Architecture & Invariants
- **Zero-dependency Node.js backend (`server.mjs` + `intent-parser.mjs`):** Uses Node 22+ built-in `http`, `https`, `fetch`, and `WebSocket`. Keep it free of npm dependencies unless explicitly requested.
- **Persistent state (`DATA_DIR`):** `config.json` and `playlists.json` live in `process.env.DATA_DIR || __dirname`. Preserve backward compatibility with local runs while Docker mounts `/app/data`.
- **Brave CDP requirement:** Chromium 136+ ignores `--remote-debugging-port=9222` on the default `User Data` directory; always launch Brave with a dedicated `--user-data-dir`.
- **Trust boundary:** `POST /api/watch` and `GET /api/qr` MUST validate `http:`/`https:` protocols via `new URL(...)` before navigating Brave or generating QR codes.
- **QR SVG scaling (`tts-local/tts_service.py`):** Keep `omitsize=True` in `segno.save(..., kind="svg", omitsize=True)` so `<svg>` emits a `viewBox` and never clips inside `#qrSvgWrap`.
- **Synced voice button (`public/index.html`):** `#navVoiceBtn` MUST remain a `<button type="button">` (never a `<label>` wrapping `<input type="radio">`, which double-fires `click` during async `duckAudio()`). Route both `#micBtn` and `#navVoiceBtn` through `toggleVoice()`, `syncVoiceUI()`, and the `startingMic` lock.
- **Fixed header & dock:** `<header>` is `fixed top-3` (not `sticky`, which breaks under `overflow-x-hidden`) and `#mobileNav` is `fixed bottom-4`; keep `pt-20 pb-28` on the main container.
- **Light mode overrides:** Tailwind classes use `dark-*` tokens by default; any new dark surface/button class must have a matching `html:not(.dark)` contrast override using the light palette in `docs/design-system.md`.
- **Python TTS runtime:** Host Windows may run Python 3.15 (no PyTorch wheels), where `tts_service.py` falls back `edge-tts` → `pyttsx3`. `tts-local/Dockerfile` pins `python:3.11-slim` so `facebook/mms-tts-tha` runs offline inside Docker.

## Verification
After edits, verify all modified surfaces before reporting done:
1. **Syntax & API check:** Restart `server.mjs` (or `tts_service.py` if Python changed) and test `GET /`, `GET /api/status`, `GET /api/qr`, `POST /api/settings`, `POST /api/playlists/*`, and `POST /api/voice`.
2. **UI check:** Open `http://localhost:3456` in a browser, verify `0` console errors, `0` horizontal overflow, Dark + Light Mode contrast, and any modified modal/popover (`#playlistModal`, `#settingsModal`, `#qrPopover`).
