# Kurulumu bir insan gibi sayfa sayfa geçer ve her sayfanın görüntüsünü alır. Yalnız GitHub'ın deneme makinelerinde çalışır.
param([string]$Setup, [string]$Dir = 'C:\tlk')
if (-not $env:GITHUB_ENV) { 'Bu deneme programı kurar; yalnız GitHub makinesinde çalışır.'; exit 1 }
Add-Type -AssemblyName System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes
$script:n = 0
function Get-Win { $c = [Windows.Automation.Condition]::TrueCondition; foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $c)) { if ($w.Current.ClassName -eq '#32770' -and $w.Current.Name -match 'TLK Studio') { return $w } } }
function Save-Shot { $script:n++; $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $r = (Get-Win).Current.BoundingRectangle; if ($r.Width -gt 0) { $b = [Drawing.Rectangle]::new([int]$r.X, [int]$r.Y, [int]$r.Width, [int]$r.Height) }; $i = [Drawing.Bitmap]::new($b.Width, $b.Height); $g = [Drawing.Graphics]::FromImage($i); $g.CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size); $i.Save("$PWD\dene-kurulum-$script:n.png"); $g.Dispose(); $i.Dispose() }
function Get-Part($id) { (Get-Win).FindFirst('Descendants', [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::AutomationIdProperty, "$id")) }
function Push-Next { (Get-Part 1).GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); Start-Sleep 2 }
function Get-Text { ((Get-Win).FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition) | ForEach-Object { $_.Current.Name } | Where-Object { $_ }) -join ' | ' }
$p = Start-Process $Setup -ArgumentList "/D=$Dir" -PassThru
for ($i = 0; $i -lt 60 -and -not (Get-Win); $i++) { Start-Sleep 1 }
if (-not (Get-Win)) { 'KALDI: kurulum penceresi açılmadı'; exit 1 }
Start-Sleep 2; Save-Shot; $all = Get-Text; "sayfa: $all"
for ($i = 0; $i -lt 4; $i++) { Push-Next; Save-Shot; $t = Get-Text; "sayfa: $t"; $all += $t }
for ($i = 0; $i -lt 120 -and -not (Test-Path "$Dir\TLK Studio.exe"); $i++) { Start-Sleep 1 }
for ($i = 0; $i -lt 90; $i++) { $b = Get-Part 1; if ($b -and $b.Current.IsEnabled) { break }; Start-Sleep 1 }
$t = Get-Text; if ($t -notmatch 'is ready|hazır') { Push-Next }; Save-Shot; $t = Get-Text; "sayfa: $t"; $all += $t
if ($all -notmatch 'Welcome to TLK Studio|hoş geldin' -or $all -notmatch 'shortcut|kısayol' -or $all -notmatch 'is ready|hazır') { 'KALDI: beklenen sayfa görünmedi'; exit 1 }
# Bitiş sayfasında açma kutusu kapatılır; programı deneme betiği açar.
$box = (Get-Win).FindFirst('Descendants', [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ControlTypeProperty, [Windows.Automation.ControlType]::CheckBox)); if ($box) { $box.GetCurrentPattern([Windows.Automation.TogglePattern]::Pattern).Toggle() }
Push-Next; [void]$p.WaitForExit(60000)
if (-not (Test-Path "$Dir\TLK Studio.exe")) { 'KALDI: program kurulmadı'; exit 1 }
if (-not (Test-Path "$([Environment]::GetFolderPath('Desktop'))\TLK Studio.lnk")) { 'KALDI: masaüstü kısayolu yok'; exit 1 }
'GEÇTİ: kurulum'; exit 0
