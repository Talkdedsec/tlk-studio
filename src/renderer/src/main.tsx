import { createRoot } from 'react-dom/client'
import { App } from './App'
import { boot, fail } from './store'
import { MAC, WINDOWS } from './os'
import './styles.css'
document.documentElement.dataset.os = MAC ? 'mac' : WINDOWS ? 'win' : 'linux'
boot().then(() => createRoot(document.getElementById('root')!).render(<App />)).catch((e) => { document.getElementById('root')!.textContent = 'TLK Studio açılamadı: ' + (e?.message ?? e); fail(e) })
