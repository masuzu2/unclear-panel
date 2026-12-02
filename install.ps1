# unclear panel — install into Premiere Pro (CEP)
# Usage: powershell -ExecutionPolicy Bypass -File install.ps1

$src = Split-Path -Parent $MyInvocation.MyCommand.Path
$dest = Join-Path $env:APPDATA "Adobe\CEP\extensions\unclear-panel"

Write-Host "Installing unclear panel: $src -> $dest"
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Copy-Item -Path (Join-Path $src "*") -Destination $dest -Recurse -Force -Exclude "install.ps1",".git*","test","node_modules"

# Enable PlayerDebugMode for CEP 9-12 (unsigned panels)
foreach ($v in @("9","10","11","12")) {
    $key = "HKCU:\Software\Adobe\CSXS.$v"
    if (-not (Test-Path $key)) { New-Item -ItemType Directory -Force -Path $key | Out-Null }
    Set-ItemProperty -Path $key -Name PlayerDebugMode -Value "1" -Type String
    Write-Host "PlayerDebugMode=1 set for CSXS.$v"
}

Write-Host ""
Write-Host "Done. Open Premiere Pro -> Window -> Extensions -> unclear"
