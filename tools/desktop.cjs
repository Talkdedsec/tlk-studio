// Windows'ta başka programları kullanan parçayı derler (tools/desktop.cs → resources/desktop.exe). Derleyici Windows'la gelir.
const { execFileSync } = require('child_process'), { existsSync, statSync } = require('fs'), { join } = require('path')
if (process.platform !== 'win32') return
const src = join(__dirname, 'desktop.cs'), out = join(__dirname, '../resources/desktop.exe'), net = join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET/Framework64/v4.0.30319')
if (existsSync(out) && statSync(out).mtimeMs > statSync(src).mtimeMs) return
try { execFileSync(join(net, 'csc.exe'), ['/nologo', '/optimize', '/platform:x64', '/target:winexe', '/codepage:65001', `/win32icon:${join(__dirname, '../build/icon.ico')}`, `/lib:${join(net, 'WPF')}`, '/r:UIAutomationClient.dll', '/r:UIAutomationTypes.dll', '/r:WindowsBase.dll', '/r:System.Web.Extensions.dll', '/r:Microsoft.CSharp.dll', `/out:${out}`, src], { encoding: 'utf8', stdio: 'pipe' }) } catch (e) { console.error(String(e.stdout || e)); process.exit(1) }
console.log('desktop.exe derlendi')
