param([string]$SecretFile=(Join-Path $PSScriptRoot '..\private-data\cloud-backup.dpapi'),[switch]$Quiet)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$pg=Join-Path $root 'tools/postgresql-18/pgsql/bin'
$folder=Join-Path $root 'private-data/backups'
function Show($message) {
  if($Quiet){Write-Output $message; return}
  Add-Type -AssemblyName System.Windows.Forms
  [void][Windows.Forms.MessageBox]::Show($message,'KIM LOAN ERP')
}
try {
  $secret=ConvertTo-SecureString ([IO.File]::ReadAllText($SecretFile))
  $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
  try {$config=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) | ConvertFrom-Json}
  finally {[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)}
  if($config.host -notmatch '^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$' -or $config.database -ne 'kimloan_production' -or $config.user -ne 'kimloan_backup'){throw 'Cấu hình sao lưu không hợp lệ.'}
  $env:PGHOST=$config.host
  $env:PGPORT='5432'
  $env:PGDATABASE=$config.database
  $env:PGUSER=$config.user
  $env:PGPASSWORD=$config.password
  $env:PGSSLMODE='verify-full'
  $env:PGSSLROOTCERT=Join-Path $root 'private-data/cloud-postgresql-ca.pem'
  $env:PGCONNECT_TIMEOUT='15'
  $file=Join-Path $folder ('kimloan-cloud-'+(Get-Date -Format yyyyMMdd-HHmmss)+'-'+[guid]::NewGuid().ToString('N').Substring(0,8)+'.dump')
  & "$pg/pg_dump.exe" --no-password --format=custom --file=$file 2>$null
  if($LASTEXITCODE){throw 'Không tạo được bản sao lưu Production.'}
  & "$pg/pg_restore.exe" -l $file | Out-Null
  if($LASTEXITCODE){throw 'Không đọc được bản sao lưu Production.'}
  Show "Đã sao lưu PostgreSQL Production và kiểm tra danh mục bản sao.`n$file"
} catch {Show $_.Exception.Message; exit 1}
finally {$env:PGPASSWORD=$null}
