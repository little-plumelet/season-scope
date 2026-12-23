import { defineConfig } from 'vite'
import { crx } from '@crxjs/vite-plugin'
import manifest from './manifest.json'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const buildOutDir = mode === 'qa' ? 'dist-qa' : 'dist'
  const extensionManifest = {
    ...manifest,
    ...(mode === 'qa' && {
      name: 'seasonScope QA',
      action: { ...manifest.action, default_title: 'Open seasonScope QA' },
    }),
    ...(command === 'serve' && {
      // CRXJS discovers development pages through the manifest.
      options_ui: { page: 'index.html', open_in_tab: true },
    }),
  }
  return {
    // CRX already wires extension-page runtime in dev.
    // Keep config minimal to avoid duplicate refresh/runtime injections.
    plugins: [crx({ manifest: extensionManifest })],
    build: {
      outDir: command === 'serve' ? 'dist-dev' : buildOutDir,
      license: { fileName: 'THIRD-PARTY-LICENSES.md' },
      rollupOptions: {
        // The action no longer declares a popup, so CRX cannot infer the app page.
        // Keep the full-page SPA as an explicit extension build entry.
        input: {
          app: 'index.html',
        },
      },
    },
    server: {
      port: 5173,
      strictPort: true,
      host: 'localhost',
      fs: {
        deny: [
          '.env',
          '.env.*',
          '*.{crt,pem,key}',
          '**/.git/**',
          '**/*.local',
          '**/AGENTS.local.md',
          '**/*roadmap*.md',
          '**/release/**',
          '**/releases/**',
          '**/releases-qa/**',
        ],
      },
      hmr: {
        port: 5173,
      },
    },
  }
})
