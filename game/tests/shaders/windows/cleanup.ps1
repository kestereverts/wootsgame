# Undo everything setup.ps1 and the matrix run created: the scheduled task, the per-copy GPU
# preferences, processes started from the work directory and the directory itself.
param(
  [Parameter(Mandatory = $true)][string]$Work,
  [Parameter(Mandatory = $true)][string]$Task
)
$ErrorActionPreference = 'Continue'
if ($Task -notmatch '^woots-matrix-[\w-]+$') { throw "Refusing to delete task $Task" }
$full = [System.IO.Path]::GetFullPath($Work)
if ($full -notmatch '\\woots-matrix-[\w-]+$') { throw "Refusing to clean $full" }
Unregister-ScheduledTask -TaskName $Task -Confirm:$false -ErrorAction SilentlyContinue
$key = 'HKCU:\Software\Microsoft\DirectX\UserGpuPreferences'
$registry = Join-Path $full 'registry.txt'
if (Test-Path $registry) {
  foreach ($name in Get-Content $registry) {
    if ($name.StartsWith($full, [StringComparison]::OrdinalIgnoreCase)) {
      Remove-ItemProperty -Path $key -Name $name -ErrorAction SilentlyContinue
    }
  }
}
for ($i = 0; $i -lt 10; $i++) {
  $owned = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($full, [StringComparison]::OrdinalIgnoreCase) })
  if (-not $owned.Count) { break }
  $owned | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 1
}
Remove-Item -Recurse -Force -Path $full -ErrorAction SilentlyContinue
$left = @(Get-ItemProperty -Path $key -ErrorAction SilentlyContinue).PSObject.Properties | Where-Object { $_.Name -like "*woots-matrix*" }
[ordered]@{ removed = -not (Test-Path $full); taskRemoved = -not (Get-ScheduledTask -TaskName $Task -ErrorAction SilentlyContinue); preferencesLeft = @($left).Count } | ConvertTo-Json -Compress
