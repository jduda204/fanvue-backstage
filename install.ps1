# Backstage setup.
#
# One command does everything a person needs:
#   1. builds the app
#   2. copies it to %LOCALAPPDATA%\Backstage
#   3. makes the icon, the desktop shortcut and the Start Menu shortcut
#   4. tries to put it on the taskbar
#   5. starts it
#
# Run it with install.cmd (double click) or:
#   powershell -NoProfile -ExecutionPolicy Bypass -File install.ps1

param(
  [string]$Target = (Join-Path $env:LOCALAPPDATA 'Backstage'),
  [switch]$NoStart
)

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot

function Say($text) { Write-Host $text -ForegroundColor Cyan }
function Warn($text) { Write-Host $text -ForegroundColor Yellow }

Say 'Backstage setup'

# ------------------------------------------------------------------ node ---

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js is not installed. Install it from https://nodejs.org (LTS), then run setup again.'
}
Say "Node $(node -v)"

# ----------------------------------------------------------------- build ---

if (-not (Test-Path (Join-Path $Root 'node_modules'))) {
  Say 'Installing packages (one time)...'
  & npm install --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' }
}

Say 'Building the app...'
& npm run build
if ($LASTEXITCODE -ne 0) { throw 'The build failed. Fix the errors above, then run setup again.' }

# ------------------------------------------------------------------ copy ---

Say "Copying to $Target"

# Stop a running copy first, or its files stay locked and it serves the old build.
try {
  foreach ($line in (& netstat -ano | Select-String ':5183\s' | Select-String 'LISTENING')) {
    $procId = ($line.ToString().Trim() -split '\s+')[-1]
    if ($procId -match '^\d+$') { & taskkill /PID $procId /T /F 2>$null | Out-Null }
  }
  Start-Sleep -Milliseconds 600
} catch { }

$freshTarget = -not (Test-Path $Target)
if ($freshTarget) { New-Item -ItemType Directory -Path $Target -Force | Out-Null }

# A new install carries no account data. The server writes .backstage-data.json
# after this copy connects, under the name of that Fanvue account.
if ($freshTarget) {
  Remove-Item (Join-Path $Target '.backstage-data.json') -Force -ErrorAction SilentlyContinue
}

foreach ($folder in 'dist', 'server', 'desktop') {
  $from = Join-Path $Root $folder
  $to = Join-Path $Target $folder
  if (Test-Path $to) { Remove-Item $to -Recurse -Force }
  Copy-Item $from $to -Recurse -Force
}
foreach ($file in 'package.json', '.gitignore') {
  $from = Join-Path $Root $file
  if (Test-Path $from) { Copy-Item $from (Join-Path $Target $file) -Force }
}

# The installed copy serves the app itself on 5183, so the redirect URI that
# Fanvue has on file keeps working.
function Write-InstalledEnv {
  param([string]$Source, [string]$Destination)

  $clientId = $null
  $clientSecret = $null
  $scopes = $null
  # The source .env wins. A value it lacks is kept from the installed copy, so
  # running setup again does not ask for it twice.
  foreach ($file in $Destination, $Source) {
    if (-not (Test-Path $file)) { continue }
    foreach ($line in (Get-Content $file)) {
      if ($line -match '^\s*FANVUE_CLIENT_ID\s*=\s*(\S.*)$') { $clientId = $Matches[1].Trim() }
      if ($line -match '^\s*FANVUE_CLIENT_SECRET\s*=\s*(\S.*)$') { $clientSecret = $Matches[1].Trim() }
      if ($line -match '^\s*FANVUE_SCOPES\s*=\s*(\S.*)$') { $scopes = $Matches[1].Trim() }
    }
  }

  if (-not $clientId) { $clientId = Read-Host 'Fanvue client ID' }
  if (-not $clientSecret) { $clientSecret = Read-Host 'Fanvue client secret' }
  if (-not $scopes) {
    $scopes = 'read:self read:creator read:chat write:chat read:fan read:media write:media read:post write:post read:insights'
  }

  $body = @(
    '# Written by install.ps1. Never commit this file.',
    "FANVUE_CLIENT_ID=$clientId",
    "FANVUE_CLIENT_SECRET=$clientSecret",
    "FANVUE_SCOPES=$scopes",
    'API_PORT=5183',
    'APP_ORIGIN=http://127.0.0.1:5183',
    'FANVUE_REDIRECT_URI=http://127.0.0.1:5183/api/auth/callback'
  )
  $body -join "`r`n" | Set-Content -Path $Destination -Encoding ASCII
}
Write-InstalledEnv -Source (Join-Path $Root '.env') -Destination (Join-Path $Target '.env')

