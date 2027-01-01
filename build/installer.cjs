// Kendi kurulum ekranımızı derler ve electron-builder'ın kurulum dosyasını içine koyar. Derleyici Windows ile gelir.
const { execFileSync } = require('child_process'), { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } = require('fs'), { join, resolve } = require('path')
const { version } = require('../package.json'), src = join(__dirname, 'installer'), dist = resolve(__dirname, '..', process.env.TLK_DIST || 'dist'), sys = process.env.SystemRoot || 'C:\\Windows'
const net = join(sys, 'Microsoft.NET', 'Framework64', 'v4.0.30319'), size = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(join(d, e.name)) : statSync(join(d, e.name)).size), 0)
exports.build = ({ inner, out, bytes }) => {
  const tmp = join(dist, 'kurulum-ek'); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true })
  try {
    writeFileSync(join(tmp, 'boy.txt'), String(bytes))
    writeFileSync(join(tmp, 'Bilgi.cs'), `[assembly: System.Reflection.AssemblyTitle("TLK Studio Setup")][assembly: System.Reflection.AssemblyProduct("TLK Studio")][assembly: System.Reflection.AssemblyCompany("Talkdedsec")][assembly: System.Reflection.AssemblyCopyright("Talkdedsec")][assembly: System.Reflection.AssemblyVersion("${version}.0")][assembly: System.Reflection.AssemblyFileVersion("${version}.0")]`)
    execFileSync(join(net, 'csc.exe'), ['/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001', '/warnaserror+', `/out:${out}`, `/win32icon:${join(__dirname, 'icon.ico')}`, `/win32manifest:${join(src, 'app.manifest')}`,
      ...['PresentationFramework', 'PresentationCore', 'WindowsBase', 'UIAutomationTypes'].map((x) => `/r:${join(net, 'WPF', x + '.dll')}`), ...['System.Xaml', 'System.Windows.Forms', 'System.Drawing'].map((x) => `/r:${join(net, x + '.dll')}`),
      `/resource:${inner},kur`, `/resource:${join(src, 'dots.png')},nokta`, `/resource:${join(src, 'logo.png')},logo`, `/resource:${join(tmp, 'boy.txt')},boy`, join(src, 'Installer.cs'), join(tmp, 'Bilgi.cs')], { stdio: 'inherit' })
  } finally { rmSync(tmp, { recursive: true, force: true }) }
}
if (require.main === module) {
  const out = join(dist, `TLK-Studio-Setup-${version}.exe`), inner = join(dist, 'ic-kurulum.exe'); if (!existsSync(out)) throw new Error('dist içinde kurulum dosyası yok')
  rmSync(inner, { force: true }); renameSync(out, inner)
  try { exports.build({ inner, out, bytes: size(join(dist, 'win-unpacked')) }) } catch (e) { rmSync(out, { force: true }); renameSync(inner, out); throw e }
  rmSync(inner, { force: true }); rmSync(out + '.blockmap', { force: true })
  console.log(`  • setup     file=${out} ${(statSync(out).size / 1048576).toFixed(1)} MB`)
}
