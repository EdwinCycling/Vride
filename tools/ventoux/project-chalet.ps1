param([string]$Source,[string]$Destination)
Add-Type -AssemblyName System.Drawing
# Reproject the four corners of the visible upper facade. The original photo
# remains outside the public build. The generated texture contains no people.
$inputImage=[Drawing.Bitmap]::new($Source)
if($inputImage.Width -ne 1000 -or $inputImage.Height -ne 563) {
  $inputImage.Dispose()
  throw 'Expected the 1000x563 source preview recorded in facades/sources.json.'
}
$outputImage=[Drawing.Bitmap]::new(768,256)
try {
  for($j=0;$j -lt 256;$j++){
    $v=$j/255.0
    for($i=0;$i -lt 768;$i++){
      $u=$i/767.0
      $topX=363+249*$u; $topY=141-38*$u
      $bottomX=369+244*$u; $bottomY=186
      $x=$topX*(1-$v)+$bottomX*$v
      $y=$topY*(1-$v)+$bottomY*$v
      $ix=[int][Math]::Floor($x);$iy=[int][Math]::Floor($y)
      $fx=$x-$ix;$fy=$y-$iy
      $a=$inputImage.GetPixel($ix,$iy);$b=$inputImage.GetPixel($ix+1,$iy)
      $c=$inputImage.GetPixel($ix,$iy+1);$d=$inputImage.GetPixel($ix+1,$iy+1)
      $red=[int]($a.R*(1-$fx)*(1-$fy)+$b.R*$fx*(1-$fy)+$c.R*(1-$fx)*$fy+$d.R*$fx*$fy)
      $green=[int]($a.G*(1-$fx)*(1-$fy)+$b.G*$fx*(1-$fy)+$c.G*(1-$fx)*$fy+$d.G*$fx*$fy)
      $blue=[int]($a.B*(1-$fx)*(1-$fy)+$b.B*$fx*(1-$fy)+$c.B*(1-$fx)*$fy+$d.B*$fx*$fy)
      $outputImage.SetPixel($i,$j,[Drawing.Color]::FromArgb($red,$green,$blue))
    }
  }
  $outputImage.Save($Destination,[Drawing.Imaging.ImageFormat]::Jpeg)
} finally { $inputImage.Dispose();$outputImage.Dispose() }
