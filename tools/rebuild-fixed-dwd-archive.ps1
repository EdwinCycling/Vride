param([string]$SourceDirectory = 'dwd-source', [string]$Destination = 'assets/weather-public')
$ErrorActionPreference='Stop'
$stations=@('15000','01443','01550')
$base='https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/hourly/'
foreach($id in $stations){
  $rows=[Collections.Generic.SortedDictionary[string,string[]]]::new([StringComparer]::Ordinal)
  $sources=@(); $metadata=$null
  foreach($cfg in @(@('TU','air_temperature','QN_9'),@('FF','wind','QN_3'),@('RR','precipitation','QN_8'))){
    $f=@(Get-ChildItem -LiteralPath $SourceDirectory -Filter "stundenwerte_$($cfg[0])_${id}_*_hist.zip"); if($f.Count -ne 1){throw 'Expected one fixed historical archive'}
    $file=$f[0];$z=[IO.Compression.ZipFile]::OpenRead($file.FullName)
    try{
      $geo=$z.Entries|Where-Object Name -Match 'Geographie';$r=[IO.StreamReader]::new($geo.Open());try{$m=($r.ReadToEnd() -split '\r?\n'|Where-Object {$_.Trim()}|Select-Object -Last 1).Split(';').Trim()}finally{$r.Dispose()}
      if($m[5] -or $m[4] -gt '20110101' -or [int]$m[0] -ne [int]$id){throw 'Station location not valid across fixed period'}
      $geoText=$m[1..6] -join ';';if($metadata -and $metadata -ne $geoText){throw 'Station location mismatch across products'};$metadata=$geoText
      $geoName=$geo.Name
      $e=$z.Entries|Where-Object Name -Match '^produkt';$r=[IO.StreamReader]::new($e.Open());try{
        $header=$r.ReadLine().Split(';').Trim();if($header[0] -ne 'STATIONS_ID' -or $header[1] -ne 'MESS_DATUM' -or $header[2] -ne $cfg[2]){throw 'Wrong source header'}
        $q=@{};$seen=[Collections.Generic.HashSet[string]]::new();while(($line=$r.ReadLine()) -ne $null){$c=$line.Split(';').Trim();$dt=$c[1];if($dt -lt '2011010100' -or $dt -gt '2025123123'){continue};if([int]$c[0] -ne [int]$id -or $dt -notmatch '^\d{10}$' -or $c[-1] -ne 'eor' -or !$seen.Add($dt)){throw 'Invalid or duplicate observation'}
          $q[$c[2]]=1+[int]$q[$c[2]];if(!$rows.ContainsKey($dt)){$rows[$dt]=[string[]]@('','','','','','','')};$a=$rows[$dt]
          switch($cfg[0]){'TU'{$a[0]=$c[2];$a[1]=$c[3]} 'FF'{$a[2]=$c[2];$a[3]=$c[3];$a[4]=$c[4]} 'RR'{$a[5]=$c[2];$a[6]=$c[3]}}
        }
      }finally{$r.Dispose()}
      $sources+=@{product=$cfg[0];url=$base+$cfg[1]+'/historical/'+$file.Name;sha256=(Get-FileHash $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant();geographyEntry=$geoName;sourceRows=$seen.Count;qualityCounts=$q}
    }finally{$z.Dispose()}
  }
  $m=$metadata.Split(';');$lines=[Text.StringBuilder]::new();[void]$lines.Append("STATION,UTC,QN_T,T,QN_W,F,D,QN_R,R1`n");$first=$null;$last=$null
  foreach($row in $rows.GetEnumerator()){if(!$first){$first=$row.Key};$last=$row.Key;[void]$lines.Append($id+','+$row.Key+','+($row.Value -join ',')+"`n")};$plain=[Text.Encoding]::UTF8.GetBytes($lines.ToString());$asset="dwd-$id-2011-2025.csv.gz";$dest=Join-Path (Resolve-Path $Destination).Path $asset
  $stream=[IO.File]::Create($dest);try{$gz=[IO.Compression.GZipStream]::new($stream,[IO.Compression.CompressionLevel]::Optimal);try{$gz.Write($plain,0,$plain.Length)}finally{$gz.Dispose()}}finally{$stream.Dispose()}
  $day={param($s) $s.Substring(0,4)+'-'+$s.Substring(4,2)+'-'+$s.Substring(6,2)}; $start=&$day $first;$end=&$day $last;$sha=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($plain)).ToLowerInvariant()
  $manifest=[ordered]@{provider='DWD';license='CC-BY-4.0';datasetQuality='validated';station=[ordered]@{provider='DWD';stationId=$id;stationName=$m[5];latitude=[double]$m[1];longitude=[double]$m[2];elevationM=[double]$m[0];coverageStart=$start+'T00:00:00Z';coverageEndExclusive='2026-01-01T00:00:00Z'};asset=$asset;sha256=(Get-FileHash $dest -Algorithm SHA256).Hash.ToLowerInvariant();plainSha256=$sha;compressedBytes=(Get-Item $dest).Length;plainBytes=$plain.Length;rowCount=$rows.Count;firstDay=$start;lastDay=$end;sources=$sources}
  $manifest|ConvertTo-Json -Depth 10 | Set-Content -Encoding utf8 (Join-Path $Destination ($asset.Replace('.csv.gz','.json')));Write-Output "$id $start to ${end}: $($rows.Count) $($manifest.compressedBytes) bytes"
}
