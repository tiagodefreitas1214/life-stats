# Life Stats - check that lifestats-server.exe runs on its own, with no installed Python at all.
#
#     powershell -ExecutionPolicy Bypass -File tools\smoke-server-exe.ps1 [-Exe dist\lifestats-server.exe]
#
# Windows 11 Home has no Sandbox, so this gets as close as it can on this PC, and goes further than just
# taking Python off PATH. It copies the exe to a new temporary folder and runs it from there:
#   - with PATH cut down to Windows' own folders and every PYTHON* variable removed;
#   - on a temporary data folder and a port the system picks, so no real data is ever touched;
# and checks:
#   1. it writes its port file, and /api/health and the page answer;
#   2. the Python it runs is the one inside the exe: no loaded module comes from an installed Python;
#   3. /api/shutdown stops it with exit code 0, both of its processes end, and the port file is removed;
#   4. started with --parent-pid, it stops by itself when that process is killed.
# Exits with 1 on the first check that fails.

param([string]$Exe = (Join-Path $PSScriptRoot '..\dist\lifestats-server.exe'))

$ErrorActionPreference = 'Stop'
$Exe = (Resolve-Path $Exe).Path
$work = Join-Path ([IO.Path]::GetTempPath()) ("life-stats-smoke-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $work | Out-Null
$copy = Join-Path $work 'lifestats-server.exe'
Copy-Item $Exe $copy
$pythonDirs = @("$env:LOCALAPPDATA\Programs\Python", "$env:ProgramFiles\Python", "${env:ProgramFiles(x86)}\Python",
                "$env:SystemDrive\hostedtoolcache", "$env:RUNNER_TOOL_CACHE") | Where-Object { $_ }
$failed = $false

function Write-Check([string]$name, [bool]$ok, [string]$detail = '') {
    $mark = if ($ok) { 'PASS' } else { 'FAIL' }
    Write-Host ("  {0}  {1}{2}" -f $mark, $name, $(if ($detail) { " - $detail" } else { '' }))
    if (-not $ok) { $script:failed = $true; throw "check failed: $name" }
}

function Start-Server([string]$name, [string[]]$extra) {
    # Starts the copied exe with a stripped environment; returns the process and where its port file goes.
    $data = Join-Path $work "$name-data"
    $portFile = Join-Path $work "$name-run\server.json"
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $copy
    $psi.Arguments = (@('--data', "`"$data`"", '--port', '0', '--port-file', "`"$portFile`"", '--no-browser') + $extra) -join ' '
    $psi.UseShellExecute = $false
    $psi.WorkingDirectory = $work
    foreach ($key in @($psi.EnvironmentVariables.Keys)) {
        if ($key -like 'PYTHON*' -or $key -in 'VIRTUAL_ENV', 'CONDA_PREFIX') { $psi.EnvironmentVariables.Remove($key) }
    }
    $psi.EnvironmentVariables['PATH'] = "$env:SystemRoot\System32;$env:SystemRoot"
    $proc = [System.Diagnostics.Process]::Start($psi)
    $deadline = (Get-Date).AddSeconds(60)
    while (-not (Test-Path $portFile)) {
        if ($proc.HasExited) { Write-Check "$name starts" $false "exited with code $($proc.ExitCode)" }
        if ((Get-Date) -gt $deadline) { $proc.Kill(); Write-Check "$name starts" $false 'no port file after 60 s' }
        Start-Sleep -Milliseconds 100
    }
    $info = Get-Content $portFile -Raw | ConvertFrom-Json
    return @{ Proc = $proc; PortFile = $portFile; Data = $data; Port = [int]$info.port; Pid = [int]$info.pid }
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
    Write-Host "Smoke test of $Exe (copied to $work)"
    $started = Get-Date
    $s = Start-Server 'main' @()
    $base = "http://127.0.0.1:$($s.Port)"
    Write-Check 'writes its port file' ($s.Port -gt 0) ("port {0}, ready after {1:N1} s" -f $s.Port, ((Get-Date) - $started).TotalSeconds)

    $health = Invoke-RestMethod "$base/api/health" -TimeoutSec 10
    Write-Check '/api/health answers' ($health.app -eq 'life-stats' -and $health.ok)
    $page = Invoke-WebRequest "$base/" -UseBasicParsing -TimeoutSec 10
    Write-Check 'the page is served from inside the exe' ($page.StatusCode -eq 200 -and $page.Content -match '<html')
    $font = Invoke-WebRequest "$base/fonts/inter.woff2" -UseBasicParsing -TimeoutSec 10
    Write-Check 'static files are inside the exe' ($font.StatusCode -eq 200 -and $font.RawContentLength -gt 1000)
    Write-Check 'a new data folder is set up' ((Test-Path "$($s.Data)\config.json") -and (Test-Path "$($s.Data)\tracker.db"))

    # The port file names the process that runs the Python code (PyInstaller's one-file exe is two processes).
    $modules = (Get-Process -Id $s.Pid).Modules | ForEach-Object { $_.FileName }
    $pyDll = $modules | Where-Object { (Split-Path $_ -Leaf) -match '^python3\d*\.dll$' } | Select-Object -First 1
    Write-Check 'Python runs from inside the exe' ($pyDll -and $pyDll -like '*\_MEI*') $pyDll
    $outside = $modules | Where-Object { $m = $_; $pythonDirs | Where-Object { $m -like "$_\*" } }
    Write-Check 'no module comes from an installed Python' (-not $outside) ($outside -join ', ')

    Invoke-RestMethod "$base/api/shutdown" -Method Post -ContentType 'application/json' -Body '{}' -TimeoutSec 10 | Out-Null
    $gone = Wait-Gone @($s.Proc.Id, $s.Pid) 15
    Write-Check 'shutdown stops both processes' $gone
    Write-Check 'exit code 0' ($s.Proc.ExitCode -eq 0) "exit code $($s.Proc.ExitCode)"
    Write-Check 'the port file is removed' (-not (Test-Path $s.PortFile))

    # Like the desktop app crashing: the server must notice its parent is gone and stop by itself.
    $parent = Start-Process -FilePath "$env:SystemRoot\System32\cmd.exe" -ArgumentList '/c', 'ping -n 120 127.0.0.1 >nul' -WindowStyle Hidden -PassThru
    $w = Start-Server 'watched' @('--parent-pid', "$($parent.Id)")
    Start-Sleep -Seconds 1
    Write-Check 'keeps running while its parent runs' (-not $w.Proc.HasExited)
    Stop-Process -Id $parent.Id -Force
    Write-Check 'stops when its parent is killed' (Wait-Gone @($w.Proc.Id, $w.Pid) 15)
    Write-Check 'exit code 0 after its parent died' ($w.Proc.ExitCode -eq 0) "exit code $($w.Proc.ExitCode)"

    Write-Host 'All checks passed.'
} catch {
    if (-not $failed) { Write-Host "  FAIL  $($_.Exception.Message)" }
    $failed = $true
} finally {
    Get-Process -Name 'lifestats-server' -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -like "$work\*" } | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 300
    Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
}
if ($failed) { exit 1 }
