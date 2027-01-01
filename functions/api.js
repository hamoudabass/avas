const { initializeApp } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')
const { getFirestore } = require('firebase-admin/firestore')
const {
  initial,
  apply,
  profile,
  view,
  types,
  Refusal,
  check,
} = require('./domain')
initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'ecocollect26' })
const pilot = getFirestore().doc('avasV2/ali')
const trial = process.env.AVAS_TRIAL
if (trial !== undefined && !/^essai-[a-f0-9]{16}$/.test(trial))
  throw Error('Identifiant d’essai non valide')
const root = trial ? getFirestore().doc('avasV2/' + trial) : pilot
const auth = getAuth()
const defaults = ['A', 'B', 'C', 'D'].map((id) => ({
  id,
  name: 'Secteur ' + id,
  district: 'Quartier Ali',
}))
let cache
async function execute(uid, a) {
  check(a && typeof a.op === 'string')
  const ref = pilot.collection('users').doc(uid)
  const current = (await ref.get()).data()
  check(current?.active === true, 'Profil AVAS absent ou suspendu')
  if (trial)
    check(a.op !== 'user', 'Les comptes sont en lecture seule pendant le test')
  const read = a.op === 'read'
  if (!read)
    check(/^[a-f0-9-]{36}$/.test(a.request), 'Identifiant de requête incorrect')
  // Ne jamais accepter un indicateur de provisionnement transmis par le navigateur.
  delete a.provisioned
  let created
  if (a.op === 'user' && !a.id) {
    check(current.role === 'admin')
    const previous = await root.collection('audit').doc(a.request).get()
    if (!previous.exists) {
      check(typeof a.email === 'string' && a.email.length < 241)
      created = await auth.createUser({
        email: a.email.trim(),
        displayName: a.name,
      })
      a.id = created.uid
      a.provisioned = true
    }
  }
  const output = await getFirestore().runTransaction(async (t) => {
    // Le document racine sérialise les opérations concurrentes du pilote.
    const version = await t.get(root)
    if (trial)
      check(
        version.data()?.scope === 'essai-ecocollect-v1',
        'Dossier de test absent',
      )
    const rev = version.data()?.version || 0
    // La console peut suspendre un compte, même entre deux révisions.
    const state = initial()
    for (const k of types) {
      if (k !== 'users' && cache?.rev === rev) {
        state[k] = cache.state[k].slice()
        continue
      }
      const snapshot = await t.get((k === 'users' ? pilot : root).collection(k))
      state[k] = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }))
    }
    for (const z of defaults)
      if (!state.zones.some((v) => v.id === z.id)) state.zones.push(z)
    profile(state, uid)
    let result = null,
      changed = false
    if (!read) {
      const prior = state.audit.find((e) => e.id === a.request)
      if (prior) {
        check(prior.actor === uid && prior.op === a.op)
        result = { id: prior.target }
      } else {
        const change = apply(state, uid, a)
        result = change.result
        changed = true
        t.set(
          root,
          { version: (version.data()?.version || 0) + 1 },
          { merge: true },
        )
        for (const { k, next, old } of change.changes) {
          if (trial) check(k !== 'users')
          const r = root.collection(k).doc(next.id)
          if (old) t.set(r, next)
          else t.create(r, next)
        }
      }
    }
    return { rev: rev + Number(changed), state, result }
  })
  cache = output
  return { state: view(output.state, uid), result: output.result }
}
async function handle(token, body) {
  try {
    const { uid } = await auth.verifyIdToken(token, true)
    return { code: 200, data: await execute(uid, body) }
  } catch (e) {
    if (e instanceof Refusal) return { code: 403, data: { error: e.message } }
    if (e.code === 'auth/email-already-exists')
      return {
        code: 409,
        data: {
          error:
            'Adresse déjà inscrite dans Authentication. Vérifiez le profil associé.',
        },
      }
    if (e.code?.startsWith('auth/'))
      return {
        code: 401,
        data: { error: 'Session ou adresse invalide. Reconnectez-vous.' },
      }
    console.error('Erreur AVAS', e.code || e.name)
    return {
      code: 500,
      data: {
        error:
          'Service indisponible. Vérifiez le journal avant de recommencer.',
      },
    }
  }
}
module.exports = { handle, execute }
