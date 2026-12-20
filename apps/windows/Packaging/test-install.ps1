<#
.SYNOPSIS  MVP-045 install → run → stop → uninstall drill in throw-away locations (current user, no admin).
           The real-device / clean-VM run uses the same script without the -Sandbox paths.
#>
param([string]$Build = (Join-Path $PSScriptRoot '..\..\..\dist\windows\CHECK-OUT'), [string]$Report = 'install-drill.json', [string]$AiOrigin = '')
$ErrorActionPreference = 'Stop'
$t = Join-Path $env:TEMP ("checkout-install-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
$dir = Join-Path $t 'Programs\CHECK-OUT'; $menu = Join-Path $t 'StartMenu\CHECK-OUT'; $reg = 'HKCU:\Software\CHECK-OUT-InstallDrill'
$res = [ordered]@{ at = (Get-Date).ToUniversalTime().ToString('o'); os = [Environment]::OSVersion.VersionString; build = (Resolve-Path $Build).Path; steps = [ordered]@{} }
function Step($id, $ok, $detail) { $res.steps[$id] = [ordered]@{ pass = [bool]$ok; detail = $detail } }
try {
  & (Join-Path $Build 'install.ps1') -Source $Build -InstallDir $dir -StartMenuDir $menu -RegRoot $reg -NoLaunch | Out-Null
  $files = (Get-ChildItem $dir -Recurse -File | Measure-Object -Sum Length)
  Step 'installed_files' ((Test-Path "$dir\CHECK-OUT.exe") -and (Test-Path "$dir\web\desktop.html") -and (Test-Path "$dir\uninstall.ps1")) @{ files = $files.Count; mib = [math]::Round($files.Sum / 1MB, 1) }
  Step 'shortcut' (Test-Path "$menu\CHECK-OUT.lnk") $null
  Step 'apps_and_features_entry' ((Get-ItemProperty "$reg\Uninstall\CHECK-OUT").UninstallString -like '*uninstall.ps1*') $null
  Step 'autostart_off_by_default' (-not (Test-Path "$reg\Run") -or $null -eq (Get-ItemProperty "$reg\Run" -Name 'CHECK-OUT' -ErrorAction SilentlyContinue)) $null
  # opt-in autostart
  & "$dir\install.ps1" -Source $dir -InstallDir $dir -StartMenuDir $menu -RegRoot $reg -NoLaunch -Autostart | Out-Null
  Step 'autostart_opt_in' ((Get-ItemProperty "$reg\Run" -Name 'CHECK-OUT').'CHECK-OUT' -like '*--tray*') $null
  # the installed, self-contained build runs on this machine (no .NET install needed): full self-test
  $st = Join-Path $t 'selftest.json'
  $env:DOTNET_ROOT = ''
  $env:CHECKOUT_DESKTOP_DATA = (Join-Path $t 'settings')
  $argv = @('--selftest', $st); if ($AiOrigin) { $argv += @('--ai-origin', $AiOrigin) }
  $p = Start-Process "$dir\CHECK-OUT.exe" -ArgumentList $argv -PassThru -Wait
  $self = Get-Content $st -Raw | ConvertFrom-Json
  Step 'installed_build_selftest' ($p.ExitCode -eq 0 -and $self.pass) @{ exit = $p.ExitCode; checks = @($self.checks.PSObject.Properties).Count }
  # normal start → running in tray → stop through uninstall
  $run = Start-Process "$dir\CHECK-OUT.exe" -PassThru
  Start-Sleep -Seconds 4
  Step 'starts_and_stays_running' (-not $run.HasExited) $null
  & "$dir\uninstall.ps1" -InstallDir $dir -StartMenuDir $menu -RegRoot $reg -SettingsDir (Join-Path $t 'settings') | Out-Null
  Start-Sleep -Milliseconds 500
  Step 'uninstall_stops_process' ($run.HasExited) $null
  Step 'uninstall_removes_files' (-not (Test-Path $dir)) $null
  Step 'uninstall_removes_shortcut' (-not (Test-Path $menu)) $null
  Step 'uninstall_removes_registry' (-not (Test-Path "$reg\Uninstall\CHECK-OUT") -and $null -eq (Get-ItemProperty "$reg\Run" -Name 'CHECK-OUT' -ErrorAction SilentlyContinue)) $null
} catch { Step 'exception' $false $_.ToString() }
finally {
  if (Test-Path $reg) { Remove-Item $reg -Recurse -Force }
  Get-ChildItem $t -ErrorAction SilentlyContinue | Out-Null
}
$res.pass = -not ($res.steps.Values | Where-Object { -not $_.pass })
$res | ConvertTo-Json -Depth 6 | Set-Content -Path $Report -Encoding utf8
$res.steps.GetEnumerator() | ForEach-Object { "{0} {1}" -f ($(if ($_.Value.pass) { 'PASS' } else { 'FAIL' })), $_.Key }
if (-not $res.pass) { exit 1 }
