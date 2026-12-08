# Generates placeholder PNG assets for the MSIX package (once).
Add-Type -AssemblyName System.Drawing

if (-not (Test-Path "$PSScriptRoot\Assets")) { New-Item -ItemType Directory -Path "$PSScriptRoot\Assets" -Force | Out-Null }
if (-not (Test-Path "$PSScriptRoot\Images")) { New-Item -ItemType Directory -Path "$PSScriptRoot\Images" -Force | Out-Null }

function New-Img([string]$path, [int]$w, [int]$h, [string]$text) {
    if (Test-Path $path) { return }
    $bmp = New-Object System.Drawing.Bitmap $w, $h
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::FromArgb(255, 33, 38, 49))   # card navy
    $f = New-Object System.Drawing.Font("Segoe UI", 22, [System.Drawing.FontStyle]::Bold)
    $b = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 76, 194, 255))  # accent
    $sf = New-Object System.Drawing.StringFormat
    $sf.Alignment = [System.Drawing.StringAlignment]::Center
    $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
    $g.DrawString($text, $f, $b, [System.Drawing.RectangleF]::new(0, 0, $w, $h), $sf)
    $g.Dispose()
    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
}

New-Img "$PSScriptRoot\Assets\icon.png"       88  88  "CW"
New-Img "$PSScriptRoot\Assets\background.png" 400 200 "Classroom"
New-Img "$PSScriptRoot\Images\StoreIcon.png"  100 100 "CW"
Write-Host "Assets ready."
