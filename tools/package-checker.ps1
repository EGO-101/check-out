$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$stage = Join-Path ([IO.Path]::GetTempPath()) ('CHECK-OUT-v1-' + [guid]::NewGuid().ToString('N'))

Push-Location -LiteralPath $project
try {
    node tools/build.mjs --checker
    if ($LASTEXITCODE -ne 0) { throw 'CHECK-OUT build muvaffaqiyatsiz.' }
    New-Item -ItemType Directory -Path $stage -Force | Out-Null
    Copy-Item -LiteralPath 'dist/checker' -Destination (Join-Path $stage 'site') -Recurse
    Copy-Item -LiteralPath 'tools/preview-checker.mjs', 'tools/TELEFONDA-OCHISH.cmd', 'apps/checker/README.md' -Destination $stage
    New-Item -ItemType Directory -Path 'release' -Force | Out-Null
    $zip = Join-Path $project 'release/CHECK-OUT-v1.zip'
    Compress-Archive -LiteralPath (Get-ChildItem -LiteralPath $stage).FullName -DestinationPath $zip -Force
    Get-Item -LiteralPath $zip | Select-Object FullName,Length
} finally {
    Pop-Location
    if ((Test-Path -LiteralPath $stage) -and (Split-Path -Parent (Resolve-Path -LiteralPath $stage).Path) -eq [IO.Path]::GetTempPath().TrimEnd('\')) {
        Remove-Item -LiteralPath $stage -Recurse -Force
    }
}
