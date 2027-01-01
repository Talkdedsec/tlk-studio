import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { createRequire } from 'module'
const dil = createRequire(import.meta.url)('./tools/translate.cjs').plugin
const alias = { '@shared': resolve(__dirname, 'src/shared') }
export default defineConfig({
  main: { plugins: [dil(__dirname)], resolve: { alias }, build: { minify: true, rollupOptions: { external: ['node-pty'] } } },
  preload: { resolve: { alias }, build: { minify: true, rollupOptions: { output: { format: 'cjs', entryFileNames: 'index.cjs' } } } },
  renderer: { resolve: { alias }, build: { minify: true }, plugins: [dil(__dirname), react()] }
})
