# Life Stats - install test: install, run, uninstall and reinstall the app the way Windows does it, on a
# test-only data folder, and check that the data outlives the uninstall.
#
#     powershell -ExecutionPolicy Bypass -File tools\test-installer.ps1 [-Installer path\to\setup.exe]
#                                       [-DataDir folder] [-AllowReinstall] [-UninstallAtEnd] [-CheckOnly]
#
#   1. silent install (/S): the app's files, its uninstall entry and its Start-menu shortcut are there;
#   2. the installed app starts on the test folder (--data), its server answers, and a fake day and a fake
#      event (dated 2000-01-01) are logged through the API;
#   3. closing the window ends the app and its server;
#   4. silent uninstall: the app, its entry and its shortcut are gone, the test data is still there, and
#      %APPDATA%\LifeStats is exactly as present or absent as before (it is never opened);
#   5. silent reinstall: the app starts on the same folder and the fake day and event are still there;
#   6. it closes again with nothing left running, and the script deletes only its own test folder.
# The app stays installed at the end; -UninstallAtEnd removes it again (as CI does).
#
# It refuses to run, and installs nothing (exit code 2), when:
#   - the test data folder already holds a tracker.db, or is the folder where a real log lives;
#   - Life Stats is running (a second copy would only bring that window to the front);
#   - Life Stats is already installed, unless -AllowReinstall (it would be replaced).
# -CheckOnly runs only these checks. Exits with 1 on the first check that fails.

