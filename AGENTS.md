# AGENTS.md — Music Remote (Brave YouTube Remote)

Concise operational guide for AI agents working in this repository.

## Context Pointers
- **UI, colors, typography, dark/light tokens:** Read `docs/design-system.md` before changing visual styles or layout in `public/index.html`.
- **API contracts, Docker stack, and system requirements:** Read `docs/PROJECT_GUIDE.md` when modifying endpoints, env vars, or deployment files.

## Deployment & Setup Protocol
When asked to install, deploy, or set up this project on a machine, **always ask the user first** which deployment mode they prefer before starting containers:

### Prerequisites & Common Install Commands (Windows)
- **System tools (via `winget`):**
  - Brave: `winget install Brave.Brave`
  - Docker Desktop: `winget install Docker.DockerDesktop`
  - Ollama (Hybrid/Local): `winget install Ollama.Ollama` → then `ollama pull qwen2.5:3b`
  - Local-only runtimes (if running without Docker): `winget install OpenJS.NodeJS.LTS Python.Python.3.11 Cloudflare.cloudflared`
- **Python libraries (Local TTS & QR, if running without Docker):** `python -m pip install -r tts-local/requirements.txt` (`edge-tts`, `segno`, `pyttsx3`; `torch`/`transformers`/`scipy` require Python 3.11 or Docker)
- **Node.js libraries:** None required (`server.mjs` and `intent-parser.mjs` use Node 22+ built-ins only).

1. **Hybrid Mode (Recommended for machines with a GPU):**
   - Host runs **Brave** (`--remote-debugging-port=9222 --user-data-dir="...User Data Remote"`) and **Ollama** (`ollama serve` + `ollama pull qwen2.5:3b` on port `11434`).
   - Docker Compose runs `app`, `tts`, and `tunnel` (`docker compose up -d --build`), with `app` connecting to `OLLAMA_URL=http://host.docker.internal:11434`.
   - On Windows, users can launch everything in one click via `scripts/start-music-remote.bat`.
2. **All-in-Docker Mode (Easiest on a clean machine without host Ollama):**
   - Host runs **Brave** (`--remote-debugging-port=9222 --user-data-dir="...User Data Remote"`) and **Docker Desktop** only.
   - Start full stack with `docker compose --profile docker-ollama up -d --build` (set `OLLAMA_URL=http://ollama:11434` in `.env`).
   - Wait for `music-remote-ollama-init` to finish pulling `qwen2.5:3b` (`Exited (0)`).

Completion criterion for either mode: `GET http://127.0.0.1:3456/api/status` returns `braveConnected: true`, `GET http://127.0.0.1:3456/api/qr` returns a `https://*.trycloudflare.com` URL with a `viewBox` SVG, and `POST /api/voice` succeeds against Ollama.

