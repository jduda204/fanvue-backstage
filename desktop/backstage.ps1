# Backstage tray app.
#
# What it does:
#   - starts the local server that runs the app (port 5183)
#   - opens the app in its own window
#   - stays in the notification area after you close that window
#   - stops only from the tray menu, and only after you answer "Yes"
#
# Started by Backstage.vbs, which the shortcuts point to.

param([string]$AppRoot = (Split-Path -Parent $PSScriptRoot))

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$Port = 5183
$AppUrl = "http://127.0.0.1:$Port/"
$IconPath = Join-Path $PSScriptRoot 'backstage.ico'
$LogDir = Join-Path $env:LOCALAPPDATA 'Backstage'
$LogPath = Join-Path $LogDir 'server.log'
$serverProcess = $null

if (-not (Test-Path $LogDir)) { New-Item -ItemType Directory -Path $LogDir -Force | Out-Null }

# ---------------------------------------------------------------- helpers ---

function Test-AppPort {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $task = $client.ConnectAsync('127.0.0.1', $Port)
    return ($task.Wait(700) -and $client.Connected)
  } catch {
    return $false
  } finally {
    $client.Close()
  }
}

function Wait-ForApp {
  param([int]$Seconds = 30)
  $deadline = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $deadline) {
    if (Test-AppPort) {
      try {
        $answer = Invoke-WebRequest -Uri $AppUrl -UseBasicParsing -TimeoutSec 3
        if ($answer.StatusCode -eq 200) { return $true }
      } catch { }
    }
    Start-Sleep -Milliseconds 500
  }
  return $false
}

function Start-AppServer {
  if (Test-AppPort) { return }   # something already answers: do not start a second one

  $env:API_PORT = "$Port"
  $env:APP_ORIGIN = $AppUrl.TrimEnd('/')

  $script:serverProcess = Start-Process -FilePath 'node' `
    -ArgumentList 'server/index.mjs' `
    -WorkingDirectory $AppRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $LogPath `
    -RedirectStandardError "$LogPath.err" `
    -PassThru

  if (-not (Wait-ForApp)) {
    [System.Windows.Forms.MessageBox]::Show(
      "Backstage did not start.`n`nThe log is here:`n$LogPath",
      'Backstage', 'OK', 'Error') | Out-Null
  }
}

function Stop-AppServer {
  # Kill what answers on the port, not only the copy this run started. The port
  # can already be served by an earlier session.
  if (Test-AppPort) {
    foreach ($line in (& netstat -ano | Select-String ":$Port\s" | Select-String 'LISTENING')) {
      $procId = ($line.ToString().Trim() -split '\s+')[-1]
      if ($procId -match '^\d+$') { & taskkill /PID $procId /T /F 2>$null | Out-Null }
    }
    Start-Sleep -Milliseconds 500
  }
  $script:serverProcess = $null
}

function Open-AppWindow {
  # A double click fires two events. This keeps it to one window.
  $now = Get-Date
  if ($script:lastOpen -and ($now - $script:lastOpen).TotalSeconds -lt 2) { return }
  $script:lastOpen = $now

  $edge = @(
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe"
  ) | Where-Object { Test-Path $_ } | Select-Object -First 1

  if (-not $edge) {
    # No Edge: the default browser still works, just without the app window.
    Start-Process $AppUrl | Out-Null
    return
  }
  Start-Process -FilePath $edge -ArgumentList "--app=$AppUrl", '--window-size=1500,940' | Out-Null
}

# --------------------------------------------------------- one copy only ---

# A start must end the copy that is already here. The tray app is a hidden
# PowerShell process, and the server is a node process under it. Kill both
# before this copy makes a tray of its own. Without this step each start adds
# a tray icon and a server next to the old ones.
function Stop-EarlierCopies {
  $killed = $false

  try {
    foreach ($proc in Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue) {
      if ($proc.ProcessId -eq $PID) { continue }
      if ($proc.CommandLine -and $proc.CommandLine -match 'backstage\.ps1' -and $proc.CommandLine -match '-File') {
        & taskkill /PID $proc.ProcessId /T /F 2>$null | Out-Null
        $killed = $true
      }
    }
  } catch { }

  # The server may outlive its tray. Kill what holds the port as well.
  try {
    foreach ($line in (& netstat -ano | Select-String ":$Port\s" | Select-String 'LISTENING')) {
      $procId = ($line.ToString().Trim() -split '\s+')[-1]
      if ($procId -match '^\d+$') {
        & taskkill /PID $procId /T /F 2>$null | Out-Null
        $killed = $true
      }
    }
  } catch { }

  # Let Windows free the port and the tray icon before this copy starts.
  if ($killed) { Start-Sleep -Milliseconds 900 }
}

Stop-EarlierCopies

$mutex = New-Object System.Threading.Mutex($false, 'Local\BackstageTrayApp')
if (-not $mutex.WaitOne(0)) {
  # Backstage is already in the tray. Show the window and leave this copy.
  if (-not (Test-AppPort)) { Start-AppServer }
  Open-AppWindow
  exit 0
}

# ------------------------------------------------------------------- tray ---

Start-AppServer

$tray = New-Object System.Windows.Forms.NotifyIcon
if (Test-Path $IconPath) {
  $tray.Icon = New-Object System.Drawing.Icon($IconPath)
} else {
  $tray.Icon = [System.Drawing.SystemIcons]::Application
}
$tray.Text = 'Backstage — Fanvue console'
$tray.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip

$openItem = $menu.Items.Add('Open Backstage')
$openItem.add_Click({
  if (-not (Test-AppPort)) { Start-AppServer }
  Open-AppWindow
})

$restartItem = $menu.Items.Add('Restart server')
$restartItem.add_Click({
  Stop-AppServer
  Start-Sleep -Milliseconds 800
  Start-AppServer
  Open-AppWindow
})

$menu.Items.Add('-') | Out-Null

$exitItem = $menu.Items.Add('Exit Backstage')
$exitItem.add_Click({
  $answer = [System.Windows.Forms.MessageBox]::Show(
    "Close Backstage?`n`nThe server stops. Fans and the Fanvue API get no answer until you open it again.",
    'Backstage', 'YesNo', 'Question')
  if ($answer -eq [System.Windows.Forms.DialogResult]::Yes) {
    Stop-AppServer
    $tray.Visible = $false
    $tray.Dispose()
    [System.Windows.Forms.Application]::Exit()
  }
})

$tray.ContextMenuStrip = $menu
$tray.add_DoubleClick({
  if (-not (Test-AppPort)) { Start-AppServer }
  Open-AppWindow
})

$tray.add_MouseClick({
  param($sender, $event)
  if ($event.Button -eq [System.Windows.Forms.MouseButtons]::Left) {
    if (-not (Test-AppPort)) { Start-AppServer }
    Open-AppWindow
  }
})

Open-AppWindow

try {
  [System.Windows.Forms.Application]::Run((New-Object System.Windows.Forms.ApplicationContext))
} finally {
  # If the loop ends for any other reason, do not leave a hidden server behind.
  Stop-AppServer
  $tray.Visible = $false
  $tray.Dispose()
  $mutex.ReleaseMutex()
}
