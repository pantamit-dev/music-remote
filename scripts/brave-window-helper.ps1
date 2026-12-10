# Brave Remote Window & Global Push-to-Talk Helper (Zero-Dependency PowerShell)
# 1. Controls Win32 SW_HIDE (true Windows background) / SW_RESTORE (foreground) for Brave CDP (port 9222).
# 2. Polls Windows Global Hotkey via GetAsyncKeyState and posts down/up signals to Music Remote (/api/ptt/signal).

param(
  [int]$Port = 9223,
  [int]$CdpPort = 9222,
  [string]$AppUrl = 'http://127.0.0.1:3456'
)

$ErrorActionPreference = 'SilentlyContinue'

Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class BraveWin32 {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll")]
    public static extern int GetWindowTextLength(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern short GetAsyncKeyState(int vKey);

    public static bool IsKeyDown(int vKey) {
        return (GetAsyncKeyState(vKey) & 0x8000) != 0;
    }

    public static List<IntPtr> FindBraveWindows(uint pid) {
        var list = new List<IntPtr>();
        EnumWindows((hWnd, lParam) => {
            uint winPid;
            GetWindowThreadProcessId(hWnd, out winPid);
            if (winPid != pid) return true;
            var cls = new StringBuilder(256);
            GetClassName(hWnd, cls, cls.Capacity);
            if (cls.ToString() != "Chrome_WidgetWin_1") return true;
            if (GetWindowTextLength(hWnd) > 0) {
                list.Add(hWnd);
            }
            return true;
        }, IntPtr.Zero);
        return list;
    }
}
"@

function Resolve-HotkeyVks([string]$Hotkey) {
  if ([string]::IsNullOrWhiteSpace($Hotkey)) { return @() }
  $map = @{
    'CTRL' = 0x11; 'ALT' = 0x12; 'SHIFT' = 0x10;
    'CONTROLLEFT' = 0xA2; 'CONTROLRIGHT' = 0xA3;
    'ALTLEFT' = 0xA4; 'ALTRIGHT' = 0xA5;
    'SHIFTLEFT' = 0xA0; 'SHIFTRIGHT' = 0xA1;
    'SPACE' = 0x20; 'TAB' = 0x09; 'BACKQUOTE' = 0xC0; 'CAPSLOCK' = 0x14;
    'INSERT' = 0x2D; 'PAUSE' = 0x13; 'SCROLLLOCK' = 0x91;
    'HOME' = 0x24; 'END' = 0x23; 'PAGEUP' = 0x21; 'PAGEDOWN' = 0x22;
    'F1' = 0x70; 'F2' = 0x71; 'F3' = 0x72; 'F4' = 0x73; 'F5' = 0x74; 'F6' = 0x75;
    'F7' = 0x76; 'F8' = 0x77; 'F9' = 0x78; 'F10' = 0x79; 'F11' = 0x7A; 'F12' = 0x7B;
    'NUMPAD0' = 0x60; 'NUMPAD1' = 0x61; 'NUMPAD2' = 0x62; 'NUMPAD3' = 0x63; 'NUMPAD4' = 0x64;
    'NUMPAD5' = 0x65; 'NUMPAD6' = 0x66; 'NUMPAD7' = 0x67; 'NUMPAD8' = 0x68; 'NUMPAD9' = 0x69
  }
  $vks = @()
  foreach ($part in ($Hotkey -split '\+')) {
    $k = $part.Trim().ToUpperInvariant()
    if (-not $k) { continue }
    if ($map.ContainsKey($k)) {
      $vks += [int]$map[$k]
    } elseif ($k.Length -eq 1 -and (($k[0] -ge 'A' -and $k[0] -le 'Z') -or ($k[0] -ge '0' -and $k[0] -le '9'))) {
      $vks += [int][char]$k[0]
    } else {
      return @()
    }
  }
  return $vks
}

$shared = [hashtable]::Synchronized(@{
  enabled = $true
  hotkey  = 'F9'
  vks     = (Resolve-HotkeyVks 'F9')
  appUrl  = $AppUrl
  stop    = $false
  synced  = $false
})

# Try loading initial PTT config from app if already running
try {
  $initCfg = Invoke-RestMethod -Uri "$AppUrl/api/settings" -TimeoutSec 2
  if ($null -ne $initCfg.pttEnabled) { $shared.enabled = [bool]$initCfg.pttEnabled }
  if ($initCfg.pttHotkey) {
    $v = Resolve-HotkeyVks ([string]$initCfg.pttHotkey)
    if ($v.Count -gt 0) { $shared.hotkey = [string]$initCfg.pttHotkey; $shared.vks = $v }
  }
} catch {}

# Start background Global Hotkey poller in a separate Runspace (30ms interval, no WH_KEYBOARD_LL hook needed)
$psPoller = [powershell]::Create()
$psPoller.AddScript({
  param($state)
  $wasDown = $false
  $lastSync = [DateTime]::UtcNow.AddSeconds(-30)
  while (-not $state.stop) {
    Start-Sleep -Milliseconds 30
    # Re-sync config once app is reachable if helper started before Docker
    if (-not $state.synced -and ([DateTime]::UtcNow - $lastSync).TotalSeconds -ge 5) {
      $lastSync = [DateTime]::UtcNow
      try {
        $cfg = Invoke-RestMethod -Uri "$($state.appUrl)/api/settings" -TimeoutSec 1
        if ($null -ne $cfg.pttEnabled) { $state.enabled = [bool]$cfg.pttEnabled }
        if ($cfg.pttHotkey) {
          Invoke-RestMethod -Uri "http://127.0.0.1:9223/ptt-config" -Method Post -ContentType 'application/json' -Body (@{ enabled = [bool]$cfg.pttEnabled; hotkey = [string]$cfg.pttHotkey } | ConvertTo-Json -Compress) -TimeoutSec 1 | Out-Null
        }
        $state.synced = $true
      } catch {}
    }
    if (-not $state.enabled) {
      $wasDown = $false
      continue
    }
    $vks = $state.vks
    if (-not $vks -or $vks.Count -eq 0) { continue }
    $allDown = $true
    foreach ($vk in $vks) {
      if (-not [BraveWin32]::IsKeyDown([int]$vk)) {
        $allDown = $false
        break
      }
    }
    if ($allDown -and -not $wasDown) {
      $wasDown = $true
      try {
        $body = (@{ type = 'down'; hotkey = $state.hotkey } | ConvertTo-Json -Compress)
        Invoke-RestMethod -Uri "$($state.appUrl)/api/ptt/signal" -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 2 | Out-Null
      } catch {}
    } elseif (-not $allDown -and $wasDown) {
      $wasDown = $false
      try {
        $body = (@{ type = 'up'; hotkey = $state.hotkey } | ConvertTo-Json -Compress)
        Invoke-RestMethod -Uri "$($state.appUrl)/api/ptt/signal" -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 2 | Out-Null
      } catch {}
    }
  }
}).AddArgument($shared) | Out-Null
$pollerHandle = $psPoller.BeginInvoke()

function Get-BraveRemotePid {
  $conn = Get-NetTCPConnection -LocalPort $CdpPort -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($conn) { return [uint32]$conn.OwningProcess }
  $proc = Get-CimInstance Win32_Process -Filter "Name='brave.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*--remote-debugging-port=$CdpPort*" -and $_.CommandLine -notlike '*--type=*' } |
    Select-Object -First 1
  if ($proc) { return [uint32]$proc.ProcessId }
  return [uint32]0
}