## Architecture & Invariants
- **Zero-dependency Node.js backend (`server.mjs` + `intent-parser.mjs`):** Uses Node 22+ built-in `http`, `https`, `fetch`, and `WebSocket`. Keep it free of npm dependencies unless explicitly requested.
- **Persistent state (`DATA_DIR`):** `config.json` and `playlists.json` live in `process.env.DATA_DIR || __dirname`. Preserve backward compatibility with local runs while Docker mounts `/app/data`.
- **Brave CDP requirement:** Chromium 136+ ignores `--remote-debugging-port=9222` on the default `User Data` directory; always launch Brave with a dedicated `--user-data-dir` plus anti-occlusion/autoplay flags (`--autoplay-policy=no-user-gesture-required --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-background-timer-throttling --disable-features=CalculateNativeWinOcclusion`) so background playback never stalls at `0:00`.
- **Windows Host Helper (`scripts/brave-window-helper.ps1`, port `9223`):** Provides true Win32 `SW_HIDE`/`SW_RESTORE` background toggling for the Brave CDP window and 30ms `GetAsyncKeyState` Global Push-to-Talk hotkey polling, posting `down`/`up` signals to `POST /api/ptt/signal` (broadcast via SSE `GET /api/ptt/events`).
- **Auto-Duck + Voice Volume Sync:** Frontend passes `baseVolume` (pre-duck volume) to `POST /api/voice` and awaits `inFlightVoiceCmd` in `onend` before `restoreAudio()`; `controlPlayer` updates both `#movie_player.setVolume()` and `video.volume`.
- **YouTube Content Warning Auto-Dismiss:** `DISMISS_CONTENT_WARNING_JS` targets `yt-player-interstitial-renderer, yt-interstitial-view-model` (`a, button`) to auto-confirm viewer-discretion screens before playback.
- **TTS Prosody & Cache (`tts-local/tts_service.py`):** Defaults to `edge-tts` with `TTS_RATE=+10%`, `TTS_PITCH=+3Hz`, and an in-memory LRU cache (`TTS_CACHE_MAX=128`) before falling back to `facebook/mms-tts-tha` → `pyttsx3`.
- **Trust boundary:** `POST /api/watch` and `GET /api/qr` MUST validate `http:`/`https:` protocols via `new URL(...)` before navigating Brave or generating QR codes.
- **Hybrid Docker Compose (`docker-compose.yml`):** Default `docker compose up -d` runs `app`, `tts`, and `tunnel` while connecting to Host GPU Ollama (`OLLAMA_URL=http://host.docker.internal:11434`). Use `--profile docker-ollama` only when running All-in-Docker on a host without Ollama. `scripts/start-music-remote.bat` automates Hybrid startup on Windows (including `scripts/brave-window-helper.ps1` on port `9223` for true background/foreground Brave toggling).
- **Auto-updating Cloudflare URL:** `tunnel` exposes `--metrics 0.0.0.0:20241`, and `app` reads `TUNNEL_METRICS_URL=http://tunnel:20241/quicktunnel` in `getLatestTunnelUrl()` so `GET /api/qr` always reflects the latest `trycloudflare.com` hostname after tunnel restarts.
- **QR SVG scaling (`tts-local/tts_service.py`):** Keep `omitsize=True` in `segno.save(..., kind="svg", omitsize=True)` so `<svg>` emits a `viewBox` and never clips inside `#qrSvgWrap`.
- **Synced voice button (`public/index.html`):** `#navVoiceBtn` MUST remain a `<button type="button">` (never a `<label>` wrapping `<input type="radio">`, which double-fires `click` during async `duckAudio()`). Route both `#micBtn` and `#navVoiceBtn` through `toggleVoice()`, `syncVoiceUI()`, and the `startingMic` lock.
- **Fixed header & dock:** `<header>` is `fixed top-3` (not `sticky`, which breaks under `overflow-x-hidden`) and `#mobileNav` is `fixed bottom-4`; keep `pt-20 pb-28` on the main container.
- **Light mode overrides:** Tailwind classes use `dark-*` tokens by default; any new dark surface/button class must have a matching `html:not(.dark)` contrast override using the light palette in `docs/design-system.md`.
- **Python TTS runtime:** Host Windows may run Python 3.15 (no PyTorch wheels), where `tts_service.py` falls back `edge-tts` → `pyttsx3`. `tts-local/Dockerfile` pins `python:3.11-slim` so `facebook/mms-tts-tha` runs offline inside Docker.

## Verification
After edits, verify all modified surfaces before reporting done:
1. **Syntax, Unit & API check:** Run `node --test tests/voice-and-volume.test.mjs`, restart `server.mjs` (or `tts_service.py` if Python changed), and test `GET /`, `GET /api/status`, `GET /api/qr`, `GET /api/ptt/events`, `POST /api/settings`, `POST /api/playlists/*`, and `POST /api/voice`.
2. **UI check:** Open `http://localhost:3456` in a browser, verify `0` console errors, `0` horizontal overflow, Dark + Light Mode contrast, and any modified modal/popover (`#playlistModal`, `#settingsModal`, `#qrPopover`).
