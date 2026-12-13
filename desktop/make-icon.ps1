# Draws the Backstage icon: a gold B on a dark tile.
# Writes desktop\backstage.ico. Run by install.ps1, not by hand.

param([string]$Out = (Join-Path $PSScriptRoot 'backstage.ico'))

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$size = 256
$bmp = New-Object System.Drawing.Bitmap($size, $size)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAlias

$g.Clear([System.Drawing.ColorTranslator]::FromHtml('#14110e'))

# A thin gold rule near the bottom, so the tile reads as a mark, not a letter alone.
$pen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml('#8c6f3f'), 6)
$g.DrawLine($pen, 52, 208, 204, 208)
$pen.Dispose()

$font = New-Object System.Drawing.Font('Georgia', 132, [System.Drawing.FontStyle]::Italic)
$brush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#d9b46a'))
$box = [System.Drawing.RectangleF]::new(0, 0, [single]$size, [single]($size - 14))
$format = New-Object System.Drawing.StringFormat
$format.Alignment = [System.Drawing.StringAlignment]::Center
$format.LineAlignment = [System.Drawing.StringAlignment]::Center
$g.DrawString('B', $font, $brush, $box, $format)
$g.Dispose()

$icon = [System.Drawing.Icon]::FromHandle($bmp.GetHicon())
$stream = [System.IO.File]::Create($Out)
$icon.Save($stream)
$stream.Close()
$icon.Dispose()
$bmp.Dispose()

Write-Host "Icon written to $Out"
