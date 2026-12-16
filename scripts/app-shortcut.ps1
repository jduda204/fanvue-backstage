<#
  Makes a Backstage app shortcut that opens the site in its own window, no tabs or address bar.

    powershell -ExecutionPolicy Bypass -File scripts\app-shortcut.ps1 -Url https://YOUR-DOMAIN
    powershell -ExecutionPolicy Bypass -File scripts\app-shortcut.ps1 -Url http://127.0.0.1:5183

  Chrome or Edge is used, whichever is installed. Pass -AppId to use a Chrome installed-app id instead
  (install once from the address bar, then read the id at chrome://apps or in the shortcut Chrome made):
    ... -AppId ogcanjjncdjfkegignopbokjgjekeeoc
  Add -StartMenu to put it in the Start menu as well. -Name changes the label.
#>
param(
  [Parameter(Mandatory = $true)][string]$Url,
  [string]$AppId = '',
  [string]$Name = 'Backstage',
  [string]$Profile = 'Default',
  [switch]$StartMenu
)
$ErrorActionPreference = 'Stop'
$roots = @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) | Where-Object { $_ }
$candidates = foreach ($r in $roots) {
  Join-Path $r 'Google\Chrome\Application\chrome.exe'
  Join-Path $r 'Microsoft\Edge\Application\msedge.exe'
}
$browser = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'Chrome or Edge was not found. Install one, or open the site and use its Install option.' }
$proxy = Join-Path (Split-Path $browser) 'chrome_proxy.exe'
if ($AppId) {
  $exe = if (Test-Path $proxy) { $proxy } else { $browser }
  $arguments = "--profile-directory=$Profile --app-id=$AppId"
} else {
  $exe = $browser
  $arguments = "--profile-directory=$Profile --app=$Url"
}
$icon = Join-Path $PSScriptRoot '..\desktop\backstage.ico'
function New-Link([string]$Folder) {
  $link = Join-Path $Folder "$Name.lnk"
  $shell = New-Object -ComObject WScript.Shell
  $s = $shell.CreateShortcut($link)
  $s.TargetPath = $exe
  $s.Arguments = $arguments
  $s.WorkingDirectory = Split-Path $exe
  if (Test-Path $icon) { $s.IconLocation = (Resolve-Path $icon).Path }
  $s.Save()
  Write-Host "Made $link"
}
New-Link ([Environment]::GetFolderPath('Desktop'))
if ($StartMenu) { New-Link (Join-Path ([Environment]::GetFolderPath('Programs')) '') }