function Set-BraveVisibility([bool]$Visible) {
  $pidVal = Get-BraveRemotePid
  if ($pidVal -eq 0) {
    return @{ ok = $false; error = "Brave CDP process (port $CdpPort) not found" }
  }
  $handles = [BraveWin32]::FindBraveWindows($pidVal)
  if ($handles.Count -eq 0) {
    return @{ ok = $false; pid = $pidVal; error = "No Brave top-level window found" }
  }
  foreach ($h in $handles) {
    if ($Visible) {
      [void][BraveWin32]::ShowWindow($h, 9) # SW_RESTORE
      [void][BraveWin32]::ShowWindow($h, 5) # SW_SHOW
      [void][BraveWin32]::SetForegroundWindow($h)
    } else {
      [void][BraveWin32]::ShowWindow($h, 0) # SW_HIDE
    }
  }
  $isVis = [BraveWin32]::IsWindowVisible($handles[0])
  return @{ ok = $true; pid = $pidVal; windowCount = $handles.Count; visible = $isVis; mode = $(if ($isVis) { 'foreground' } else { 'background' }) }
}

function Get-BraveVisibility {
  $pidVal = Get-BraveRemotePid
  if ($pidVal -eq 0) {
    return @{ ok = $false; running = $false; visible = $false }
  }
  $handles = [BraveWin32]::FindBraveWindows($pidVal)
  $isVis = if ($handles.Count -gt 0) { [BraveWin32]::IsWindowVisible($handles[0]) } else { $false }
  return @{ ok = $true; running = $true; pid = $pidVal; windowCount = $handles.Count; visible = $isVis; mode = $(if ($isVis) { 'foreground' } else { 'background' }) }
}

