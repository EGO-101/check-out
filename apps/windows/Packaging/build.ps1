<#
.SYNOPSIS  Build the CHECK-OUT Windows client: self-contained x64 folder + portable zip (MVP-045).
.EXAMPLE   powershell -ExecutionPolicy Bypass -File apps\windows\Packaging\build.ps1
#>
param([string]$Out = (Join-Path $PSScriptRoot '..\..\..\dist\windows'), [switch]$SkipWeb)
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..\..')
if (-not $SkipWeb) { Push-Location $root; npm run -s build; Pop-Location }
$dotnet = (Get-Command dotnet -ErrorAction SilentlyContinue).Source
if (-not $dotnet) { $dotnet = Join-Path $env:USERPROFILE '.dotnet\dotnet.exe' }
$app = Join-Path $Out 'CHECK-OUT'
if (Test-Path $app) { Remove-Item -Recurse -Force $app }
& $dotnet publish (Join-Path $PSScriptRoot '..\Checkout.Desktop\Checkout.Desktop.csproj') -c Release -r win-x64 --self-contained true `
  -p:PublishReadyToRun=false -p:DebugType=none -p:GenerateDocumentationFile=false -o $app --nologo
if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed ($LASTEXITCODE)" }
Copy-Item (Join-Path $PSScriptRoot 'install.ps1'), (Join-Path $PSScriptRoot 'uninstall.ps1') $app -Force
# portable zip: same files + portable.flag (settings stay next to the exe, nothing in the registry)
$stage = Join-Path $Out 'portable'
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
Copy-Item $app $stage -Recurse
Set-Content -Path (Join-Path $stage 'portable.flag') -Value 'CHECK-OUT portable: settings are kept in .\data' -Encoding utf8
$zip = Join-Path $Out 'CHECK-OUT-windows-x64-portable.zip'
if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip
Remove-Item -Recurse -Force $stage
$hash = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
"{0}  {1}" -f $hash, (Split-Path $zip -Leaf) | Set-Content -Path "$zip.sha256" -Encoding ascii
$size = [math]::Round((Get-Item $zip).Length / 1MB, 1)
Write-Output "CHECK-OUT windows build: $app"
Write-Output "portable zip: $zip ($size MiB, sha256 $hash)"
