# Life Stats - check the desktop app end to end: it starts its server, shows the page, stays a single
# instance, and leaves nothing running when it is closed or killed.
#
#     powershell -ExecutionPolicy Bypass -File tools\smoke-desktop.ps1 [-NoBuild] [-App path\to\life-stats.exe]
#
# Builds the server exe (tools\build_server.py) and the app (tauri build --no-bundle) unless -NoBuild, then runs
# the app on new temporary data folders (--data), never on your data, and checks:
#   1. its window opens with the app's name as its title; its server answers /api/health and serves the page;
#   2. the server keeps its data in the temporary folder it was given;
#   3. a second launch exits by itself and leaves one app running;
#   4. closing the window ends the app and both server processes within 15 s, and removes the port file;
#   5. started again and killed, the app's server notices and stops by itself.
# Refuses to run while Life Stats is running (a second launch would only focus that one). Exits with 1 on the
# first check that fails.

param(
    [switch]$NoBuild,
    [string]$App
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$desktop = Join-Path $root 'desktop'
if (-not $App) { $App = Join-Path $desktop 'src-tauri\target\release\life-stats.exe' }
$appNames = 'life-stats', 'Life Stats', 'lifestats-server'
$failed = $false

function Write-Check([string]$name, [bool]$ok, [string]$detail = '') {
    $mark = if ($ok) { 'PASS' } else { 'FAIL' }
    Write-Host ("  {0}  {1}{2}" -f $mark, $name, $(if ($detail) { " - $detail" } else { '' }))
    if (-not $ok) { $script:failed = $true; throw "check failed: $name" }
}

function Invoke-Step([string]$what, [scriptblock]$run) {
    Write-Host "> $what"
    & $run
    if ($LASTEXITCODE -ne 0) { throw "$what failed (exit code $LASTEXITCODE)" }
}

$running = Get-Process -Name $appNames -ErrorAction SilentlyContinue
if ($running) {
    Write-Host 'Life Stats is running. Close it first: a second copy would only bring that window to the front.'
    exit 2
}

if (-not $NoBuild) {
    $py = if (Get-Command py -ErrorAction SilentlyContinue) { @('py', '-3.13') } else { @('python') }
    Invoke-Step 'build the server exe' { & $py[0] $py[1..9] (Join-Path $root 'tools\build_server.py') --copy-to (Join-Path $desktop 'src-tauri\binaries') }
    Push-Location $desktop
    try {
        if (-not (Test-Path 'node_modules')) { Invoke-Step 'npm ci' { npm ci } }
        Invoke-Step 'build the app' { npx tauri build --no-bundle }
    } finally { Pop-Location }
}

$App = (Resolve-Path $App).Path
$appDir = Split-Path $App
$work = Join-Path ([IO.Path]::GetTempPath()) ("life-stats-smoke-desktop-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $work | Out-Null

function Get-Servers { Get-Process -Name 'lifestats-server' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq (Join-Path $appDir 'lifestats-server.exe') } }

function Start-App([string]$name) {
    # Starts the app on a data folder of its own; returns the process, its port file, its port and its data.
    $data = Join-Path $work "$name-data"
    $proc = Start-Process -FilePath $App -ArgumentList @('--data', "`"$data`"") -PassThru
    $portFile = Join-Path ([IO.Path]::GetTempPath()) "life-stats\server-$($proc.Id).json"
    $deadline = (Get-Date).AddSeconds(60)
    while (-not (Test-Path $portFile)) {
        if ($proc.HasExited) { Write-Check "$name starts" $false "the app exited with code $($proc.ExitCode)" }
        if ((Get-Date) -gt $deadline) { Write-Check "$name starts" $false 'no port file after 60 s' }
        Start-Sleep -Milliseconds 200
    }
    Start-Sleep -Milliseconds 200
    $info = Get-Content $portFile -Raw | ConvertFrom-Json
    return @{ Proc = $proc; PortFile = $portFile; Port = [int]$info.port; Data = $data }
}

function Wait-Gone([int[]]$ids, [int]$seconds) {
    $deadline = (Get-Date).AddSeconds($seconds)
    while ((Get-Date) -lt $deadline) {
        if (-not (Get-Process -Id $ids -ErrorAction SilentlyContinue)) { return $true }
        Start-Sleep -Milliseconds 200
    }
    return $false
}

try {
    Write-Host "Smoke test of $App (data in $work)"
    $a = Start-App 'main'
    $base = "http://127.0.0.1:$($a.Port)"
    $health = Invoke-RestMethod "$base/api/health" -TimeoutSec 10
    Write-Check 'its server answers /api/health' ($health.app -eq 'life-stats' -and $health.ok) "port $($a.Port)"
    $page = Invoke-WebRequest "$base/" -UseBasicParsing -TimeoutSec 10
    Write-Check 'its server serves the page' ($page.StatusCode -eq 200 -and $page.Content -match '<html')
    Write-Check 'the server uses the data folder it was given' ((Test-Path "$($a.Data)\tracker.db") -and (Test-Path "$($a.Data)\config.json"))

    $deadline = (Get-Date).AddSeconds(20)
    do { Start-Sleep -Milliseconds 300; $a.Proc.Refresh() } until ($a.Proc.MainWindowTitle -or (Get-Date) -gt $deadline)
    Write-Check 'the window is titled Life Stats' ($a.Proc.MainWindowTitle -eq 'Life Stats') "'$($a.Proc.MainWindowTitle)'"
    $servers = @(Get-Servers)
    Write-Check 'its server runs next to it' ($servers.Count -ge 1) "$($servers.Count) process(es)"

    $second = Start-Process -FilePath $App -ArgumentList @('--data', "`"$work\second-data`"") -PassThru
    Write-Check 'a second launch exits by itself' ($second.WaitForExit(15000)) "exit code $($second.ExitCode)"
    $apps = @(Get-Process -Name 'life-stats' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $App })
    Write-Check 'one app keeps running' ($apps.Count -eq 1 -and -not $a.Proc.HasExited)
    Write-Check 'the second launch started no server' (-not (Test-Path "$work\second-data"))

    $ids = @($a.Proc.Id) + @($servers | ForEach-Object { $_.Id })
    [void]$a.Proc.CloseMainWindow()
    Write-Check 'closing the window ends the app and its server' (Wait-Gone $ids 15)
    Write-Check 'the port file is removed' (-not (Test-Path $a.PortFile))

    # Like the app crashing: the server must notice that the app is gone and stop by itself.
    $k = Start-App 'killed'
    $ids = @(Get-Servers | ForEach-Object { $_.Id })
    Stop-Process -Id $k.Proc.Id -Force
    Write-Check 'a killed app leaves no server behind' (Wait-Gone $ids 15) "$($ids.Count) server process(es)"

    Write-Host 'All checks passed.'
} catch {
    if (-not $failed) { Write-Host "  FAIL  $($_.Exception.Message)" }
    $failed = $true
} finally {
    Get-Process -Name 'life-stats', 'lifestats-server' -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -and $_.Path.StartsWith($appDir) } | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 500
    Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
}
if ($failed) { exit 1 }
