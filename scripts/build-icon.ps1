param([Parameter(Mandatory)][string]$Path)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
# Multi-resolution PNG entries in a Windows ICO container.
$sizes = 16,24,32,48,64,128,256
$offset = 6 + $sizes.Count * 16
$writer = [IO.BinaryWriter]::new([IO.File]::Create($Path))
$images = New-Object Collections.ArrayList
try {
  $writer.Write([uint16]0)
  $writer.Write([uint16]1)
  $writer.Write([uint16]$sizes.Count)
  foreach ($size in $sizes) {
    $bitmap = [Drawing.Bitmap]::new($size,$size)
    $g = [Drawing.Graphics]::FromImage($bitmap)
    $g.SmoothingMode = 'AntiAlias'
    $g.ScaleTransform($size / 32.0,$size / 32.0)
    $ink = [Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(35,32,72))
    $g.FillEllipse($ink,0,0,32,32)
    $shape = [Drawing.Drawing2D.GraphicsPath]::new()
    $shape.AddBezier(16,2,18,12,20,14,30,16)
    $shape.AddBezier(30,16,20,18,18,20,16,30)
    $shape.AddBezier(16,30,14,20,12,18,2,16)
    $shape.AddBezier(2,16,12,14,14,12,16,2)
    $brush = [Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Point]::new(7,7),[Drawing.Point]::new(25,25),[Drawing.Color]::FromArgb(78,223,255),[Drawing.Color]::FromArgb(255,143,197))
    $g.FillPath($brush,$shape)
    $stream = [IO.MemoryStream]::new()
    $bitmap.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
    $buffer = $stream.ToArray()
    [void]$images.Add($buffer)
    $writer.Write([byte]($size % 256))
    $writer.Write([byte]($size % 256))
    $writer.Write([uint16]0)
    $writer.Write([uint16]1)
    $writer.Write([uint16]32)
    $writer.Write([uint32]$buffer.Length)
    $writer.Write([uint32]$offset)
    $offset += $buffer.Length
    foreach ($resource in $stream,$shape,$ink,$brush,$g,$bitmap) { $resource.Dispose() }
  }
  foreach ($bytes in $images) { $writer.Write([byte[]]$bytes) }
} finally { $writer.Dispose() }
