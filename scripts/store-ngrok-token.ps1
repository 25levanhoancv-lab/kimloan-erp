function Save-NgrokToken([string]$token,[string]$Destination,[string]$Provider='ngrok') {
$format=if($Provider -eq 'zrok'){'^[a-zA-Z0-9_-]{8,256}$'}else{'^[a-zA-Z0-9_-]{20,256}$'}
if($token -cnotmatch $format){return 10}
$target=[IO.Path]::GetFullPath($Destination)
$pending=$target+'.'+[guid]::NewGuid().ToString('N')+'.pending'
try {$encrypted=ConvertTo-SecureString $token -AsPlainText -Force | ConvertFrom-SecureString}
catch {return 14}
try {[IO.File]::WriteAllText($pending,$encrypted)} catch {return 11}
$ptr=[IntPtr]::Zero
try {
  $restored=ConvertTo-SecureString ([IO.File]::ReadAllText($pending))
  $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($restored)
  if([Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) -cne $token){return 12}
} catch {return 12}
finally {if($ptr -ne [IntPtr]::Zero){[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)}}
try {
  if([IO.File]::Exists($target)){
    [IO.File]::Replace($pending,$target,$target+'.'+[guid]::NewGuid().ToString('N')+'.bak')
  }else{[IO.File]::Move($pending,$target)}
} catch {return 13}
return 0
}
