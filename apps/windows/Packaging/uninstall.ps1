<#
.SYNOPSIS  Stop and remove CHECK-OUT for the current user: process, files, shortcut, autostart, Apps & features entry,
           and settings (keep them with -KeepSettings). Nothing else on the computer is touched.
#>
param(
  [string]$InstallDir = $PSScriptRoot,
  [string]$StartMenuDir = (Join-Path ([Environment]::GetFolderPath('Programs')) 'CHECK-OUT'),
  [string]$RegRoot = 'HKCU:\Software\Microsoft\Windows\CurrentVersion',
  [string]$SettingsDir = (Join-Path $env:LOCALAPPDATA 'CHECK-OUT'),
  [switch]$KeepSettings
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path (Join-Path $InstallDir 'CHECK-OUT.exe'))) { throw "Not a CHECK-OUT folder: $InstallDir" }
# stop: only CHECK-OUT processes started from this folder
Get-Process -Name 'CHECK-OUT' -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$InstallDir*" } | Stop-Process -Force
Start-Sleep -Milliseconds 500
if (Test-Path "$RegRoot\Run") { Remove-ItemProperty -Path "$RegRoot\Run" -Name 'CHECK-OUT' -ErrorAction SilentlyContinue }
if (Test-Path "$RegRoot\Uninstall\CHECK-OUT") { Remove-Item "$RegRoot\Uninstall\CHECK-OUT" -Recurse -Force }
if (Test-Path $StartMenuDir) { Remove-Item $StartMenuDir -Recurse -Force }
if (-not $KeepSettings -and (Test-Path $SettingsDir)) { Remove-Item $SettingsDir -Recurse -Force }
# remove the files last; this script itself is already loaded in memory
Get-ChildItem $InstallDir -Force | Remove-Item -Recurse -Force
Remove-Item $InstallDir -Force
Write-Output "CHECK-OUT removed: $InstallDir"