# The session and the collected data are not copied: the installed app
# connects once and starts with an empty .backstage-data.json.

# ------------------------------------------------------------------ icon ---

Write-Host 'Drawing the icon...'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Target 'desktop\make-icon.ps1')
$icon = Join-Path $Target 'desktop\backstage.ico'
if (-not (Test-Path $icon)) { Warn 'The icon was not made. The shortcut uses the plain PowerShell icon.' }
# Windows keeps the old picture of a pinned icon until it is told to look again.
try { & "$env:SystemRoot\System32\ie4uinit.exe" -show } catch { }

# ------------------------------------------------------------- shortcuts ---

$vbs = Join-Path $Target 'desktop\Backstage.vbs'
$shell = New-Object -ComObject WScript.Shell

function New-BackstageShortcut {
  param([string]$Path)

  $link = $shell.CreateShortcut($Path)
  $link.TargetPath = Join-Path $env:SystemRoot 'System32\wscript.exe'
  $link.Arguments = '"' + $vbs + '"'
  $link.WorkingDirectory = $Target
  $link.Description = 'Backstage - Fanvue creator console'
  if (Test-Path $icon) { $link.IconLocation = "$icon,0" }
  $link.Save()
  return $Path
}

$desktop = [Environment]::GetFolderPath('Desktop')
$programs = [Environment]::GetFolderPath('Programs')
$desktopLink = New-BackstageShortcut (Join-Path $desktop 'Backstage.lnk')
$startLink = New-BackstageShortcut (Join-Path $programs 'Backstage.lnk')
Say "Desktop shortcut: $desktopLink"
Say "Start Menu shortcut: $startLink"

# ---------------------------------------------------------------- taskbar ---

$pinned = 'no'
try {
  $app = New-Object -ComObject Shell.Application
  $item = $app.NameSpace($programs).ParseName('Backstage.lnk')
  if ($item) {
    $verb = @($item.Verbs()) | Where-Object { $_.Name -match '(?i)taskbar|taskleiste' }
    if ($verb) { $verb[0].DoIt(); $pinned = 'yes' }
  }
} catch { }

if ($pinned -ne 'yes') {
  # Windows 11 refuses this from a script. Copying the link is the closest we get.
  try {
    $pinFolder = Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar'
    if (Test-Path $pinFolder) {
      Copy-Item $startLink (Join-Path $pinFolder 'Backstage.lnk') -Force
      $pinned = 'copied'
    }
  } catch { }
}

if ($pinned -eq 'yes') {
  Say 'Taskbar: pinned.'
} else {
  Warn 'Taskbar: Windows does not let a script pin it on this version.'
  Warn 'Do it once by hand: right-click the Backstage entry in the Start Menu, then "Pin to taskbar".'
}

# ------------------------------------------------------------------ notes ---

Write-Host ''
Say 'Done. How it behaves:'
Write-Host '  - Closing the app window does not stop Backstage. It stays in the notification area.'
Write-Host '  - Click the tray icon (or double-click it) to open the window again.'
Write-Host '  - Right-click the tray icon, then "Exit Backstage", to stop it. It asks you first.'
Write-Host ''
Write-Host 'Fanvue app settings:'
Write-Host '  Redirect URI must be http://127.0.0.1:5183/api/auth/callback'
Write-Host '  The Fanvue portal is at https://fanvue.com  (Developer Area)'
Write-Host ''

if (-not $NoStart) {
  Say 'Starting Backstage...'
  Start-Process 'wscript.exe' -ArgumentList ('"' + $vbs + '"')
  Start-Sleep -Seconds 3
  Write-Host 'A tray icon is now in the notification area.'
}
