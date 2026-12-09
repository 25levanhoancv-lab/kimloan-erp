param([ValidateSet('Start','Stop','Backup','Credentials')][string]$Mode='Start', [switch]$Quiet, [switch]$StayOpen, [ValidateSet('owner','manager')][string]$Role='owner')
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$pg=Join-Path $root 'tools\postgresql-18\pgsql\bin'
$node=Join-Path $root 'tools\node-v26.14.0-win-x64\node.exe'
$store=Join-Path $root 'private-data'
$port=3110
$url="http://127.0.0.1:$port"
$runRecord=Join-Path $store 'operation-web.run'
function Read-ProtectedSecret([string]$cipher) {
  $secret=ConvertTo-SecureString $cipher
  $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
function WebStatus {
  & curl.exe --noproxy '*' -s -o NUL -w '%{http_code}' --max-time 1 "$url/dang-nhap"
}
function ReadRun {
  if (Test-Path -LiteralPath $runRecord) {
    $run=[IO.File]::ReadAllText($runRecord)
    if ($run -match '^[a-f0-9]{32}$') { return $run }
  }
}
function SupervisorRun {
  $id=& curl.exe --noproxy '*' -s --max-time 1 'http://127.0.0.1:3119/run'
  if ($id -cmatch '^[a-f0-9]{32}$') { return $id }
}
function Show([string]$message) {
  if ($Quiet) { Write-Output $message; return }
  Add-Type -AssemblyName System.Windows.Forms
  [void][Windows.Forms.MessageBox]::Show($message,'KIM LOAN ERP')
}
function Open-Chrome {
  $candidates = @(
    (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'),
    (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
    (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe')
  )
  $chrome = $candidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
  if (!$chrome) { throw 'Chua tim thay Google Chrome. Mo http://127.0.0.1:3110 trong trinh duyet.' }
  Start-Process -FilePath $chrome -ArgumentList "$url/dang-nhap"
}
trap {
  if (!$Quiet) { Show $_.Exception.Message }
  else { Write-Output $_.Exception.Message }
  exit 1
}
if ($Mode -eq 'Credentials') {
  $file=Join-Path $store ('operation-'+$Role+'.dpapi')
  if (!(Test-Path -LiteralPath $file)) { Show 'Chua co tai khoan van hanh.'; exit 1 }
  $secret=Read-ProtectedSecret ([IO.File]::ReadAllText($file))
  try {
    Add-Type -AssemblyName System.Windows.Forms
    $username=if ($Role -eq 'owner') { 'kiet' } else { 'quan-ly' }
    $confirm=[Windows.Forms.MessageBox]::Show("Sao chep mat khau khoi tao tai khoan $username vao bo nho tam de dan vao trang dang nhap? Sau khi dang nhap, doi mat khau trong Cai dat.",'KIM LOAN ERP','YesNo')
    if ($confirm -eq 'Yes') { [Windows.Forms.Clipboard]::SetText($secret); Open-Chrome }
  } finally { $secret=$null }
  exit
}
if ($Mode -eq 'Stop') {
  $run=SupervisorRun
  if ($run -or (WebStatus) -eq '200') {
    if (!$run) { $run=ReadRun }
    if (!$run) { throw 'Khong tim thay phien web duoc khoi dong bang tep van hanh.' }
    $signal=Join-Path $store "operation-stop-$run.request"
    if (!(Test-Path -LiteralPath $signal)) {
      $handle=[IO.File]::Open($signal,[IO.FileMode]::CreateNew)
      $handle.Dispose()
    }
    for($i=0;$i -lt 45 -and ((SupervisorRun) -eq $run -or (WebStatus) -eq '200');$i++) { Start-Sleep -Milliseconds 350 }
    if ((SupervisorRun) -eq $run -or (WebStatus) -eq '200') { throw 'Website chua dung. Xem nhat ky trong work.' }
  }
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
$app=$null
$launchLock=$null
for($attempt=0;$attempt -lt 40 -and !$launchLock;$attempt++) {
  try {
    $launchLock=[IO.File]::Open((Join-Path $store 'operation-launch.lock'),[IO.FileMode]::OpenOrCreate,[IO.FileAccess]::Write,[IO.FileShare]::None)
  } catch [IO.IOException] { Start-Sleep -Milliseconds 400 }
}
if (!$launchLock) { throw 'Dang co tien trinh khoi dong website.' }
try {
 if (!(SupervisorRun) -and (WebStatus) -ne '200') {
  $run=[guid]::NewGuid().ToString('N')
  $env:KIMLOAN_DB_NAME='kimloan_business_tuy_loan'
  $env:KIMLOAN_DB_PORT=[string]$dbPort
  $env:KIMLOAN_DB_USER='kimloan_operating'
  $env:KIMLOAN_DB_PASSWORD=Read-ProtectedSecret ([IO.File]::ReadAllText((Join-Path $store 'operation-database.dpapi')))
  $env:KIMLOAN_DIST_DIR='.next-business-ui'
  $env:KIMLOAN_HTTPS_HOST='kimloan-tuyloan.duckdns.org'
  $env:KIMLOAN_NGROK_HOST=$null
  $env:NGROK_AUTHTOKEN=$null
  $ngrokHostFile=Join-Path $store 'ngrok-host.txt'
  $ngrokTokenFile=Join-Path $store 'ngrok-auth.dpapi'
  if ((Test-Path -LiteralPath $ngrokHostFile) -and (Test-Path -LiteralPath $ngrokTokenFile)) {
    $remoteHost=[IO.File]::ReadAllText($ngrokHostFile).Trim()
    if ($remoteHost -cmatch '^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.ngrok-free\.(app|dev)$') {
      try {
        $env:NGROK_AUTHTOKEN=Read-ProtectedSecret ([IO.File]::ReadAllText($ngrokTokenFile))
        $env:KIMLOAN_HTTPS_HOST=$remoteHost
        $env:KIMLOAN_NGROK_HOST=$remoteHost
      } catch {
        Write-Output 'Khong doc duoc cau hinh ngrok. ERP cuc bo van khoi dong.'
      }
    }
  }
  $env:NEXT_TELEMETRY_DISABLED='1'
  try {
    $stamp=Get-Date -Format yyyyMMdd-HHmmss-fff
    $app=Start-Process -FilePath $node -ArgumentList "scripts/operation-web.mjs $run" -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput "work/operation-$stamp.log" -RedirectStandardError "work/operation-$stamp.err.log"
    [IO.File]::WriteAllText($runRecord,$run)
  } finally {
    [Environment]::SetEnvironmentVariable('KIMLOAN_DB_PASSWORD',$null,'Process')
    [Environment]::SetEnvironmentVariable('NGROK_AUTHTOKEN',$null,'Process')
  }
 }
 $ready=$false
 for($i=0;$i -lt 60;$i++) {
   if ($app -and $app.HasExited) { throw 'Tien trinh web da dung. Xem nhat ky trong work.' }
   if ((WebStatus) -eq '200') { $ready=$true; break }
   Start-Sleep -Milliseconds 400
 }
 if (!$ready) { throw 'Website chua phan hoi. Xem nhat ky van hanh trong work.' }
} finally { $launchLock.Dispose() }
if (!$Quiet) { Open-Chrome }
if ($StayOpen -and $app) { $app.WaitForExit(); exit $app.ExitCode }
