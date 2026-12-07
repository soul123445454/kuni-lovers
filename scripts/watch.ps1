# Keeps the shop server and public tunnel alive. Started at logon by KuniShop.vbs.
$ErrorActionPreference = "SilentlyContinue"
$here = Split-Path -Parent $PSScriptRoot
$serve = Join-Path $PSScriptRoot "serve.ps1"

while ($true) {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $serve
  Start-Sleep -Seconds 120
}
