# Draws the Backstage icon: a dark B on a bright amber tile, so it stands out on
# a dark taskbar. The dark edge keeps it distinct on a light one.
# Writes desktop\backstage.ico. Run by install.ps1, not by hand.

param([string]$Out = (Join-Path $PSScriptRoot 'backstage.ico'))

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

# Each size is drawn on its own, so the letter stays sharp on the taskbar.
function New-IconImage {
  param([int]$Size)

  $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.ColorTranslator]::FromHtml('#14110e'))

  $edge = [Math]::Max(1, [Math]::Round($Size / 20))
  $tile = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#ffb000'))
  $g.FillRectangle($tile, [int]$edge, [int]$edge, [int]($Size - 2 * $edge), [int]($Size - 2 * $edge))
  $tile.Dispose()

  # The letter as a shape, centred by its own outline rather than the font box.
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $family = New-Object System.Drawing.FontFamily('Georgia')
  $path.AddString('B', $family, [int][System.Drawing.FontStyle]::Bold, [single]100,
    (New-Object System.Drawing.PointF(0, 0)), [System.Drawing.StringFormat]::GenericTypographic)
  $box = $path.GetBounds()
  $scale = [single](0.66 * $Size / $box.Height)
  $move = New-Object System.Drawing.Drawing2D.Matrix
  $move.Translate([single](($Size - $box.Width * $scale) / 2), [single](($Size - $box.Height * $scale) / 2))
  $move.Scale($scale, $scale)
  $move.Translate([single](-$box.X), [single](-$box.Y))
  $path.Transform($move)
  $ink = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#14110e'))
  $g.FillPath($ink, $path)
  $ink.Dispose()
  $path.Dispose()
  $family.Dispose()
  $g.Dispose()

  $memory = New-Object System.IO.MemoryStream
  $bmp.Save($memory, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  return ,$memory.ToArray()
}

# An .ico file is a short table followed by the pictures.
$sizes = 16, 20, 24, 32, 40, 48, 64, 256
$images = @($sizes | ForEach-Object { ,(New-IconImage -Size $_) })

$writer = New-Object System.IO.BinaryWriter([System.IO.File]::Create($Out))
$writer.Write([uint16]0)
$writer.Write([uint16]1)
$writer.Write([uint16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $side = [byte]($sizes[$i] % 256)   # 0 means 256
  $writer.Write($side)
  $writer.Write($side)
  $writer.Write([byte]0)
  $writer.Write([byte]0)
  $writer.Write([uint16]1)
  $writer.Write([uint16]32)
  $writer.Write([uint32]$images[$i].Length)
  $writer.Write([uint32]$offset)
  $offset += $images[$i].Length
}
foreach ($image in $images) { $writer.Write([byte[]]$image) }
$writer.Close()

Write-Host "Icon written to $Out"
