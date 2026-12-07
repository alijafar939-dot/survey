# تشغيل الاستبانة على الإنترنت من هذه الحاسبة (Cloudflare Tunnel مجاني)
# الإجابات تنحفظ بمجلد data جوّا هذا المجلد.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $here
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')

$cf = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
if (-not $cf) { foreach ($c in @("$env:ProgramFiles\cloudflared\cloudflared.exe", "${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe")) { if (Test-Path $c) { $cf = $c } } }
if (-not $cf) { Write-Host 'cloudflared مو منصّب: winget install Cloudflare.cloudflared' -ForegroundColor Red; Read-Host 'Enter للخروج'; exit 1 }
if (-not (Test-Path (Join-Path $here 'node_modules'))) { npm install --omit=dev }

$sec = Read-Host 'اكتب باسورد صفحة الإدارة (ما يظهر على الشاشة)' -AsSecureString
$pw = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
if (-not $pw) { Write-Host 'لازم تكتب باسورد' -ForegroundColor Red; Read-Host 'Enter للخروج'; exit 1 }

$logs = Join-Path $env:TEMP 'survey-logs'; New-Item -ItemType Directory -Force $logs | Out-Null
$nodeOut = Join-Path $logs 'node.txt'; $cfLog = Join-Path $logs 'cloudflared.txt'
Remove-Item $nodeOut, $cfLog -ErrorAction SilentlyContinue

$env:ADMIN_PASSWORD = $pw; $env:PORT = '8080'
$node = Start-Process node -ArgumentList 'server.js' -PassThru -NoNewWindow -RedirectStandardOutput $nodeOut -RedirectStandardError (Join-Path $logs 'node-err.txt')
Remove-Item Env:ADMIN_PASSWORD; $pw = $null
$port = $null
for ($i = 0; $i -lt 30 -and -not $port; $i++) { Start-Sleep 1; if (Test-Path $nodeOut) { $m = Select-String -Path $nodeOut -Pattern 'listening (\d+)' | Select-Object -First 1; if ($m) { $port = $m.Matches[0].Groups[1].Value } } }
if (-not $port) { Write-Host 'السيرفر ما اشتغل' -ForegroundColor Red; Stop-Process -Id $node.Id -ErrorAction SilentlyContinue; Read-Host 'Enter للخروج'; exit 1 }

$tun = Start-Process $cf -ArgumentList @('tunnel', '--no-autoupdate', '--url', "http://localhost:$port", '--logfile', $cfLog) -PassThru -WindowStyle Hidden
$url = $null
for ($i = 0; $i -lt 60 -and -not $url; $i++) { Start-Sleep 1; if (Test-Path $cfLog) { $m = Select-String -Path $cfLog -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1; if ($m) { $url = $m.Matches[0].Value } } }

try {
  if (-not $url) { Write-Host 'ما گدر يسوي الرابط العام. تأكد من الإنترنت وأعد التشغيل.' -ForegroundColor Red; Read-Host 'Enter للخروج'; return }
  Write-Host ''
  Write-Host '================ الاستبانة شغالة ================' -ForegroundColor Green
  Write-Host "رابط المشاركين:  $url/" -ForegroundColor Cyan
  Write-Host "صفحة الإدارة:    $url/admin" -ForegroundColor Yellow
  Write-Host '(الـ QR تلگاه بصفحة الإدارة)'
  Write-Host 'لا تسد هالنافذة ولا تطفي اللابتوب طول الورشة.'
  Write-Host '=================================================' -ForegroundColor Green
  Start-Process "$url/admin"
  Read-Host 'حتى توگف الاستبانة اضغط Enter'
} finally {
  Stop-Process -Id $tun.Id -ErrorAction SilentlyContinue
  Stop-Process -Id $node.Id -ErrorAction SilentlyContinue
  Write-Host 'توگفت. الإجابات بعدها محفوظة بمجلد data.'
}
