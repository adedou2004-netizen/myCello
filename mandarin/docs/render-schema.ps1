param(
    [string]$Source = (Join-Path $PSScriptRoot 'schema-diagram.json'),
    [string]$Output = (Join-Path $PSScriptRoot 'schema.png')
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$model = Get-Content -LiteralPath $Source -Raw -Encoding UTF8 | ConvertFrom-Json
$width = 6400
$height = 4220
$bitmap = [Drawing.Bitmap]::new($width, $height)
$graphics = [Drawing.Graphics]::FromImage($bitmap)
$graphics.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$graphics.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.Clear([Drawing.Color]::FromArgb(239, 244, 248))
$format = [Drawing.StringFormat]::GenericTypographic
$format.FormatFlags = $format.FormatFlags -bor [Drawing.StringFormatFlags]::NoWrap

function New-Font([string]$Family, [int]$Pixels, [bool]$Bold = $false) {
    $style = [Drawing.FontStyle]::Regular
    if ($Bold) { $style = [Drawing.FontStyle]::Bold }
    [Drawing.Font]::new($Family, $Pixels, $style, [Drawing.GraphicsUnit]::Pixel)
}
function Put-Text($Value, $Font, $Color, $X, $Y, $MaxWidth) {
    $label = [string]$Value
    $length = $graphics.MeasureString($label, $Font, [Drawing.PointF]::Empty, $format).Width
    if ($length -gt $MaxWidth -or ($X + $length) -gt $width -or ($Y + $Font.Height) -gt $height) {
        throw "Diagram text out of bounds at ($X, $Y): $label"
    }
    $brush = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($Color))
    try { $graphics.DrawString($label, $Font, $brush, [Drawing.PointF]::new($X, $Y), $format) }
    finally { $brush.Dispose() }
}
function Paint-Rect($Color, $X, $Y, $W, $H) {
    $brush = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($Color))
    try { $graphics.FillRectangle($brush, $X, $Y, $W, $H) }
    finally { $brush.Dispose() }
}

$title = New-Font 'Segoe UI' 94 $true
$groupFont = New-Font 'Segoe UI' 62 $true
$tableFont = New-Font 'Consolas' 41 $true
$lineFont = New-Font 'Consolas' 33
$refFont = New-Font 'Consolas' 23
$noteFont = New-Font 'Segoe UI' 37
$smallFont = New-Font 'Segoe UI' 29
$ink = '#15263E'
$muted = '#425A73'
$cardWidth = 1510
$groupColors = @('#17518A','#006759','#744821','#673C63')
$groups = @('Dictionary','Publishing','Legacy vocabulary','Legacy activity')

try {
    Paint-Rect '#112C48' 0 0 $width 395
    Put-Text 'myCello Mandarin' $noteFont '#8EDCCE' 84 48 1550
    Put-Text 'Production database schema' $title '#FFFFFF' 80 96 2800
    Put-Text ($model.stage + '  |  verified ' + $model.verification) $noteFont '#DAE9F6' 84 224 5850
    Put-Text $model.revision $smallFont '#DAE9F6' 84 278 5850
    Put-Text 'PostgreSQL tables and physical keys' $groupFont $ink 84 436 3100
    Put-Text 'PK = primary key    FK -> = physical reference    ? = nullable    FK cardinality = target per child / children per target' $noteFont $muted 86 519 6100

    for ($g = 0; $g -lt $groups.Count; $g++) {
        $x = 84 + 1566 * $g
        $y = 610
        $color = $groupColors[$g]
        Put-Text $groups[$g] $groupFont $color $x $y $cardWidth
        $y += 92
        foreach ($table in ($model.tables | Where-Object group -eq $groups[$g])) {
            $cardHeight = 92 + 40 * $table.fields.Count
            if ($y + $cardHeight -gt 3290) { throw "Table group is too tall: $($groups[$g])" }
            Paint-Rect '#FFFFFF' $x $y $cardWidth $cardHeight
            Paint-Rect $color $x $y 9 $cardHeight
            Put-Text $table.name $tableFont $color ($x + 24) ($y + 16) 1150
            $rowLabel = if ($table.rows -eq 1) { '1 row' } else { "$($table.rows) rows" }
            Put-Text $rowLabel $smallFont $muted ($x + 1250) ($y + 21) 245
            $lineY = $y + 70
            foreach ($field in $table.fields) {
                $mark = [string]$field.mark
                $type = [string]$field.type
                if ($field.nullable) { $type += '?' }
                Put-Text $mark $refFont $color ($x + 24) ($lineY + 4) 88
                Put-Text $field.field $lineFont $ink ($x + 116) $lineY 586
                Put-Text $type $lineFont $muted ($x + 707) $lineY 250
                if ($field.ref) {
                    $reference = "-> $($field.ref) [$($field.cardinality)]"
                    Put-Text $reference $refFont $color ($x + 965) ($lineY + 4) 529
                }
                $lineY += 40
            }
            $y += $cardHeight + 28
        }
    }

    Paint-Rect '#DDE8F1' 0 3300 $width 920
    Put-Text 'Shared services, object storage and browser data' $groupFont $ink 84 3350 6000
    for ($i = 0; $i -lt $model.bands.Count; $i++) {
        $band = $model.bands[$i]
        $x = 84 + 2095 * $i
        Paint-Rect '#FFFFFF' $x 3470 2040 570
        Put-Text $band.title $tableFont '#006759' ($x + 28) 3504 1970
        $y = 3594
        foreach ($line in $band.lines) {
            Put-Text $line $smallFont $ink ($x + 28) $y 1950
            $y += 71
        }
    }
    Put-Text 'Dashed arrows identify application or object-path references. See schema.md for exact policies, grants and scope.' $noteFont $muted 86 4110 6100
    $bitmap.Save([IO.Path]::GetFullPath($Output), [Drawing.Imaging.ImageFormat]::Png)
}
finally {
    foreach ($font in @($title, $groupFont, $tableFont, $lineFont, $refFont, $noteFont, $smallFont)) { $font.Dispose() }
    $graphics.Dispose()
    $bitmap.Dispose()
}
