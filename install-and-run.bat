@echo off
chcp 65001 >nul
title Music Remote — Portable All-in-One Installer & Launcher
cd /d "%~dp0"

echo ============================================================
echo   Music Remote — Portable All-in-One Installer ^& Launcher
echo ============================================================
echo.
echo   Select deployment mode:
echo     [1] Hybrid Mode       (Host GPU Ollama + Docker) [Recommended]
echo     [2] All-in-Docker     (Docker Desktop + Brave only)
echo     [3] Direct Local Mode (No Docker - Node + Python + Ollama GPU)
echo.
set "MODE=1"
set /p "MODE=Choose mode [1/2/3] (default 1): "

echo.
echo [Step 1] Checking Brave Browser...
if not exist "%LOCALAPPDATA%\BraveSoftware\Brave-Browser\Application\brave.exe" (
  if not exist "%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe" (
    echo Installing Brave Browser via winget...
    winget install --id Brave.Brave -e --accept-package-agreements --accept-source-agreements
  )
)

set "BRAVE_EXE=%LOCALAPPDATA%\BraveSoftware\Brave-Browser\Application\brave.exe"
if not exist "%BRAVE_EXE%" set "BRAVE_EXE=%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe"

echo Starting Brave with Remote Debugging (port 9222)...
powershell -NoProfile -Command "if (-not (Get-NetTCPConnection -LocalPort 9222 -State Listen -ErrorAction SilentlyContinue)) { Start-Process '%BRAVE_EXE%' -ArgumentList '--remote-debugging-port=9222', \"--user-data-dir=`\"$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\User Data Remote`\"\" }"

if "%MODE%"=="3" goto mode_local
if "%MODE%"=="2" goto mode_all_docker

:mode_hybrid
echo.
echo [Step 2] Checking Host Ollama (GPU)...
where ollama >nul 2>&1
if errorlevel 1 (
  echo Installing Ollama via winget...
  winget install --id Ollama.Ollama -e --accept-package-agreements --accept-source-agreements
)
powershell -NoProfile -Command "if (-not (Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue)) { $env:OLLAMA_HOST='0.0.0.0:11434'; Start-Process \"$env:LOCALAPPDATA\Programs\Ollama\ollama.exe\" -ArgumentList 'serve' -WindowStyle Hidden; Start-Sleep -Seconds 3 }"
ollama pull qwen2.5:3b

echo.
echo [Step 3] Checking Docker Desktop...
where docker >nul 2>&1
if errorlevel 1 (
  echo Installing Docker Desktop via winget...
  winget install --id Docker.DockerDesktop -e --accept-package-agreements --accept-source-agreements
  echo Please reboot Windows if prompted by Docker Desktop / WSL2, then run this script again.
  pause
  exit /b 0
)
call :ensure_docker
echo [Step 4] Starting Docker Compose (Hybrid Mode)...
docker compose up -d --build
goto show_urls

:mode_all_docker
echo.
echo [Step 2] Checking Docker Desktop...
where docker >nul 2>&1
if errorlevel 1 (
  echo Installing Docker Desktop via winget...
  winget install --id Docker.DockerDesktop -e --accept-package-agreements --accept-source-agreements
  echo Please reboot Windows if prompted by Docker Desktop / WSL2, then run this script again.
  pause
  exit /b 0
)
call :ensure_docker
if not exist ".env" (
  copy ".env.example" ".env" >nul
  powershell -NoProfile -Command "(Get-Content .env) -replace 'OLLAMA_URL=.*', 'OLLAMA_URL=http://ollama:11434' | Set-Content .env"
)
echo [Step 3] Starting Docker Compose (All-in-Docker Mode)...
docker compose --profile docker-ollama up -d --build
goto show_urls

:mode_local
echo.
echo [Step 2] Checking Node.js, Python, Ollama, and Cloudflared...
where node >nul 2>&1 || winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements
where python >nul 2>&1 || winget install --id Python.Python.3.11 -e --accept-package-agreements --accept-source-agreements
where ollama >nul 2>&1 || winget install --id Ollama.Ollama -e --accept-package-agreements --accept-source-agreements
where cloudflared >nul 2>&1 || winget install --id Cloudflare.cloudflared -e --accept-package-agreements --accept-source-agreements

echo Installing Python TTS ^& QR packages...
python -m pip install --quiet edge-tts segno pyttsx3

echo Starting Ollama, Local TTS, Cloudflared, and Music Remote server...
powershell -NoProfile -Command "if (-not (Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue)) { Start-Process ollama -ArgumentList 'serve' -WindowStyle Hidden; Start-Sleep -Seconds 3 }"
ollama pull qwen2.5:3b
start "Music Remote TTS" /min python "%~dp0tts-local\tts_service.py"
start "Music Remote Tunnel" /min cloudflared tunnel --no-autoupdate --metrics 127.0.0.1:20241 --url http://127.0.0.1:3456
set "TUNNEL_METRICS_URL=http://127.0.0.1:20241/quicktunnel"
start "Music Remote App" /min node "%~dp0server.mjs"
goto show_urls

:ensure_docker
docker info >nul 2>&1
if errorlevel 1 (
  echo Starting Docker Desktop...
  start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
  :wait_docker_loop
  timeout /t 3 /nobreak >nul
  docker info >nul 2>&1
  if errorlevel 1 goto wait_docker_loop
)
exit /b 0

:show_urls
echo.
echo Waiting for services and Cloudflare HTTPS URL...
timeout /t 6 /nobreak >nul
powershell -NoProfile -Command "try { $qr = Invoke-RestMethod -Uri 'http://127.0.0.1:3456/api/qr' -TimeoutSec 6; Write-Host ''; Write-Host '  PC:     http://localhost:3456' -ForegroundColor Cyan; Write-Host ('  Mobile: ' + $qr.url) -ForegroundColor Green; Write-Host '' } catch { Write-Host '  PC: http://localhost:3456 (open Settings -> QR for Mobile URL)' -ForegroundColor Yellow }"
start "" "http://localhost:3456"
echo Done! Press any key to close this launcher.
pause >nul
