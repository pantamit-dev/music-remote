param(
  [switch]$DryRun
)

$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root = Split-Path -Parent $ScriptDir
Set-Location $Root

function Show-StepProgress {
  param(
    [int]$Percent,
    [string]$Status
  )
  $pct = [Math]::Max(0, [Math]::Min(100, $Percent))
  $width = 28
  $filled = [int][Math]::Round(($pct / 100.0) * $width)
  $empty = $width - $filled
  $bar = ('#' * $filled) + ('-' * $empty)
  $Host.UI.RawUI.WindowTitle = "Music Remote Installer - $pct% | $Status"
  Write-Progress -Activity "Music Remote Portable Installer" -Status $Status -PercentComplete $pct
  $color = if ($pct -ge 100) { 'Green' } elseif ($pct -ge 50) { 'Yellow' } else { 'Cyan' }
  Write-Host ("  [{0}] {1,3}%  {2}" -f $bar, $pct, $Status) -ForegroundColor $color
}

Clear-Host
Write-Host "============================================================" -ForegroundColor DarkYellow
Write-Host "  Music Remote - Portable All-in-One Installer & Launcher" -ForegroundColor White
Write-Host "============================================================" -ForegroundColor DarkYellow
Write-Host ""
Write-Host "  Select deployment mode:"
Write-Host "    [1] Hybrid Mode       (Host GPU Ollama + Docker) [Recommended]"
Write-Host "    [2] All-in-Docker     (Docker Desktop + Brave only)"
Write-Host "    [3] Direct Local Mode (No Docker - Node + Python + Ollama GPU)"
Write-Host ""

if ($DryRun) {
  $mode = '1'
  Show-StepProgress -Percent 0   -Status "Preparing environment..."
  Start-Sleep -Milliseconds 150
  Show-StepProgress -Percent 20  -Status "Checking Brave Browser..."
  Start-Sleep -Milliseconds 150
  Show-StepProgress -Percent 45  -Status "Checking Host Ollama (GPU) & qwen2.5:3b..."
  Start-Sleep -Milliseconds 150
  Show-StepProgress -Percent 70  -Status "Checking Docker Desktop..."
  Start-Sleep -Milliseconds 150
  Show-StepProgress -Percent 90  -Status "Starting Docker Compose stack..."
  Start-Sleep -Milliseconds 150
  Show-StepProgress -Percent 100 -Status "Ready! (DryRun complete)"
  Write-Progress -Activity "Music Remote Portable Installer" -Completed
  exit 0
}

$mode = Read-Host "Choose mode [1/2/3] (default 1)"
if ([string]::IsNullOrWhiteSpace($mode)) { $mode = '1' }

function Ensure-WingetPackage {
  param([string]$CommandName, [string]$WingetId, [string]$Label)
  if (-not (Get-Command $CommandName -ErrorAction SilentlyContinue)) {
    Write-Host "    -> Installing $Label via winget..." -ForegroundColor DarkGray
    winget install --id $WingetId -e --accept-package-agreements --accept-source-agreements
  }
}

function Ensure-DockerReady {
  docker info 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Host "    -> Starting Docker Desktop..." -ForegroundColor DarkGray
    Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe" -ErrorAction SilentlyContinue
    $tries = 0
    while ($tries -lt 40) {
      Start-Sleep -Seconds 3
      $tries++
      docker info 2>$null | Out-Null
      if ($LASTEXITCODE -eq 0) { break }
    }
  }
}

