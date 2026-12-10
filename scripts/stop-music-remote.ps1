param(
  [switch]$IncludeOllama,
  [switch]$NoPause
)

$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root = Split-Path -Parent $ScriptDir
Set-Location $Root

Write-Host "==================================================" -ForegroundColor DarkYellow
Write-Host "  Stopping Music Remote Services and Ports" -ForegroundColor White
Write-Host "==================================================" -ForegroundColor DarkYellow

# 1. Stop Docker Compose stack (app, tts, tunnel, optional ollama)
Write-Host "[1/4] Stopping Docker Compose stack (app, tts, tunnel)..." -ForegroundColor Cyan
docker info 2>$null | Out-Null
if ($LASTEXITCODE -eq 0) {
  docker compose --profile docker-ollama down
} else {
  Write-Host "  Docker Desktop is not running - skipped." -ForegroundColor DarkGray
}

# 2. Stop Brave Remote Debugging (port 9222 / User Data Remote only)
Write-Host "[2/4] Stopping Brave Remote Debugging (port 9222)..." -ForegroundColor Cyan
$bravePids = @()
$conns9222 = Get-NetTCPConnection -LocalPort 9222 -State Listen -ErrorAction SilentlyContinue
if ($conns9222) {
  $bravePids += ($conns9222 | Select-Object -ExpandProperty OwningProcess)
}
$braveProcs = Get-CimInstance Win32_Process -Filter "Name='brave.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -like '*remote-debugging-port=9222*' -or $_.CommandLine -like '*User Data Remote*' }
if ($braveProcs) {
  $bravePids += ($braveProcs | Select-Object -ExpandProperty ProcessId)
}
$bravePids = $bravePids | Sort-Object -Unique | Where-Object { $_ -gt 0 }
if ($bravePids.Count -gt 0) {
  $bravePids | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
  Write-Host ("  Stopped Brave Remote PIDs: " + ($bravePids -join ', ')) -ForegroundColor Green
} else {
  Write-Host "  No Brave Remote process running on port 9222." -ForegroundColor DarkGray
}

# 3. Stop Brave Window Helper (port 9223)
Write-Host "[3/4] Stopping Brave Window Helper (port 9223)..." -ForegroundColor Cyan
$conns9223 = Get-NetTCPConnection -LocalPort 9223 -State Listen -ErrorAction SilentlyContinue
$helperPids = @()
if ($conns9223) {
  $helperPids = $conns9223 | Select-Object -ExpandProperty OwningProcess | Sort-Object -Unique
}
if ($helperPids.Count -gt 0) {
  $helperPids | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
  Write-Host ("  Stopped Window Helper PIDs: " + ($helperPids -join ', ')) -ForegroundColor Green
} else {
  Write-Host "  No Window Helper running on port 9223." -ForegroundColor DarkGray
}

# 4. Stop any local listeners on ports 3456, 3443, 3460 (if run without Docker)
Write-Host "[4/4] Cleaning up local listeners on ports 3456, 3443, 3460..." -ForegroundColor Cyan
$stopped = @()
foreach ($pt in @(3456, 3443, 3460)) {
  $conns = Get-NetTCPConnection -LocalPort $pt -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) {
    $p = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
    if ($p -and $p.ProcessName -in @('node', 'python', 'python3', 'cloudflared')) {
      Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
      $stopped += "$($p.ProcessName):$($p.Id) (port $pt)"
    }
  }
}
if ($stopped.Count -gt 0) {
  Write-Host ("  Stopped local processes: " + ($stopped -join ', ')) -ForegroundColor Green
} else {
  Write-Host "  Ports 3456, 3443, 3460 are clear." -ForegroundColor DarkGray
}

if ($IncludeOllama) {
  Write-Host "[+] Stopping Host Ollama (port 11434)..." -ForegroundColor Cyan
  Get-Process -Name 'ollama*' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Write-Host "  Stopped Host Ollama." -ForegroundColor Green
}

Write-Host ""
Write-Host "All Music Remote services stopped." -ForegroundColor Green
if (-not $IncludeOllama) {
  Write-Host "(Host Ollama on port 11434 was left running. Use -IncludeOllama to stop it too.)" -ForegroundColor DarkGray
}
if (-not $NoPause) {
  Write-Host ""
  Read-Host "Press Enter to close"
}
