# Spike T6: validate Get-StartApps listing + shell:AppsFolder launch on Windows.
# Usage (PowerShell, normal user, no admin):
#   powershell -NoProfile -ExecutionPolicy Bypass -File win-apps.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File win-apps.ps1 -Launch "<AppID1>","<AppID2>"
param(
  [string[]]$Launch = @()
)

$ErrorActionPreference = 'Stop'
$outDir = Join-Path $PSScriptRoot 'spike-output'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$os = Get-CimInstance Win32_OperatingSystem
"OS: $($os.Caption) build $($os.BuildNumber)"
"PowerShell: $($PSVersionTable.PSVersion)"

$elapsed = Measure-Command { $apps = @(Get-StartApps) }
"Get-StartApps: $($apps.Count) apps in $([int]$elapsed.TotalMilliseconds) ms"

$classified = $apps | ForEach-Object {
  $kind =
    if ($_.AppID -match '!') { 'uwp' }
    elseif ($_.AppID -match '\.(exe|lnk|url)$' -or $_.AppID -match '^\{[0-9A-F-]+\}\\') { 'win32-path' }
    else { 'win32-aumid' }
  [pscustomobject]@{ Name = $_.Name; AppID = $_.AppID; Kind = $kind }
}

$classified | Group-Object Kind | ForEach-Object { "  $($_.Name): $($_.Count)" }

$jsonPath = Join-Path $outDir 'get-startapps.json'
$apps | ConvertTo-Json -Compress | Set-Content -Encoding UTF8 $jsonPath
$classified | Sort-Object Kind, Name | Format-Table -AutoSize | Out-String -Width 300 |
  Set-Content -Encoding UTF8 (Join-Path $outDir 'classified.txt')
"Raw JSON: $jsonPath"

foreach ($id in $Launch) {
  $proc = Start-Process -FilePath 'explorer.exe' -ArgumentList "shell:AppsFolder\$id" -PassThru -Wait
  "Launch '$id' -> explorer exit code $($proc.ExitCode)"
}