$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, $Port)
$listener.Start()
Write-Output "Brave Window & Global PTT Helper listening on 0.0.0.0:$Port (CDP=$CdpPort, PTT=$($shared.hotkey))"

try {
  while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
      $client.ReceiveTimeout = 2000
      $stream = $client.GetStream()
      $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8, $false, 1024, $true)
      $reqLine = $reader.ReadLine()
      if (-not $reqLine) { continue }
      $parts = $reqLine.Split(' ')
      $path = if ($parts.Length -ge 2) { $parts[1] } else { '/' }

      $contentLength = 0
      while ($true) {
        $line = $reader.ReadLine()
        if ([string]::IsNullOrEmpty($line)) { break }
        if ($line -match '^Content-Length:\s*(\d+)') {
          $contentLength = [int]$Matches[1]
        }
      }

      $bodyText = ''
      if ($contentLength -gt 0 -and $contentLength -le 8192) {
        $buf = New-Object char[] $contentLength
        $readTotal = 0
        while ($readTotal -lt $contentLength) {
          $n = $reader.Read($buf, $readTotal, $contentLength - $readTotal)
          if ($n -le 0) { break }
          $readTotal += $n
        }
        $bodyText = -join $buf[0..($readTotal - 1)]
      }

      $payload = switch ($path) {
        '/hide'       { Set-BraveVisibility $false }
        '/show'       { Set-BraveVisibility $true }
        '/status'     { Get-BraveVisibility }
        '/ptt-config' {
          if ($bodyText) {
            try {
              $cfg = $bodyText | ConvertFrom-Json
              if ($null -ne $cfg.enabled) { $shared.enabled = [bool]$cfg.enabled }
              if ($cfg.hotkey) {
                $vks = Resolve-HotkeyVks ([string]$cfg.hotkey)
                if ($vks.Count -gt 0) {
                  $shared.hotkey = [string]$cfg.hotkey
                  $shared.vks = $vks
                }
              }
            } catch {}
          }
          @{ ok = $true; enabled = $shared.enabled; hotkey = $shared.hotkey; vkCount = $shared.vks.Count }
        }
        '/health'     { @{ ok = $true; port = $Port; cdpPort = $CdpPort; pttEnabled = $shared.enabled; pttHotkey = $shared.hotkey } }
        default       { @{ ok = $false; error = 'Not found' } }
      }

      $statusLine = if ($path -in @('/hide', '/show', '/status', '/ptt-config', '/health')) { '200 OK' } else { '404 Not Found' }
      $json = ($payload | ConvertTo-Json -Compress)
      $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($json)
      $header = "HTTP/1.1 $statusLine`r`nContent-Type: application/json; charset=utf-8`r`nContent-Length: $($bodyBytes.Length)`r`nConnection: close`r`n`r`n"
      $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($header)
      $stream.Write($headerBytes, 0, $headerBytes.Length)
      $stream.Write($bodyBytes, 0, $bodyBytes.Length)
      $stream.Flush()
    } catch {
      # Ignore malformed/closed client connections
    } finally {
      $client.Close()
    }
  }
} finally {
  $shared.stop = $true
  $listener.Stop()
  try { $psPoller.EndInvoke($pollerHandle) } catch {}
  $psPoller.Dispose()
}
