# Kurulum ekranını bir insan gibi geçer ve her hâlinin görüntüsünü alır. Yalnız GitHub'ın deneme makinelerinde çalışır.
param([string]$Setup, [string]$Dir = 'C:\tlk')
if (-not $env:GITHUB_ENV) { 'Bu deneme programı kurar; yalnız GitHub makinesinde çalışır.'; exit 1 }
Add-Type -AssemblyName System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes
$script:n = 0; $A = [Windows.Automation.AutomationElement]; $all = [Windows.Automation.Condition]::TrueCondition
$p = Start-Process $Setup -ArgumentList "/D=$Dir" -PassThru
function Get-Win { $A::RootElement.FindFirst('Children', [Windows.Automation.PropertyCondition]::new($A::ProcessIdProperty, $p.Id)) }
function Get-Part($id) { $w = Get-Win; if ($w) { $w.FindFirst('Descendants', [Windows.Automation.PropertyCondition]::new($A::AutomationIdProperty, $id)) } }
function Get-Text { $w = Get-Win; if ($w) { ($w.FindAll('Descendants', $all) | ForEach-Object { $_.Current.Name } | Where-Object { $_ }) -join ' | ' } }
function Push-Part($id) { (Get-Part $id).GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); Start-Sleep -Milliseconds 700 }
function Save-Shot { $script:n++; $r = (Get-Win).Current.BoundingRectangle; $i = [Drawing.Bitmap]::new([int]$r.Width, [int]$r.Height); $g = [Drawing.Graphics]::FromImage($i); $g.CopyFromScreen([int]$r.X, [int]$r.Y, 0, 0, $i.Size); $i.Save("$PWD\check-installer-$script:n.png"); $g.Dispose(); $i.Dispose() }
function Stop-Bad($t) { "KALDI: $t"; "ekran: $(Get-Text)"; if (Get-Win) { Save-Shot }; exit 1 }
for ($i = 0; $i -lt 60 -and -not (Get-Part 'ana'); $i++) { Start-Sleep 1 }
if (-not (Get-Part 'ana')) { Stop-Bad 'kurulum penceresi açılmadı' }
Start-Sleep 1; Save-Shot; $t = Get-Text; "ekran: $t"; if ($t -notmatch 'Install') { Stop-Bad 'ilk ekran beklenen gibi değil' }
Push-Part 'dil'; Save-Shot; $t = Get-Text; "ekran: $t"; if ($t -notmatch 'Kurulacak klasör') { Stop-Bad 'dil değişmedi' }
Push-Part 'dil'; Push-Part 'ana'
$seen = [Collections.Generic.List[int]]::new(); $s = [Diagnostics.Stopwatch]::StartNew()
while ($s.Elapsed.TotalSeconds -lt 300) {
  $y = Get-Part 'yuzde'; if ($y -and $y.Current.Name -match '\d+') { $v = [int]$Matches[0]; if (-not $seen.Count -or $seen[-1] -ne $v) { $seen.Add($v) }; if ($v -ge 40 -and $script:n -lt 3) { Save-Shot } }
  $t = Get-Text; if ($t -match 'Ready|Could not install|cannot|Not enough|contains') { break }; Start-Sleep -Milliseconds 200
}
"süre: $([int]$s.Elapsed.TotalSeconds) sn, ilerleme: $($seen -join ' ')"; Start-Sleep 1; Save-Shot; "ekran: $(Get-Text)"
if ((Get-Text) -notmatch 'Ready') { Stop-Bad 'kurulum bitmedi' }
if ($seen.Count -lt 5) { Stop-Bad 'ilerleme görünmedi' }
Push-Part 'ikinci'; if (-not $p.WaitForExit(20000)) { Stop-Bad 'pencere kapanmadı' }
if (-not (Test-Path "$Dir\TLK Studio\TLK Studio.exe")) { 'KALDI: program kurulmadı'; exit 1 }
if (-not (Test-Path "$([Environment]::GetFolderPath('Desktop'))\TLK Studio.lnk")) { 'KALDI: masaüstü kısayolu yok'; exit 1 }
if (Get-ChildItem $env:TEMP -Filter 'tlk-kurulum-*') { 'KALDI: geçici dosyalar silinmedi'; exit 1 }
# İkinci açılışta kurulu sürüm bulunur.
$p = Start-Process $Setup -PassThru; for ($i = 0; $i -lt 60 -and -not (Get-Part 'ana'); $i++) { Start-Sleep 1 }; Start-Sleep 1; Save-Shot; $t = Get-Text; "ekran: $t"
if ($t -notmatch 'already installed') { Stop-Bad 'kurulu sürüm bulunmadı' }
Push-Part 'kapat'; [void]$p.WaitForExit(20000)
'GEÇTİ: kurulum'; exit 0
