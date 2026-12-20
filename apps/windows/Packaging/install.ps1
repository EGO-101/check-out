<#
.SYNOPSIS  Install CHECK-OUT for the current user (no admin): copy, Start Menu shortcut, Apps & features entry.
           Autostart is OFF unless -Autostart is given (MVP-045: opt-in).
.EXAMPLE   powershell -ExecutionPolicy Bypass -File install.ps1
.EXAMPLE   powershell -ExecutionPolicy Bypass -File install.ps1 -Autostart
#>
param(
  [string]$Source = $PSScriptRoot,
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Programs\CHECK-OUT'),
  [string]$StartMenuDir = (Join-Path ([Environment]::GetFolderPath('Programs')) 'CHECK-OUT'),
  [string]$RegRoot = 'HKCU:\Software\Microsoft\Windows\CurrentVersion',
  [switch]$Autostart,
  [switch]$NoLaunch
)
$ErrorActionPreference = 'Stop'
$exe = Join-Path $Source 'CHECK-OUT.exe'
if (-not (Test-Path $exe)) { throw "CHECK-OUT.exe not found in $Source" }
Get-Process -Name 'CHECK-OUT' -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$InstallDir*" } | Stop-Process -Force
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
if ((Resolve-Path $Source).Path -ne (Resolve-Path $InstallDir).Path) {
  Copy-Item -Path (Join-Path $Source '*') -Destination $InstallDir -Recurse -Force -Exclude 'portable.flag', 'data'
}
$target = Join-Path $InstallDir 'CHECK-OUT.exe'
New-Item -ItemType Directory -Force -Path $StartMenuDir | Out-Null
$sh = New-Object -ComObject WScript.Shell
$lnk = $sh.CreateShortcut((Join-Path $StartMenuDir 'CHECK-OUT.lnk'))
$lnk.TargetPath = $target; $lnk.WorkingDirectory = $InstallDir; $lnk.IconLocation = "$target,0"; $lnk.Description = 'CHECK-OUT — Think. Check. Pay.'
$lnk.Save()
$un = "$RegRoot\Uninstall\CHECK-OUT"
New-Item -Path $un -Force | Out-Null
$ps = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$InstallDir\uninstall.ps1`" -InstallDir `"$InstallDir`" -StartMenuDir `"$StartMenuDir`" -RegRoot `"$RegRoot`""
Set-ItemProperty $un -Name DisplayName -Value 'CHECK-OUT'
Set-ItemProperty $un -Name Publisher -Value 'PARADOX CORE'
Set-ItemProperty $un -Name DisplayVersion -Value (Get-Item $target).VersionInfo.ProductVersion
Set-ItemProperty $un -Name DisplayIcon -Value $target
Set-ItemProperty $un -Name InstallLocation -Value $InstallDir
Set-ItemProperty $un -Name UninstallString -Value $ps
Set-ItemProperty $un -Name NoModify -Value 1 -Type DWord
Set-ItemProperty $un -Name NoRepair -Value 1 -Type DWord
if ($Autostart) {
  New-Item -Path "$RegRoot\Run" -Force | Out-Null
  Set-ItemProperty "$RegRoot\Run" -Name 'CHECK-OUT' -Value "`"$target`" --tray"
}
Write-Output "CHECK-OUT installed: $InstallDir (autostart: $([bool]$Autostart))"
if (-not $NoLaunch) { Start-Process $target }
