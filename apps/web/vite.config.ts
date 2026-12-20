import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const previewsDir = path.join(rootDir, 'previews')

const ACTIVE_PREVIEW_CATEGORIES = [
  'herois',
  'inimigos',
  'variantes',
  'animacoes',
  'pecas',
  'equipamentos',
  'cenario',
] as const

const MIME_BY_EXT: Readonly<Record<string, string>> = {
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.js': 'application/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
}

const DRACO_DECODER_DIR = path.join(
  rootDir,
  'node_modules/three/examples/jsm/libs/draco/gltf',
)

const DRACO_DECODER_FILES = [
  'draco_decoder.js',
  'draco_decoder.wasm',
  'draco_wasm_wrapper.js',
] as const

function copyDracoDecoders(outDir: string): void {
  if (!fs.existsSync(DRACO_DECODER_DIR)) return
  const dstDir = path.join(outDir, 'draco')
  fs.mkdirSync(dstDir, { recursive: true })
  for (const filename of DRACO_DECODER_FILES) {
    const src = path.join(DRACO_DECODER_DIR, filename)
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(dstDir, filename))
    }
  }
}

function serveDracoDecodersPlugin(): Plugin {
  let resolvedOutDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'dist')
  let resolvedBase = '/'

  return {
    name: 'vigilia-draco-decoders',
    configResolved(config) {
      resolvedOutDir = path.resolve(config.root, config.build.outDir)
      resolvedBase = config.base.endsWith('/') ? config.base : `${config.base}/`
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url?.split('?')[0]
        if (!rawUrl) return next()
        const prefix = `${resolvedBase}draco/`
        if (!rawUrl.startsWith(prefix)) return next()

        const relPath = decodeURIComponent(rawUrl.slice(prefix.length))
        if (!DRACO_DECODER_FILES.includes(relPath as (typeof DRACO_DECODER_FILES)[number])) {
          return next()
        }
        const absPath = path.resolve(DRACO_DECODER_DIR, relPath)
        if (!absPath.startsWith(DRACO_DECODER_DIR + path.sep) || !fs.existsSync(absPath)) {
          return next()
        }
        const stat = fs.statSync(absPath)
        if (!stat.isFile()) return next()

        const ext = path.extname(absPath).toLowerCase()
        res.setHeader('Content-Type', MIME_BY_EXT[ext] ?? 'application/octet-stream')
        res.setHeader('Content-Length', String(stat.size))
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        fs.createReadStream(absPath).pipe(res)
      })
    },
    closeBundle() {
      copyDracoDecoders(resolvedOutDir)
    },
  }
}

function copyActivePreviewGlbs(outDir: string): void {
  if (!fs.existsSync(previewsDir)) return
  for (const category of ACTIVE_PREVIEW_CATEGORIES) {
    const srcDir = path.join(previewsDir, category)
    if (!fs.existsSync(srcDir)) continue
    const dstDir = path.join(outDir, 'previews', category)
    fs.mkdirSync(dstDir, { recursive: true })
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.glb')) continue
      fs.copyFileSync(path.join(srcDir, entry.name), path.join(dstDir, entry.name))
    }
  }
}

function servePreviewsPlugin(): Plugin {
  let resolvedOutDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'dist')
  let resolvedBase = '/'

  return {
    name: 'vigilia-previews-assets',
    configResolved(config) {
      resolvedOutDir = path.resolve(config.root, config.build.outDir)
      resolvedBase = config.base.endsWith('/') ? config.base : `${config.base}/`
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url?.split('?')[0]
        if (!rawUrl) return next()
        const prefix = `${resolvedBase}previews/`
        if (!rawUrl.startsWith(prefix)) return next()

        const relPath = decodeURIComponent(rawUrl.slice(prefix.length))
        const absPath = path.resolve(previewsDir, relPath)
        if (!absPath.startsWith(previewsDir + path.sep) || !fs.existsSync(absPath)) {
          return next()
        }
        const stat = fs.statSync(absPath)
        if (!stat.isFile()) return next()

        const ext = path.extname(absPath).toLowerCase()
        res.setHeader('Content-Type', MIME_BY_EXT[ext] ?? 'application/octet-stream')
        res.setHeader('Content-Length', String(stat.size))
        res.setHeader('Cache-Control', 'no-store, must-revalidate')
        fs.createReadStream(absPath).pipe(res)
      })
    },
    closeBundle() {
      copyActivePreviewGlbs(resolvedOutDir)
    },
  }
}

function clientLogBridgePlugin(): Plugin {
  return {
    name: 'vigilia-client-log-bridge',
    configureServer(server) {
      server.middlewares.use('/__dev_log', (req, res, next) => {
        if (req.method !== 'POST') return next()
        let raw = ''
        req.on('data', chunk => {
          raw += chunk
          if (raw.length > 64_000) raw = raw.slice(0, 64_000)
        })
        req.on('end', () => {
          try {
            const payload = JSON.parse(raw) as {
              level?: string
              message?: string
              stack?: string
              componentStack?: string
              timestamp?: string
            }
            const tag = (payload.level ?? 'info').toUpperCase()
            const time = payload.timestamp ?? new Date().toLocaleTimeString('pt-BR')
            const color =
              tag === 'CRASH' || tag === 'ERROR'
                ? '\x1b[31m'
                : tag === 'WARN'
                  ? '\x1b[33m'
                  : tag === 'NAV'
                    ? '\x1b[36m'
                    : '\x1b[32m'
            const reset = '\x1b[0m'
            console.log(`${color}[BROWSER ${tag} ${time}]${reset} ${payload.message ?? ''}`)
            if (payload.stack) {
              console.log(`${color}  stack:${reset}\n${payload.stack}`)
            }
            if (payload.componentStack) {
              console.log(`${color}  componentStack:${reset}${payload.componentStack}`)
            }
          } catch {
            // Ignora payload malformado
          }
          res.statusCode = 204
          res.end()
        })
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), servePreviewsPlugin(), serveDracoDecodersPlugin(), clientLogBridgePlugin()],
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'index.html'),
        'preview-floor-catalog': path.resolve(
          path.dirname(fileURLToPath(import.meta.url)),
          'preview-floor-catalog.html',
        ),
      },
    },
  },
  server: {
    host: '0.0.0.0',
    fs: {
      allow: [rootDir],
    },
    watch: {
      ignored: ['**/node_modules/**', '**/dist/**'],
    },
    proxy: {
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true,
      },
    },
  },
})
