@echo off
chcp 65001 >nul
title Music Remote — Hybrid Launcher (GPU Ollama + Docker)
cd /d "%~dp0"

echo ==================================================
echo   Music Remote (Hybrid: Host GPU Ollama + Docker)
echo ==================================================

echo [1/4] Checking Brave Remote Debugging (port 9222)...
powershell -NoProfile -Command "if (-not (Get-NetTCPConnection -LocalPort 9222 -State Listen -ErrorAction SilentlyContinue)) { Start-Process \"$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe\" -ArgumentList '--remote-debugging-port=9222', \"--user-data-dir=`\"$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\User Data Remote`\"\" }"

echo [2/4] Checking Host Ollama GPU (port 11434)...
powershell -NoProfile -Command "if (-not (Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue)) { $env:OLLAMA_HOST='0.0.0.0:11434'; Start-Process \"$env:LOCALAPPDATA\Programs\Ollama\ollama.exe\" -ArgumentList 'serve' -WindowStyle Hidden }"

echo [3/4] Waiting for Docker Desktop...
docker info >nul 2>&1
if errorlevel 1 (
  echo Starting Docker Desktop...
  start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
  :wait_docker
  timeout /t 3 /nobreak >nul
  docker info >nul 2>&1
  if errorlevel 1 goto wait_docker
)

echo [4/4] Starting Docker Compose stack (app, tts, tunnel)...
docker compose up -d

echo Waiting for Cloudflare Tunnel URL...
timeout /t 5 /nobreak >nul
powershell -NoProfile -Command "try { $qr = Invoke-RestMethod -Uri 'http://127.0.0.1:3456/api/qr' -TimeoutSec 5; Write-Host ''; Write-Host '  PC:     http://localhost:3456' -ForegroundColor Cyan; Write-Host ('  Mobile: ' + $qr.url) -ForegroundColor Green; Write-Host '' } catch { Write-Host '  PC: http://localhost:3456 (open Settings -> QR for Mobile URL)' -ForegroundColor Yellow }"

start "" "http://localhost:3456"
echo Done! You can close this window.
pause
