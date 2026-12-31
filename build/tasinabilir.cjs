// Kurulum istemeyen sürüm: aynı programın klasörü, yanında portable.txt ile zip olur. Ayarlar ve kasa programın yanında durur.
const { execFileSync } = require('child_process'), { existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } = require('fs'), { join, resolve } = require('path')
const dist = resolve(__dirname, '..', process.env.TLK_DIST || 'dist'), { version } = require('../package.json'), from = join(dist, 'win-unpacked'), zip = join(dist, `TLK-Studio-Portable-${version}.zip`), side = join(dist, 'portable-ek')
if (!existsSync(join(from, 'TLK Studio.exe'))) throw new Error('dist/win-unpacked yok')
rmSync(zip, { force: true }); rmSync(side, { recursive: true, force: true }); mkdirSync(side)
// Windows'un tar programı ad değiştiremez; klasör zip hazırlanırken doğru adı taşır, sonra yerine döner.
const as = join(side, 'TLK Studio'), mark = join(as, 'portable.txt'); renameSync(from, as)
try {
  writeFileSync(mark, '\ufeff' + ['TLK Studio, portable', '', 'Run "TLK Studio.exe". Settings and mods are kept in the Data folder, your files in the Vault folder, both next to the program.', 'To update, extract the new zip over this folder. Data and Vault are not touched.', 'Do not delete this file: without it the program uses the normal Windows user folders.', '', '---', '', '"TLK Studio.exe" dosyasını çalıştır. Ayarlar ve modlar Data, dosyaların Vault klasöründe, programın yanında durur.', 'Güncellemek için yeni zip dosyasını bu klasörün üzerine çıkar. Data ve Vault klasörlerine dokunulmaz.', 'Bu dosyayı silme: silersen program normal Windows kullanıcı klasörlerini kullanır.', ''].join('\r\n'))
  const tar = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
  execFileSync(tar, ['-a', '-cf', zip, '-C', side, 'TLK Studio'], { stdio: 'inherit' })
} finally { rmSync(mark, { force: true }); renameSync(as, from); rmSync(side, { recursive: true, force: true }) }
console.log(`  • portable  file=${zip} ${(statSync(zip).size / 1048576).toFixed(1)} MB`)
