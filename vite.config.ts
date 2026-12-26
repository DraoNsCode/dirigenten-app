import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { demoBackend } from './werkzeug/demo.mjs'
import { serviceWorker } from './werkzeug/service-worker.mjs'

// Stand der App (Zeitpunkt des Bauens, deutsche Zeit) – steht im Menü, damit man sieht, ob ein Update angekommen ist.
const stand = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin',
  dateStyle: 'short',
  timeStyle: 'short',
}).format(new Date())

export default defineConfig(({ mode }) => ({
  // Die App liegt auf GitHub Pages unter /dirigenten-app/
  base: '/dirigenten-app/',
  plugins: [react(), serviceWorker(), mode === 'demo' && demoBackend()],
  define: {
    __STAND__: JSON.stringify(stand),
  },
}))
