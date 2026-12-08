param([ValidateSet('Start','Stop','Backup','Credentials')][string]$Mode='Start', [switch]$Quiet, [switch]$StayOpen, [ValidateSet('owner','manager')][string]$Role='owner')
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$pg=Join-Path $root 'tools\postgresql-18\pgsql\bin'
$node=Join-Path $root 'tools\node-v26.14.0-win-x64\node.exe'
$store=Join-Path $root 'private-data'
$port=3110
$url="http://127.0.0.1:$port"
$pidRecord=Join-Path $store 'operation-web.pid'
function Read-ProtectedSecret([string]$cipher) {
  $secret=ConvertTo-SecureString $cipher
  $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
function ActiveApp {
  if (!(Test-Path -LiteralPath $pidRecord)) { return }
  $record=[IO.File]::ReadAllText($pidRecord) -split '\|'
  $number=0
  if ($record.Count -ne 2 -or ![int]::TryParse($record[0],[ref]$number)) { return }
  $candidate=Get-Process -Id $number -ErrorAction SilentlyContinue
  if ($candidate -and $candidate.Path -eq $node -and [string]$candidate.StartTime.ToUniversalTime().Ticks -eq $record[1]) { $candidate }
}
function Show([string]$message) {
  if ($Quiet) { Write-Output $message; return }
  Add-Type -AssemblyName System.Windows.Forms
  [void][Windows.Forms.MessageBox]::Show($message,'KIM LOAN ERP')
}
if ($Mode -eq 'Credentials') {
  $file=Join-Path $store ('operation-'+$Role+'.dpapi')
  if (!(Test-Path -LiteralPath $file)) { Show 'Chua co tai khoan van hanh.'; exit 1 }
  $secret=Read-ProtectedSecret ([IO.File]::ReadAllText($file))
  try {
    Add-Type -AssemblyName System.Windows.Forms
    $username=if ($Role -eq 'owner') { 'kiet' } else { 'quan-ly' }
    $confirm=[Windows.Forms.MessageBox]::Show("Sao chep mat khau khoi tao tai khoan $username vao bo nho tam de dan vao trang dang nhap? Sau khi dang nhap, doi mat khau trong Cai dat.",'KIM LOAN ERP','YesNo')
    if ($confirm -eq 'Yes') { [Windows.Forms.Clipboard]::SetText($secret); Start-Process $url }
  } finally { $secret=$null }
  exit
}
if ($Mode -eq 'Stop') {
  $app=ActiveApp
  if ($app) { Stop-Process -Id $app.Id }
  Show 'Da tat website. Du lieu PostgreSQL van duoc luu tren may.'
  exit
}
$config=Get-Content -LiteralPath (Join-Path $store 'phase-1.dpapi.json') -Raw | ConvertFrom-Json
$dbPort=55435
$env:PGHOST='127.0.0.1'
$env:PGPORT=[string]$dbPort
$env:PGUSER='kimloan_admin'
$env:PGPASSWORD=Read-ProtectedSecret $config.KIMLOAN_ADMIN_PASSWORD
try {
  & "$pg\pg_isready.exe" -q -h 127.0.0.1 -p $dbPort
  if ($LASTEXITCODE -ne 0) {
    $directory=Join-Path $store 'postgresql'
    & "$pg\pg_ctl.exe" -D $directory -l (Join-Path $store 'postgresql.log') -o "-h 127.0.0.1 -p $dbPort" -w start
    if ($LASTEXITCODE -ne 0) { throw 'Khong khoi dong duoc PostgreSQL.' }
  }
  $actual=& "$pg\psql.exe" -w -At -d kimloan_business_tuy_loan -c 'show data_directory'
  if ($LASTEXITCODE -ne 0 -or [IO.Path]::GetFullPath($actual) -ne (Join-Path $store 'postgresql')) { throw 'Khong dung cum PostgreSQL.' }
  if ($Mode -eq 'Backup') {
    $folder=Join-Path $store 'backups'
    $null=New-Item -ItemType Directory -Force $folder
    $file=Join-Path $folder ('kimloan-' + (Get-Date -Format yyyyMMdd-HHmmss) + '-' + [guid]::NewGuid().ToString('N').Substring(0,8) + '.dump')
    & "$pg\pg_dump.exe" -w -Fc -f $file kimloan_business_tuy_loan
    if ($LASTEXITCODE -ne 0) { throw 'Sao luu that bai.' }
    & "$pg\pg_restore.exe" -l $file | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Khong doc duoc ban sao luu.' }
    Show "Da sao luu du lieu vao:`n$file"
    exit
  }
} finally { [Environment]::SetEnvironmentVariable('PGPASSWORD',$null,'Process') }
$app=ActiveApp
if (!$app) {
  $env:KIMLOAN_DB_NAME='kimloan_business_tuy_loan'
  $env:KIMLOAN_DB_PORT=[string]$dbPort
  $env:KIMLOAN_DB_USER='kimloan_operating'
  $env:KIMLOAN_DB_PASSWORD=Read-ProtectedSecret ([IO.File]::ReadAllText((Join-Path $store 'operation-database.dpapi')))
  $env:KIMLOAN_DIST_DIR='.next-finance'
  $env:NEXT_TELEMETRY_DISABLED='1'
  try {
    $stamp=Get-Date -Format yyyyMMdd-HHmmss-fff
    $app=Start-Process -FilePath $node -ArgumentList "node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port $port" -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput "work/operation-$stamp.log" -RedirectStandardError "work/operation-$stamp.err.log"
    [IO.File]::WriteAllText($pidRecord,([string]$app.Id+'|'+[string]$app.StartTime.ToUniversalTime().Ticks))
  } finally { [Environment]::SetEnvironmentVariable('KIMLOAN_DB_PASSWORD',$null,'Process') }
}
for($i=0;$i -lt 30;$i++) {
  if ($app.HasExited) { throw 'Tien trinh web da dung. Xem nhat ky trong work.' }
  $status=& curl.exe --noproxy '*' -s -o NUL -w '%{http_code}' --max-time 1 "$url/dang-nhap"
  if ($status -eq '200') {
    if (!$Quiet) {
      try { Start-Process $url }
      catch { Write-Warning "Mo dia chi $url trong Chrome." }
    }
    if ($StayOpen) { $app.WaitForExit() }
    exit
  }
  Start-Sleep -Milliseconds 400
}
throw 'Website chua phan hoi. Xem nhat ky van hanh trong work.'
