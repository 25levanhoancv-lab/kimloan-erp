$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
$root=Split-Path -Parent $PSScriptRoot
$dialog=New-Object Windows.Forms.Form
$dialog.Text='KIM LOAN ERP – Cài đặt ngrok'
$dialog.ClientSize=[Drawing.Size]::new(480,196)
$dialog.StartPosition='CenterScreen'
$dialog.TopMost=$true

function Add-Label([string]$caption,[int]$top) {
  $label=New-Object Windows.Forms.Label
  $label.Text=$caption
  $label.SetBounds(16,$top,450,20)
  $dialog.Controls.Add($label)
}
Add-Label 'Địa chỉ HTTPS miễn phí từ mục Domains của ngrok' 16
$hostInput=New-Object Windows.Forms.TextBox
$hostInput.SetBounds(16,38,448,24)
$dialog.Controls.Add($hostInput)
$existingHostFile=Join-Path $root 'private-data/ngrok-host.txt'
if(Test-Path -LiteralPath $existingHostFile){
  $hostInput.Text='https://'+[IO.File]::ReadAllText($existingHostFile).Trim()
}
Add-Label 'Authtoken ngrok (dán riêng mã, không dán cả dòng lệnh)' 76
$authInput=New-Object Windows.Forms.TextBox
$authInput.UseSystemPasswordChar=$true
$authInput.SetBounds(16,98,448,24)
$dialog.Controls.Add($authInput)
$button=New-Object Windows.Forms.Button
$button.Text='Lưu cấu hình'
$button.SetBounds(353,146,111,30)
$dialog.AcceptButton=$button
$dialog.Controls.Add($button)
$button.Add_Click({
  try {
    $remoteHost=$hostInput.Text.Trim().ToLowerInvariant() -replace '^https://','' -replace '/$',''
    $token=$authInput.Text.Trim()
    if($remoteHost -cnotmatch '^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.ngrok-free\.(app|dev)$') {
      throw 'Hãy dán địa chỉ ngrok miễn phí từ mục Domains.'
    }
    if($token -cnotmatch '^[a-zA-Z0-9_-]{20,256}$') {throw 'Hãy dán riêng mã Authtoken từ trang ngrok.'}
    $directory=Join-Path $root 'private-data'
    $encrypted=ConvertTo-SecureString $token -AsPlainText -Force | ConvertFrom-SecureString
    [IO.File]::WriteAllText((Join-Path $directory 'ngrok-auth.dpapi'),$encrypted)
    [IO.File]::WriteAllText((Join-Path $directory 'ngrok-host.txt'),$remoteHost)
    $authInput.Clear()
    [void][Windows.Forms.MessageBox]::Show('Đã lưu cấu hình. Dùng lối tắt Tắt website rồi Mở website để khởi động ngrok.','KIM LOAN ERP')
    $dialog.Close()
  } catch {
    [void][Windows.Forms.MessageBox]::Show($_.Exception.Message,'KIM LOAN ERP')
  }
})
try {[void]$dialog.ShowDialog()} finally {$authInput.Clear();$dialog.Dispose()}
