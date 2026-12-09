param([int]$Port=3113,[switch]$Test,[switch]$UnavailableDirectory,[ValidateSet('ngrok','zrok')][string]$Provider='ngrok')
$ErrorActionPreference='Stop'
. "$PSScriptRoot/store-ngrok-token.ps1"
$root=Split-Path -Parent $PSScriptRoot
if($Test){
  $qa=Join-Path $root ('work/ngrok-setup-qa-'+[guid]::NewGuid().ToString('N'))
  $null=New-Item -ItemType Directory -Path $qa
  $destination=if($UnavailableDirectory){Join-Path $qa 'missing/auth.dpapi'}else{Join-Path $qa 'auth.dpapi'}
  $hostName='erp-qa.ngrok-free.dev'
  if(!$UnavailableDirectory){Set-Content -LiteralPath (Join-Path $root 'work/ngrok-qa-path.txt') -Value $destination}
}elseif($Provider -eq 'zrok'){
  if($UnavailableDirectory){throw 'Test flag only.'}
  $destination=Join-Path $root 'private-data/zrok-auth.dpapi'
  $hostName='kimloantuyloan'
}else{
  if($UnavailableDirectory){throw 'Test flag only.'}
  $destination=Join-Path $root 'private-data/ngrok-auth.dpapi'
  $hostName=[IO.File]::ReadAllText((Join-Path $root 'private-data/ngrok-host.txt')).Trim()
}
$info=[Diagnostics.ProcessStartInfo]::new()
$info.FileName=Join-Path $root 'tools/node-v26.14.0-win-x64/node.exe'
$info.Arguments='scripts/ngrok-local-setup.mjs '+$Port+' '+$hostName+' '+$Provider
$info.WorkingDirectory=$root
$info.UseShellExecute=$false
$info.CreateNoWindow=$true
$info.RedirectStandardInput=$true
$info.RedirectStandardOutput=$true
$info.EnvironmentVariables['KIMLOAN_SETUP_PIPE']='1'
$process=[Diagnostics.Process]::Start($info)
try{
  while($null -ne ($line=$process.StandardOutput.ReadLine())){
    if($line -eq 'READY'){Write-Output "Local setup ready on port $Port.";continue}
    if(!$line.StartsWith('SAVE ')){continue}
    $result=Save-NgrokToken ($line.Substring(5)) $destination $Provider
    $line=$null
    $process.StandardInput.WriteLine($result)
    $process.StandardInput.Flush()
  }
  $process.WaitForExit()
  exit $process.ExitCode
}finally{$process.Dispose()}
