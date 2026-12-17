# Prepare an isolated browser copy for one matrix cell and record what to undo.
# The copy gets its own per-application GPU preference (1 = power saving, 2 = high performance).
# Existing preferences for the installed browsers are never changed.
param(
  [Parameter(Mandatory = $true)][string]$Work,
  [Parameter(Mandatory = $true)][ValidateSet('firefox', 'chrome')][string]$Browser,
  [Parameter(Mandatory = $true)][ValidateSet('intel', 'nvidia')][string]$Gpu
)
$ErrorActionPreference = 'Stop'
$source = if ($Browser -eq 'firefox') { 'C:\Program Files\Mozilla Firefox' } else { 'C:\Program Files\Google\Chrome\Application' }
$exeName = if ($Browser -eq 'firefox') { 'firefox.exe' } else { 'chrome.exe' }
$copy = Join-Path $Work "$Browser-$Gpu"
if (-not (Test-Path $copy)) { Copy-Item -Recurse -Path $source -Destination $copy }
$exe = Join-Path $copy $exeName
$key = 'HKCU:\Software\Microsoft\DirectX\UserGpuPreferences'
if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
$preference = if ($Gpu -eq 'intel') { 1 } else { 2 }
Set-ItemProperty -Path $key -Name $exe -Value "GpuPreference=$preference;"
Add-Content -Path (Join-Path $Work 'registry.txt') -Value $exe
Write-Output $exe
