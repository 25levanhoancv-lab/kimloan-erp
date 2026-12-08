param(
  [ValidateSet('Run','Mcp','Verify')][string]$Mode = 'Run',
  [Parameter(Mandatory=$true)][ValidatePattern('^kimloan_(qa_[0-9_]+|business_tuy_loan)$')][string]$Database,
  [ValidateRange(1024,65535)][int]$WebPort = 3105,
  [ValidateRange(1024,65535)][int]$DbPort = 55435
)
$ErrorActionPreference = 'Stop'
$root=Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$node=Join-Path $root 'tools\node-v26.14.0-win-x64\node.exe'
function Unseal([string]$cipher) {
  $secure=ConvertTo-SecureString $cipher
  $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
if ($Database -eq 'kimloan_business_tuy_loan') {
  if ($Mode -ne 'Run') { throw 'Dich kinh doanh chi mo ban xem truoc.' }
  $local=Get-Content -LiteralPath 'private-data\phase-1.dpapi.json' -Raw | ConvertFrom-Json
  $env:KIMLOAN_DB_NAME=$Database
  $env:KIMLOAN_DB_PORT=[string]$DbPort
  $env:KIMLOAN_DIST_DIR='.next-business-preview'
  $env:KIMLOAN_ALLOW_BUSINESS_APPLY='0'
  $env:KIMLOAN_SYNC_TOKEN_HASH=''
  $env:NEXT_TELEMETRY_DISABLED='1'
  try {
    $env:KIMLOAN_DB_PASSWORD=Unseal $local.KIMLOAN_DB_PASSWORD
    & $node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port $WebPort
    exit $LASTEXITCODE
  } finally { [Environment]::SetEnvironmentVariable('KIMLOAN_DB_PASSWORD',$null,'Process') }
}
$file=Join-Path $root 'private-data\sync-qa-token.dpapi'
if (!(Test-Path -LiteralPath $file)) {
  if ($Mode -ne 'Run') { throw 'Khoi dong ERP tich hop truoc de tao khoa QA.' }
  $bytes=[byte[]]::new(32)
  $random=[Security.Cryptography.RandomNumberGenerator]::Create()
  try { $random.GetBytes($bytes) } finally { $random.Dispose() }
  $secret=[Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
  $cipher=ConvertFrom-SecureString (ConvertTo-SecureString $secret -AsPlainText -Force)
  $handle=[IO.File]::Open($file,[IO.FileMode]::CreateNew)
  $writer=[IO.StreamWriter]::new($handle)
  try { $writer.Write($cipher) } finally { $writer.Dispose() }
}
$token=Unseal ([IO.File]::ReadAllText($file))
$env:KIMLOAN_SYNC_URL='http://127.0.0.1:'+ $WebPort
$env:KIMLOAN_DB_NAME=$Database
$env:KIMLOAN_DB_PORT=[string]$DbPort
$env:KIMLOAN_DIST_DIR='.next-integration'
$env:NEXT_TELEMETRY_DISABLED='1'
try {
  if ($Mode -eq 'Mcp') {
    $env:KIMLOAN_SYNC_TOKEN=$token
    & $node scripts/integration-mcp.mjs
  } else {
    $local=Get-Content -LiteralPath 'private-data\phase-1.dpapi.json' -Raw | ConvertFrom-Json
    $env:KIMLOAN_DB_PASSWORD=Unseal $local.KIMLOAN_DB_PASSWORD
    if ($Mode -eq 'Run') {
      $sha=[Security.Cryptography.SHA256]::Create()
      try {
        $env:KIMLOAN_SYNC_TOKEN_HASH=([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($token)))).Replace('-','').ToLowerInvariant()
      } finally { $sha.Dispose() }
      & $node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port $WebPort
    } else {
      $env:KIMLOAN_SYNC_TOKEN=$token
      $env:KIMLOAN_OWNER_PASSWORD=Unseal $local.KIMLOAN_OWNER_PASSWORD
      $env:KIMLOAN_MANAGER_PASSWORD=Unseal $local.KIMLOAN_MANAGER_PASSWORD
      $env:PLAYWRIGHT_BROWSERS_PATH=Join-Path $root 'work\playwright'
      & $node tests/integration.mjs
    }
  }
  exit $LASTEXITCODE
} finally {
  foreach ($key in 'KIMLOAN_SYNC_TOKEN','KIMLOAN_SYNC_TOKEN_HASH','KIMLOAN_DB_PASSWORD','KIMLOAN_OWNER_PASSWORD','KIMLOAN_MANAGER_PASSWORD') {
    [Environment]::SetEnvironmentVariable($key,$null,'Process')
  }
}