param(
    [string]$Installer,
    [string]$DataDir,
    [switch]$AllowReinstall,
    [switch]$UninstallAtEnd,
    [switch]$CheckOnly
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$product = 'Life Stats'
$installDir = Join-Path $env:LOCALAPPDATA $product
$appExe = Join-Path $installDir 'life-stats.exe'
$uninstallKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$product"
$startMenuLink = Join-Path ([Environment]::GetFolderPath('Programs')) "$product.lnk"
$realLog = Join-Path $env:APPDATA 'LifeStats'
$marker = 'TEST-DATA-ONLY.txt'
$day = '2000-01-01'
$failed = $false

function Stop-Refusing([string]$why) {
    Write-Host "Not running the install test: $why"
    exit 2
}

function Write-Check([string]$name, [bool]$ok, [string]$detail = '') {
    $mark = if ($ok) { 'PASS' } else { 'FAIL' }
    Write-Host ("  {0}  {1}{2}" -f $mark, $name, $(if ($detail) { " - $detail" } else { '' }))
    if (-not $ok) { $script:failed = $true; throw "check failed: $name" }
}

# ---- Guards first: nothing is installed or written before they pass.
$ownFolder = -not $DataDir
if ($ownFolder) { $DataDir = Join-Path ([IO.Path]::GetTempPath()) ("life-stats-install-test-" + [guid]::NewGuid().ToString('N').Substring(0, 8)) }
$DataDir = [IO.Path]::GetFullPath($DataDir).TrimEnd('\')
foreach ($real in @($realLog, (Join-Path $root 'data'))) {
    if ($DataDir -ieq [IO.Path]::GetFullPath($real).TrimEnd('\')) { Stop-Refusing "$DataDir is where a real log lives." }
}
if (Test-Path (Join-Path $DataDir 'tracker.db')) { Stop-Refusing "$DataDir already holds a tracker.db, so it may be real data." }
if (Get-Process -Name 'life-stats', 'lifestats-server' -ErrorAction SilentlyContinue) { Stop-Refusing 'Life Stats is running. Close it first.' }
if (((Test-Path $uninstallKey) -or (Test-Path $appExe)) -and -not $AllowReinstall) {
    Stop-Refusing "Life Stats is already installed in $installDir. It would be replaced; run with -AllowReinstall if that is fine (your data in $realLog is never touched)."
}
if ($CheckOnly) { Write-Host 'The install test can run.'; exit 0 }

if (-not $Installer) {
    $Installer = Get-ChildItem (Join-Path $root 'desktop\src-tauri\target\release\bundle\nsis\*_x64-setup.exe') -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
    if (-not $Installer) { Stop-Refusing 'no installer found: build one with "npm run build" in desktop\ or give -Installer.' }
}
$Installer = (Resolve-Path $Installer).Path

function Get-AppProcesses { Get-Process -Name 'life-stats', 'lifestats-server' -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($installDir) } }

function Wait-Until([scriptblock]$test, [int]$seconds) {
    $deadline = (Get-Date).AddSeconds($seconds)
    while ((Get-Date) -lt $deadline) { if (& $test) { return $true }; Start-Sleep -Milliseconds 250 }
    return [bool](& $test)
}

function Install-App([string]$what) {
    $p = Start-Process -FilePath $Installer -ArgumentList '/S' -Wait -PassThru
    Write-Check "$what exits cleanly" ($p.ExitCode -eq 0) "exit code $($p.ExitCode)"
    Write-Check "$what puts the app and its server in place" ((Test-Path $appExe) -and (Test-Path (Join-Path $installDir 'lifestats-server.exe')))
    Write-Check "$what registers an uninstall entry" (Test-Path $uninstallKey)
    $target = if (Test-Path $startMenuLink) { (New-Object -ComObject WScript.Shell).CreateShortcut($startMenuLink).TargetPath } else { '' }
    Write-Check "$what adds the Start-menu shortcut" ($target -ieq $appExe) $target
}

function Start-App([string]$what) {
    $p = Start-Process -FilePath $appExe -ArgumentList @('--data', "`"$DataDir`"") -PassThru
    $portFile = Join-Path ([IO.Path]::GetTempPath()) "life-stats\server-$($p.Id).json"
    Write-Check "$what starts its server" (Wait-Until { Test-Path $portFile } 60)
    Start-Sleep -Milliseconds 200
    $port = [int](Get-Content $portFile -Raw | ConvertFrom-Json).port
    $health = Invoke-RestMethod "http://127.0.0.1:$port/api/health" -TimeoutSec 10
    Write-Check "$what answers /api/health" ($health.app -eq 'life-stats' -and $health.ok) "port $port"
    Write-Check "$what keeps its data in the test folder" (Test-Path (Join-Path $DataDir 'tracker.db'))
    return @{ Proc = $p; Base = "http://127.0.0.1:$port"; PortFile = $portFile }
}

function Close-App($app, [string]$what) {
    Wait-Until { $app.Proc.Refresh(); [bool]$app.Proc.MainWindowHandle } 15 | Out-Null
    [void]$app.Proc.CloseMainWindow()
    Write-Check "$what leaves nothing running" (Wait-Until { -not (Get-AppProcesses) } 20)
    Write-Check "$what removes its port file" (-not (Test-Path $app.PortFile))
}

$appdataBefore = Test-Path $realLog
try {
    Write-Host "Install test of $Installer (test data in $DataDir)"
    New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
    Set-Content -Path (Join-Path $DataDir $marker) -Value 'Made by tools\test-installer.ps1: test data only, safe to delete.'

    Install-App 'the install'
    $app = Start-App 'the installed app'
    $config = Invoke-RestMethod "$($app.Base)/api/config"
    $values = @{}; foreach ($m in $config.metrics) { $values[$m.key] = $null }
    $body = @{ values = $values } | ConvertTo-Json -Depth 5 -Compress
    $saved = Invoke-RestMethod "$($app.Base)/api/entries/$day" -Method Put -ContentType 'application/json' -Body $body
    Write-Check 'a fake day is logged' ($saved.day -eq $day)
    $eventBody = @{ day = $day; title = 'Install test'; text = 'Made by tools\test-installer.ps1'; tags = @() } | ConvertTo-Json -Compress
    $made = Invoke-RestMethod "$($app.Base)/api/events" -Method Post -ContentType 'application/json' -Body $eventBody
    Write-Check 'a fake event is logged' ($made.title -eq 'Install test')
    Close-App $app 'closing the app'

    $u = Start-Process -FilePath (Join-Path $installDir 'uninstall.exe') -ArgumentList '/S' -Wait -PassThru
    Write-Check 'the uninstall starts' ($u.ExitCode -eq 0) "exit code $($u.ExitCode)"
    # The uninstaller copies itself to %TEMP% and finishes from there, so wait for its work to show.
    Write-Check 'the uninstall removes the app' (Wait-Until { -not (Test-Path $appExe) -and -not (Test-Path $uninstallKey) } 60)
    Write-Check 'the uninstall removes the Start-menu shortcut' (-not (Test-Path $startMenuLink))
    Write-Check 'the uninstall keeps the data' ((Test-Path (Join-Path $DataDir 'tracker.db')) -and (Test-Path (Join-Path $DataDir 'config.json')))
    Write-Check 'the uninstall leaves %APPDATA%\LifeStats as it was' ((Test-Path $realLog) -eq $appdataBefore) "present before: $appdataBefore"

    Install-App 'the reinstall'
    $app = Start-App 'the reinstalled app'
    $back = Invoke-RestMethod "$($app.Base)/api/entries/$day"
    Write-Check 'the fake day is still there' ($back -and $back.day -eq $day)
    $events = Invoke-RestMethod "$($app.Base)/api/events"
    Write-Check 'the fake event is still there' (@($events | Where-Object { $_.title -eq 'Install test' }).Count -eq 1)
    Close-App $app 'closing the reinstalled app'

    if ($UninstallAtEnd) {
        Start-Process -FilePath (Join-Path $installDir 'uninstall.exe') -ArgumentList '/S' -Wait | Out-Null
        Write-Check 'the final uninstall removes the app' (Wait-Until { -not (Test-Path $appExe) } 60)
    }
    Write-Host 'All checks passed.'
} catch {
    if (-not $failed) { Write-Host "  FAIL  $($_.Exception.Message)" }
    $failed = $true
} finally {
    Get-AppProcesses | Stop-Process -Force -ErrorAction SilentlyContinue
    # Only a folder this script made and marked is deleted; one given with -DataDir is left for a look.
    if ($ownFolder -and (Test-Path (Join-Path $DataDir $marker))) {
        Start-Sleep -Milliseconds 500
        Remove-Item -Recurse -Force $DataDir -ErrorAction SilentlyContinue
    }
}
if ($failed) { exit 1 }
