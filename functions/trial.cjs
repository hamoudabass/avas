// Serveur temporaire pour un essai distinct. Aucune modification des profils.
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { randomBytes } = require('node:crypto')
const { getFirestore } = require('firebase-admin/firestore')
const { getAuth } = require('firebase-admin/auth')
const { types } = require('./domain')
const id = process.argv[2] || 'essai-' + randomBytes(8).toString('hex')
if (!/^essai-[a-f0-9]{16}$/.test(id))
  throw Error('Identifiant de test incorrect')
const emulated =
  process.env.GCLOUD_PROJECT === 'demo-avas' &&
  process.env.FIRESTORE_EMULATOR_HOST === '127.0.0.1:8080' &&
  process.env.FIREBASE_AUTH_EMULATOR_HOST === '127.0.0.1:9099'
if (
  !emulated &&
  (process.env.FIRESTORE_EMULATOR_HOST ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST)
)
  throw Error('Configuration mixte refusée')
process.env.GCLOUD_PROJECT = emulated ? 'demo-avas' : 'ecocollect26'
process.env.AVAS_TRIAL = id
const { handle } = require('./api')
const db = getFirestore(),
  root = db.doc('avasV2/' + id)
const scope = 'essai-ecocollect-v1'
const mime = {
  js: 'text/javascript',
  html: 'text/html',
  png: 'image/png',
  css: 'text/css',
  webmanifest: 'application/manifest+json',
  svg: 'image/svg+xml',
  json: 'application/json',
}
const files = [
  'index.html',
  'main.js',
  'map.js',
  'main.css',
  'ali.json',
  'config.js',
  'cloud.js',
  'queue.js',
  'qr.js',
  'icon.svg',
  'icon192.png',
  'icon512.png',
]
function serve(file) {
  if (!files.includes(file)) throw Error('Ressource indisponible')
  const data = fs.readFileSync(path.join(__dirname, '../public', file))
  if (file === 'index.html')
    return data
      .toString()
      .replace(
        '<body>',
        '<body><div style="text-align:center;background:#ffe5aa;color:#362600;padding:10px;font-weight:bold">ESSAI · ' +
          id +
          ' · Aucun argent réel</div><style>#forgot,#install,[data-action="user"],[data-action="password"],[data-action="share"]{display:none!important}</style>',
      )
      .replace(/<link rel="manifest"[^>]*>/, '')
  if (file === 'queue.js')
    return data.toString().replace('avas-pending-v2', 'avas-pending-' + id)
  if (file === 'main.js')
    return data
      .toString()
      .replace("if ('serviceWorker' in navigator)", 'if (false)')
  if (file === 'cloud.js')
    return (
      data
        .toString()
        .replace("fetch('/api/avas'", "fetch('/api/avas/" + id + "'") +
      (emulated
        ? '\nimport {connectAuthEmulator} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";connectAuthEmulator(auth,"http://127.0.0.1:9099")'
        : '')
    )
  if (file === 'config.js' && emulated)
    return "export const firebaseConfig={projectId:'demo-avas',apiKey:'demo'}"
  return data
}
async function start() {
  const roles = new Set()
  const profiles = await db.collection('avasV2/ali/users').get()
  for (const p of profiles.docs) {
    const { role, active, email } = p.data()
    if (!active || !['admin', 'agent', 'comptable'].includes(role)) continue
    const user = await getAuth().getUser(p.id)
    if (
      user.disabled ||
      !email ||
      user.email?.toLowerCase() !== email.toLowerCase()
    )
      throw Error('Vérifier le compte ' + role)
    roles.add(role)
  }
  if (roles.size !== 3) throw Error('Les trois rôles doivent être actifs')
  console.log(
    'Correspondance des profils et comptes vérifiée. Projet',
    process.env.GCLOUD_PROJECT,
  )
  if (process.argv[2]) {
    if ((await root.get()).data()?.scope !== scope)
      throw Error('Dossier de test absent ou non reconnu')
  } else await root.create({ scope, version: 0, created: Date.now() })
  console.log('Dossier isolé : ' + root.path)
  console.log('Reprise : node functions/trial.cjs ' + id)
  if (process.argv[3] === '--bilan') {
    for (const k of types.filter((k) => k !== 'users')) {
      const rows = await root.collection(k).get()
      console.log(k, rows.size)
      if (k === 'payments')
        console.log(
          'Total fictif FDJ',
          rows.docs.reduce((n, p) => n + p.data().amount, 0),
        )
      if (k === 'batches')
        for (const b of rows.docs) {
          const { amount, status, gap } = b.data()
          console.log('Remise', amount, status, gap ?? 'non compté')
        }
    }
    return
  }
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    try {
      const url = new URL(req.url, 'http://localhost')
      if (req.method === 'POST' && url.pathname === '/api/avas/' + id) {
        if (!req.headers['content-type']?.startsWith('application/json'))
          throw Error()
        let raw = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          raw += chunk
          if (raw.length > 16000) throw Error()
        }
        const result = await handle(
          (req.headers.authorization || '').replace(/^Bearer /, ''),
          JSON.parse(raw),
        )
        res.writeHead(result.code, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify(result.data))
      }
      if (req.method !== 'GET') throw Error()
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
      const data = serve(file)
      res.writeHead(200, { 'Content-Type': mime[file.split('.').pop()] })
      res.end(data)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  server.listen(8081, '127.0.0.1', () =>
    console.log('Essai : http://127.0.0.1:8081'),
  )
}
start().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
