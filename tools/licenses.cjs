// Programa giren kütüphanelerin lisans metinlerini THIRD-PARTY.txt dosyasında toplar: node tools/licenses.cjs
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..')
const start = ['node-pty', 'qrcode', 'react', 'react-dom', 'react-markdown', 'remark-gfm', 'zustand', 'lucide-react', 'highlight.js', '@xterm/xterm', '@xterm/addon-fit', '@xterm/addon-search']
const seen = new Map()
const add = (name, from) => {
  let d = from; for (;;) { const p = path.join(d, 'node_modules', name); if (fs.existsSync(path.join(p, 'package.json'))) { d = p; break } const up = path.dirname(d); if (up === d) throw new Error(name + ' bulunamadı'); d = up }
  const j = JSON.parse(fs.readFileSync(path.join(d, 'package.json'), 'utf8')), key = `${j.name} ${j.version}`; if (seen.has(key) || j.name.startsWith('@types/')) return
  const f = fs.readdirSync(d).filter((x) => /^(licen[cs]e|copying|notice)/i.test(x)).map((x) => fs.readFileSync(path.join(d, x), 'utf8').trim()).join('\n\n')
  seen.set(key, `${key}\nLicense: ${j.license ?? 'see below'}\n${j.homepage ?? ''}\n\n${f || `(No license file in the package. Author: ${typeof j.author === 'string' ? j.author : j.author?.name ?? 'see homepage'})`}`)
  for (const n of Object.keys(j.dependencies ?? {})) add(n, d)
}
for (const n of start) add(n, root)
// node-pty'nin Windows'ta yanında getirdiği programlar
const pty = path.join(root, 'node_modules/node-pty')
seen.set('winpty', `winpty (winpty.dll and winpty-agent.exe, shipped with node-pty)\nLicense: MIT\nhttps://github.com/rprichard/winpty\n\n${fs.readFileSync(path.join(pty, 'deps/winpty/LICENSE'), 'utf8').trim()}`)
seen.set('conpty', `Windows Terminal (conpty.dll and OpenConsole.exe, shipped with node-pty)\nLicense: MIT\nhttps://github.com/microsoft/terminal\n\nCopyright (c) Microsoft Corporation. All rights reserved.\n\n${/Permission is hereby granted[\s\S]*/.exec(fs.readFileSync(path.join(pty, 'LICENSE'), 'utf8'))[0].split(/\n\s*(?=Copyright|={5}|-{5}|The MIT)/)[0].trim()}`)
const head = 'TLK Studio includes the open source packages below.\nThese texts and the Electron and Chromium licenses are in the "licenses" folder of the installed program (on a Mac, in Contents/Resources).\nSpeech to text downloads whisper.cpp (MIT) and the Whisper model by OpenAI (MIT) on first use; they are not part of the installer. On a PC with an NVIDIA card the download also contains NVIDIA CUDA runtime libraries, under the NVIDIA CUDA Toolkit EULA.\n'
fs.writeFileSync(path.join(root, 'THIRD-PARTY.txt'), (head + [...seen.values()].map((x) => `\n${'='.repeat(78)}\n${x}\n`).join('')).replace(/\r\n?/g, '\n'))
console.log(seen.size, 'paket', [...seen.values()].filter((x) => x.includes('(No license file')).map((x) => x.split('\n').slice(0, 2).join(' ')))
