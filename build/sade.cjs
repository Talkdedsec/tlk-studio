// Paketi sadeleştirir: kullanılmayan parçalar çıkar (dxcompiler yalnız WebGPU içindir), lisans metinleri tek klasörde toplanır.
const { chmodSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } = require('fs'), { join } = require('path')
exports.default = async (c) => {
  if (c.electronPlatformName === 'darwin') {
    // Terminal açan yardımcı program çalıştırılabilir olmalı; npm bu izni düşürebiliyor.
    const d = join(c.appOutDir, `${c.packager.appInfo.productFilename}.app`, 'Contents/Resources/app.asar.unpacked/node_modules/node-pty/prebuilds'), l = readdirSync(d)
    for (const x of l) { const f = join(d, x, 'spawn-helper'); if (existsSync(f)) chmodSync(f, 0o755) }
    if (!l.some((x) => existsSync(join(d, x, 'spawn-helper')))) throw new Error('spawn-helper pakette yok')
  }
  if (c.electronPlatformName === 'linux' && !existsSync(join(c.appOutDir, 'resources/app.asar.unpacked/node_modules/node-pty/build/Release/pty.node'))) throw new Error('Linux terminal parçası derlenmemiş')
  if (c.electronPlatformName !== 'win32') return
  for (const f of ['dxcompiler.dll', 'dxil.dll']) rmSync(join(c.appOutDir, f), { force: true })
  const to = join(c.appOutDir, 'lisanslar'); mkdirSync(to, { recursive: true })
  for (const f of ['LICENSE.electron.txt', 'LICENSES.chromium.html']) if (existsSync(join(c.appOutDir, f))) renameSync(join(c.appOutDir, f), join(to, f))
}