# Step 1: Brave (0% -> 20%)
Show-StepProgress -Percent 5 -Status "Checking Brave Browser..."
$braveExe = "$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe"
if (-not (Test-Path $braveExe)) { $braveExe = "$env:ProgramFiles\BraveSoftware\Brave-Browser\Application\brave.exe" }
if (-not (Test-Path $braveExe)) {
  winget install --id Brave.Brave -e --accept-package-agreements --accept-source-agreements
  $braveExe = "$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe"
}
Show-StepProgress -Percent 15 -Status "Starting Brave Remote Debugging (port 9222)..."
if (-not (Get-NetTCPConnection -LocalPort 9222 -State Listen -ErrorAction SilentlyContinue)) {
  if (Test-Path $braveExe) {
    Start-Process $braveExe -ArgumentList '--remote-debugging-port=9222', "--user-data-dir=`"$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\User Data Remote`"", '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-features=CalculateNativeWinOcclusion', 'https://www.youtube.com'
  }
}
Show-StepProgress -Percent 20 -Status "Brave ready."

if ($mode -eq '3') {
  # Direct Local Mode
  Show-StepProgress -Percent 30 -Status "Checking Node.js, Python, Ollama, Cloudflared..."
  Ensure-WingetPackage -CommandName 'node' -WingetId 'OpenJS.NodeJS.LTS' -Label 'Node.js LTS'
  Ensure-WingetPackage -CommandName 'python' -WingetId 'Python.Python.3.11' -Label 'Python 3.11'
  Ensure-WingetPackage -CommandName 'ollama' -WingetId 'Ollama.Ollama' -Label 'Ollama'
  Ensure-WingetPackage -CommandName 'cloudflared' -WingetId 'Cloudflare.cloudflared' -Label 'Cloudflared'

  Show-StepProgress -Percent 50 -Status "Installing Python TTS & QR packages..."
  python -m pip install --quiet edge-tts segno pyttsx3

  Show-StepProgress -Percent 65 -Status "Starting Ollama & pulling qwen2.5:3b..."
  if (-not (Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue)) {
    Start-Process "ollama" -ArgumentList "serve" -WindowStyle Hidden
    Start-Sleep -Seconds 3
  }
  ollama pull qwen2.5:3b

  Show-StepProgress -Percent 85 -Status "Launching Local TTS, Tunnel, and App server..."
  Start-Process "python" -ArgumentList "`"$Root\tts-local\tts_service.py`"" -WindowStyle Minimized
  Start-Process "cloudflared" -ArgumentList "tunnel --no-autoupdate --metrics 127.0.0.1:20241 --url http://127.0.0.1:3456" -WindowStyle Minimized
  $env:TUNNEL_METRICS_URL = "http://127.0.0.1:20241/quicktunnel"
  Start-Process "node" -ArgumentList "`"$Root\server.mjs`"" -WindowStyle Minimized
} elseif ($mode -eq '2') {
  # All-in-Docker Mode
  Show-StepProgress -Percent 35 -Status "Checking Docker Desktop..."
  Ensure-WingetPackage -CommandName 'docker' -WingetId 'Docker.DockerDesktop' -Label 'Docker Desktop'
  Ensure-DockerReady

  Show-StepProgress -Percent 55 -Status "Preparing .env for All-in-Docker..."
  if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    (Get-Content ".env") -replace 'OLLAMA_URL=.*', 'OLLAMA_URL=http://ollama:11434' | Set-Content ".env"
  }

  Show-StepProgress -Percent 75 -Status "Building and starting Docker Compose (All-in-Docker)..."
  docker compose --profile docker-ollama up -d --build
} else {
  # Hybrid Mode (Default)
  Show-StepProgress -Percent 35 -Status "Checking Host Ollama (GPU)..."
  Ensure-WingetPackage -CommandName 'ollama' -WingetId 'Ollama.Ollama' -Label 'Ollama'
  if (-not (Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue)) {
    $env:OLLAMA_HOST = '0.0.0.0:11434'
    $ollamaExe = "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe"
    if (Test-Path $ollamaExe) { Start-Process $ollamaExe -ArgumentList 'serve' -WindowStyle Hidden }
    else { Start-Process 'ollama' -ArgumentList 'serve' -WindowStyle Hidden }
    Start-Sleep -Seconds 3
  }

  Show-StepProgress -Percent 55 -Status "Ensuring qwen2.5:3b model is available..."
  ollama pull qwen2.5:3b

  Show-StepProgress -Percent 70 -Status "Checking Docker Desktop..."
  Ensure-WingetPackage -CommandName 'docker' -WingetId 'Docker.DockerDesktop' -Label 'Docker Desktop'
  Ensure-DockerReady

  Show-StepProgress -Percent 85 -Status "Starting Docker Compose stack (app, tts, tunnel)..."
  docker compose up -d --build
}

Show-StepProgress -Percent 95 -Status "Fetching Mobile Cloudflare HTTPS URL..."
Start-Sleep -Seconds 5
$mobileUrl = ""
try {
  $qr = Invoke-RestMethod -Uri "http://127.0.0.1:3456/api/qr" -TimeoutSec 6
  $mobileUrl = $qr.url
} catch {}

Show-StepProgress -Percent 100 -Status "Music Remote is ready!"
Write-Progress -Activity "Music Remote Portable Installer" -Completed

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "  PC:     http://localhost:3456" -ForegroundColor Cyan
if ($mobileUrl) {
  Write-Host "  Mobile: $mobileUrl" -ForegroundColor Green
} else {
  Write-Host "  Mobile: Open Settings -> QR Code on http://localhost:3456" -ForegroundColor Yellow
}
Write-Host "============================================================" -ForegroundColor Green
Start-Process "http://localhost:3456"
Write-Host ""
Read-Host "Press Enter to close this window"
