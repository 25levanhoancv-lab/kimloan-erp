param([ValidateSet('Setup','Run','Build','Verify','Credentials')][string]$Mode = 'Run')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$node = Join-Path $root 'tools\node-v26.14.0-win-x64\node.exe'
$secretFile = Join-Path $root 'private-data\phase-1.dpapi.json'
Set-Location -LiteralPath $root
$env:NEXT_TELEMETRY_DISABLED = '1'

function New-LocalSecret {
  $bytes = [byte[]]::new(24)
  $random = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $random.GetBytes($bytes) } finally { $random.Dispose() }
  [Convert]::ToBase64String($bytes).Replace('+','-').Replace('/','_')
}

if ($Mode -eq 'Build') {
  & $node node_modules/typescript/bin/tsc --noEmit
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  & $node node_modules/next/dist/bin/next build --webpack
  exit $LASTEXITCODE
}
if (!(Test-Path -LiteralPath $secretFile)) {
  if ($Mode -ne 'Setup' -and $Mode -ne 'Run') { throw 'Chua tao cau hinh kiem thu cuc bo.' }
  $null = [IO.Directory]::CreateDirectory((Split-Path -Parent $secretFile))
  $protected = [ordered]@{}
  foreach ($key in 'KIMLOAN_ADMIN_PASSWORD','KIMLOAN_DB_PASSWORD','KIMLOAN_OWNER_PASSWORD','KIMLOAN_MANAGER_PASSWORD') {
    $protected[$key] = ConvertFrom-SecureString (ConvertTo-SecureString (New-LocalSecret) -AsPlainText -Force)
  }
  $handle = [IO.File]::Open($secretFile,[IO.FileMode]::CreateNew)
  $writer = [IO.StreamWriter]::new($handle)
  try { $writer.Write(($protected | ConvertTo-Json)) } finally { $writer.Dispose() }
}
$protected = Get-Content -LiteralPath $secretFile -Raw | ConvertFrom-Json
try {
  foreach ($entry in $protected.PSObject.Properties) {
    $secure = ConvertTo-SecureString $entry.Value
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { [Environment]::SetEnvironmentVariable($entry.Name,[Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer),'Process') }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
  }
  if ($Mode -eq 'Credentials') {
    Write-Host "Chu du an: kiet-test"
    Write-Host "Mat khau: $env:KIMLOAN_OWNER_PASSWORD"
    Write-Host "Nguoi quan ly: quan-ly-test"
    Write-Host "Mat khau: $env:KIMLOAN_MANAGER_PASSWORD"
    Write-Host 'Chi dung de kiem thu localhost. Dong cua so sau khi su dung.'
  } elseif ($Mode -eq 'Verify') {
    $env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $root 'work\playwright'
    & $node tests/phase-1.mjs
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  } else {
    & $node scripts/local.mjs $Mode
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }
} finally {
  foreach ($entry in $protected.PSObject.Properties) {
    [Environment]::SetEnvironmentVariable($entry.Name,$null,'Process')
  }
}
