const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { getAuth } = require('firebase-admin/auth')
const { getFirestore } = require('firebase-admin/firestore')
if (
  process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
  process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080'
)
  throw Error('Émulateurs locaux obligatoires')
process.env.GCLOUD_PROJECT = 'demo-avas'
const { handle } = require('./api')
async function start() {
  const password = crypto.randomBytes(10).toString('hex')
  const db = getFirestore().doc('avasV2/ali')
  for (const role of ['admin', 'agent', 'comptable']) {
    const email = role + '@example.org'
    const { uid } = await getAuth()
      .createUser({ email, password })
      .catch(async (e) => {
        if (e.code !== 'auth/email-already-exists') throw e
        const old = await getAuth().getUserByEmail(email)
        return getAuth().updateUser(old.uid, { password })
      })
    await db
      .collection('users')
      .doc(uid)
      .set({
        email,
        name: role,
        role,
        active: true,
        zone: role === 'agent' ? 'A' : '',
      })
    console.log(email)
  }
  console.log('Mot de passe de cette simulation locale', password)
  const dir = path.join(__dirname, '../public')
  const mime = {
    js: 'text/javascript',
    html: 'text/html',
    png: 'image/png',
    css: 'text/css',
    webmanifest: 'application/manifest+json',
    svg: 'image/svg+xml',
    json: 'application/json',
  }
  http
    .createServer(async (req, res) => {
      try {
        if (req.method === 'POST' && req.url === '/api/avas') {
          let raw = ''
          req.setEncoding('utf8')
          for await (const chunk of req) raw += chunk
          const r = await handle(
            (req.headers.authorization || '').slice(7),
            JSON.parse(raw),
          )
          res.writeHead(r.code, { 'Content-Type': 'application/json' })
          return res.end(JSON.stringify(r.data))
        }
        const file = req.url === '/' ? 'index.html' : req.url.slice(1)
        if (!/^[a-z0-9.-]+$/i.test(file) || !fs.readdirSync(dir).includes(file))
          throw Error()
        let data = fs.readFileSync(path.join(dir, file))
        if (file === 'config.js')
          data =
            'export const firebaseConfig={apiKey:"demo",projectId:"demo-avas"}'
        if (file === 'cloud.js')
          data +=
            '\nimport {connectAuthEmulator} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";connectAuthEmulator(auth,"http://127.0.0.1:9099",{disableWarnings:true})'
        if (file === 'index.html')
          data = data
            .toString()
            .replace(
              '<body>',
              '<body><div style="padding:8px;text-align:center;background:#ffeac0;font-weight:700;font-size:13px">SIMULATION LOCALE · DONNÉES FICTIVES</div>',
            )
        res.writeHead(200, {
          'Content-Type': mime[file.split('.').pop()] || 'text/plain',
        })
        res.end(data)
      } catch {
        res.writeHead(404)
        res.end()
      }
    })
    .listen(8190, '127.0.0.1', () => console.log('http://127.0.0.1:8190'))
}
start().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
