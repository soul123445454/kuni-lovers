# KUNI.LOVERS — local server + public tunnel keeper
# Starts the shop server and a Cloudflare quick tunnel if they are not running,
# then writes the current public URL to data\public-url.txt

$ErrorActionPreference = "SilentlyContinue"
$root = Split-Path -Parent $PSScriptRoot
$node = Join-Path $root ".tools\node\node.exe"
$cf = Join-Path $root ".tools\cloudflared.exe"
$log = Join-Path $root "data\public.log"
$urlFile = Join-Path $root "data\public-url.txt"

function PortOpen($port) {
  try {
    $client = New-Object Net.Sockets.TcpClient
    $iar = $client.BeginConnect("127.0.0.1", $port, $null, $null)
    if ($iar.AsyncWaitHandle.WaitOne(1000, $false) -and $client.Connected) {
      $client.EndConnect($iar)
      $client.Close()
      return $true
    }
    $client.Close()
    return $false
  } catch { return $false }
}

if (-not (PortOpen 3000)) {
  Start-Process -FilePath $node -ArgumentList "server.js" -WorkingDirectory $root -WindowStyle Hidden
  Start-Sleep -Seconds 3
}

$cfRunning = Get-CimInstance Win32_Process | Where-Object {
  $_.Name -eq "cloudflared.exe" -and $_.CommandLine -like "*tunnel*3000*"
}

if (-not $cfRunning) {
  if (-not (Test-Path (Split-Path $log))) { New-Item -ItemType Directory -Path (Split-Path $log) -Force | Out-Null }
  Start-Process -FilePath $cf -ArgumentList "tunnel --url http://localhost:3000 --no-autoupdate --logfile `"$log`"" -WorkingDirectory $root -WindowStyle Hidden
  Start-Sleep -Seconds 10
}

$match = Select-String -Path $log -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" | Select-Object -Last 1
if ($match) {
  $url = $match.Matches[0].Value
  Set-Content -Path $urlFile -Value $url -Encoding utf8
}
