# Life Stats - draw the Windows icon (.ico) from the same numbers as web\public\icon.svg.
#
#     powershell -ExecutionPolicy Bypass -File tools\draw-icon.ps1
#
# Writes web\public\icon.ico (the page's icon and the server exe's) and the app's desktop\src-tauri\icons\icon.ico
# (the window, the installer and the shortcuts): the same file, so a test can check they agree. The PNG icons of
# the app come from icon.svg itself:  cd desktop; npx tauri icon ..\web\public\icon.svg -o src-tauri\icons
# (then run this script again, as that command also writes an icon.ico of its own).
#
# The drawing: the Notebook line (a line of days rising across graph paper to today's dot) on a deep green rounded
# square, on a 64 x 64 grid, at four sizes packed as PNGs in one .ico. Small sizes get no grid and lines never
# thinner than 1.4 px, so the icon still reads at 16 px. (Until 0.1.0 the old shortcut script drew it.)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Add-Type -AssemblyName System.Drawing

function New-IconPng([int]$size) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.Clear([System.Drawing.Color]::Transparent)
    $k = $size / 64.0

    $r = 15 * $k; $d = 2 * $r; $s = $size - 0.5
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddArc(0, 0, $d, $d, 180, 90)
    $path.AddArc($s - $d, 0, $d, $d, 270, 90)
    $path.AddArc($s - $d, $s - $d, $d, $d, 0, 90)
    $path.AddArc(0, $s - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    $fill = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(0x18, 0x3a, 0x37))
    $g.FillPath($fill, $path)

    # Graph paper: faint white lines every 12 units, only where the icon is big enough to show them.
    if ($size -ge 48) {
        $grid = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(36, 255, 255, 255)), ([single][Math]::Max(1.0, $k))
        foreach ($c in 16, 28, 40, 52) {
            $g.DrawLine($grid, [single]($c * $k), [single](8 * $k), [single]($c * $k), [single](56 * $k))
            $g.DrawLine($grid, [single](8 * $k), [single]($c * $k), [single](56 * $k), [single]($c * $k))
        }
    }

    # The line of days, in white; never thinner than 1.4 px, so it still reads at 16 px.
    $xy = 12, 44, 20, 38, 27, 41, 34, 29, 41, 33, 50, 20
    $points = for ($i = 0; $i -lt $xy.Count; $i += 2) { New-Object System.Drawing.PointF ([single]($xy[$i] * $k)), ([single]($xy[$i + 1] * $k)) }
    $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::White), ([single][Math]::Max(3.6 * $k, 1.4))
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $g.DrawLines($pen, [System.Drawing.PointF[]]$points)

    # Today's dot, in amber.
    $dot = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(0xf5, 0xb0, 0x41))
    $dr = [Math]::Max(5 * $k, 1.6)
    $g.FillEllipse($dot, [single](50 * $k - $dr), [single](20 * $k - $dr), [single](2 * $dr), [single](2 * $dr))

    $g.Dispose()
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    return , $ms.ToArray()
}

$sizes = 16, 32, 48, 256
$pngs = @()
foreach ($size in $sizes) { $pngs += , (New-IconPng $size) }

$out = New-Object System.IO.MemoryStream
$w = New-Object System.IO.BinaryWriter $out
$w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$sizes.Count)      # ICONDIR
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {                                       # ICONDIRENTRY x n
    $dim = if ($sizes[$i] -ge 256) { 0 } else { $sizes[$i] }
    $w.Write([byte]$dim); $w.Write([byte]$dim); $w.Write([byte]0); $w.Write([byte]0)
    $w.Write([uint16]1); $w.Write([uint16]32)
    $w.Write([uint32]$pngs[$i].Length); $w.Write([uint32]$offset)
    $offset += $pngs[$i].Length
}
foreach ($png in $pngs) { $w.Write([byte[]]$png) }
$w.Flush()

foreach ($target in 'web\public\icon.ico', 'desktop\src-tauri\icons\icon.ico') {
    [System.IO.File]::WriteAllBytes((Join-Path $root $target), $out.ToArray())
    Write-Host "Drew $target"
}

# Windows keeps icons in a cache: ask it to look again, so shortcuts show the icon just drawn.
$ie4uinit = Join-Path $env:WINDIR 'System32\ie4uinit.exe'
if (Test-Path $ie4uinit) { & $ie4uinit -show }
