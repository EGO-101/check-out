param(
    [Parameter(Mandatory)] [string] $JavaHome,
    [Parameter(Mandatory)] [string] $PlatformJar,
    [Parameter(Mandatory)] [string] $BuildTools,
    [string] $EcjJar
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$project = Split-Path -Parent $PSScriptRoot
$work = Join-Path ([System.IO.Path]::GetTempPath()) ('checkout-apk-' + [guid]::NewGuid().ToString())
$keystoreDir = Join-Path $env:LOCALAPPDATA 'CHECK-OUT'
$keystore = Join-Path $keystoreDir 'android-test.p12'
$java = Join-Path $JavaHome 'bin/java.exe'
$classes = Join-Path $work 'classes'
$dex = Join-Path $work 'dex'
$assets = Join-Path $work 'assets'
$manifest = Join-Path $PSScriptRoot 'AndroidManifest.xml'
$sources = @(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'src') -Recurse -Filter *.java | ForEach-Object FullName)
New-Item -ItemType Directory -Force $classes,$dex,$assets,$keystoreDir | Out-Null
Push-Location -LiteralPath $project
try {
    if (!(Test-Path 'dist/web/vendor/lang/uzb.traineddata.gz') -or !(Test-Path 'dist/extension/icons/128.png')) {
        node tools/build.mjs
    }
    Copy-Item -Path 'android/web/*' -Destination $assets
    Copy-Item -LiteralPath 'dist/web/packages','dist/web/vendor' -Destination $assets -Recurse
    if ($EcjJar) {
        & $java -jar $EcjJar -proc:none -encoding UTF-8 -source 8 -target 8 -cp $PlatformJar -d $classes @sources
    } else {
        & (Join-Path $JavaHome 'bin/javac.exe') --release 8 -encoding UTF-8 -cp $PlatformJar -d $classes @sources
    }
    $classFiles = @(Get-ChildItem -LiteralPath $classes -Recurse -Filter *.class | ForEach-Object FullName)
    & $java -cp (Join-Path $BuildTools 'lib/d8.jar') com.android.tools.r8.D8 --min-api 26 --lib $PlatformJar --output $dex @classFiles
    $drawable = Join-Path $work 'res/drawable-nodpi'
    New-Item -ItemType Directory -Force $drawable | Out-Null
    Copy-Item -LiteralPath 'dist/extension/icons/128.png' -Destination (Join-Path $drawable 'checkout_icon.png')
    $compiledResources = Join-Path $work 'resources.zip'
    & (Join-Path $BuildTools 'aapt2.exe') compile --dir (Join-Path $work 'res') -o $compiledResources
    $unsigned = Join-Path $work 'unsigned.apk'
    & (Join-Path $BuildTools 'aapt2.exe') link -o $unsigned -I $PlatformJar --manifest $manifest -A $assets $compiledResources
    Push-Location -LiteralPath $dex
    try { & (Join-Path $BuildTools 'aapt.exe') add $unsigned classes.dex }
    finally { Pop-Location }
    $aligned = Join-Path $work 'aligned.apk'
    & (Join-Path $BuildTools 'zipalign.exe') -f 4 $unsigned $aligned
    if (-not (Test-Path -LiteralPath $keystore)) {
        & (Join-Path $JavaHome 'bin/keytool.exe') -genkeypair -storetype PKCS12 -keystore $keystore -storepass android -keypass android -alias checkout-test -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=CHECK-OUT test'
    }
    $release = Join-Path $project 'release/CHECK-OUT-Android.apk'
    & $java -jar (Join-Path $BuildTools 'lib/apksigner.jar') sign --ks $keystore --ks-pass pass:android --key-pass pass:android --ks-key-alias checkout-test --out (Join-Path $work 'signed.apk') $aligned
    & $java -jar (Join-Path $BuildTools 'lib/apksigner.jar') verify --verbose (Join-Path $work 'signed.apk')
    Copy-Item -LiteralPath (Join-Path $work 'signed.apk') -Destination $release -Force
    & (Join-Path $BuildTools 'aapt.exe') dump badging $release | Select-Object -First 8
    Get-Item -LiteralPath $release | Select-Object FullName,Length
} finally { Pop-Location }
