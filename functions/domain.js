const { randomBytes } = require('node:crypto')
const types = [
  'users',
  'zones',
  'months',
  'homes',
  'visits',
  'payments',
  'batches',
  'issues',
  'audit',
]
const initial = () => Object.fromEntries(types.map((k) => [k, []]))
const key = () => randomBytes(8).toString('hex').toUpperCase()
class Refusal extends Error {}
function check(v, msg = 'Accès refusé') {
  if (!v) throw new Refusal(msg)
}
function text(v, max = 100, optional = false) {
  check(
    typeof v === 'string' && v.trim().length <= max && (optional || v.trim()),
    'Texte absent ou trop long',
  )
  return v.trim()
}
function choice(value, allowed) {
  check(allowed.includes(value), 'Valeur non autorisée')
  return value
}
function money(v, min = 0, max = 1000000) {
  check(Number.isSafeInteger(v) && v >= min && v <= max, 'Montant incorrect')
  return v
}
const find = (s, k, id) => s[k].find((x) => x.id === id)
function get(s, k, id) {
  const x = find(s, k, id)
  check(x, 'Référence introuvable')
  return x
}
const sum = (rows) => rows.reduce((n, p) => n + p.amount, 0)
const canSee = (me, h) =>
  me.role !== 'agent' || (h.agent ? h.agent === me.id : h.zone === me.zone)
function profile(s, uid) {
  const u = find(s, 'users', uid)
  check(
    u?.active === true && ['admin', 'agent', 'comptable'].includes(u.role),
    'Compte sans habilitation AVAS',
  )
  return u
}
function view(s, uid) {
  const me = profile(s, uid)
  if (me.role === 'admin') return { ...s, me }
  if (me.role === 'comptable') return { ...s, me, audit: [] }
  const homes = s.homes.filter((h) => canSee(me, h)),
    ids = new Set(homes.map((h) => h.id))
  return {
    me,
    homes,
    users: [me],
    zones: s.zones.filter(
      (z) => z.id === me.zone || homes.some((h) => h.zone === z.id),
    ),
    months: s.months,
    visits: s.visits.filter((v) => ids.has(v.home)),
    payments: s.payments.filter((p) => p.agent === uid || ids.has(p.home)),
    batches: s.batches.filter((b) => b.agent === uid),
    issues: s.issues.filter((i) => i.author === uid),
    audit: [],
  }
}
function apply(s, uid, a, now = Date.now()) {
  const me = profile(s, uid),
    admin = me.role === 'admin',
    agent = me.role === 'agent',
    accountant = me.role === 'comptable'
  const day = new Date(now + 10800000).toISOString().slice(0, 10)
  const changes = []
  function put(k, x) {
    const old = find(s, k, x.id),
      next = { ...x, updated: now }
    if (old) s[k][s[k].indexOf(old)] = next
    else s[k].push(next)
    changes.push({ k, old: old || null, next })
    return next
  }
  const open = (m) => check(get(s, 'months', m).open, 'Campagne fermée')
  const paid = (home, m) =>
    sum(s.payments.filter((p) => p.home === home && p.month === m))
  const role = (id) => get(s, 'users', id)
  const why = () => text(a.reason, 400)
  let result
  switch (a.op) {
    case 'user': {
      check(admin && a.id !== uid)
      const old = find(s, 'users', a.id)
      check(old || a.provisioned === true)
      const r = choice(a.role, ['admin', 'agent', 'comptable'])
      const zone = r === 'agent' ? get(s, 'zones', a.zone).id : ''
      if (old && old.role === 'agent' && r !== 'agent') {
        check(
          !s.payments.some((p) => p.agent === old.id && !p.batch) &&
            !s.batches.some(
              (b) => b.agent === old.id && b.status !== 'Validée',
            ),
          'Régler la caisse avant de changer le rôle de cet agent',
        )
      }
      result = put('users', {
        id: a.id,
        name: text(a.name, 70),
        email: old?.email || text(a.email, 240),
        role: r,
        zone,
        active: a.active === true,
        created: old?.created || now,
      })
      break
    }
    case 'zone': {
      check(admin)
      const id = text(a.id, 12).toUpperCase()
      check(/^[A-Z0-9-]+$/.test(id), 'Code de secteur invalide')
      result = put('zones', {
        id,
        name: text(a.name, 60),
        district: text(a.district, 60),
      })
      break
    }
    case 'month': {
      check(
        admin && /^20\d\d-(0[1-9]|1[0-2])$/.test(a.id),
        'Campagne incorrecte',
      )
      const old = find(s, 'months', a.id)
      if (old && a.open === false) {
        check(
          !s.payments.some(
            (p) =>
              p.month === a.id &&
              (!p.batch || get(s, 'batches', p.batch).status !== 'Validée'),
          ),
          'Clôturer les caisses du mois',
        )
        check(
          !s.issues.some(
            (i) =>
              i.payment &&
              get(s, 'payments', i.payment).month === a.id &&
              i.status === 'Ouverte',
          ),
          'Traiter les corrections en attente',
        )
      }
      result = put('months', {
        id: a.id,
        fee: old?.fee || money(a.fee, 1),
        open: a.open === true,
      })
      break
    }
    case 'home': {
      check(admin || agent)
      const old = a.id ? get(s, 'homes', a.id) : null
      check(admin || !old)
      const zone = get(s, 'zones', a.zone).id
      check(admin || zone === me.zone)
      const building = text(a.building, 30).toUpperCase()
      check(/^(G[0-9]{4}|M-[A-Z0-9-]+)$/.test(building), 'Bâtiment incorrect')
      if (building[0] === 'M') {
        const existing = s.homes.find(
          (h) => h.building === building && h.id !== old?.id,
        )
        check(
          !existing ||
            (existing.zone === zone &&
              existing.lat === a.lat &&
              existing.lng === a.lng),
          'Coordonnées incohérentes pour ce bâtiment',
        )
      }
      if (building[0] === 'G') {
        const n = Number(building.slice(1))
        check(
          n >= 1 &&
            n <= 1346 &&
            zone === (n <= 214 ? 'A' : n <= 566 ? 'B' : n <= 968 ? 'C' : 'D'),
          'Bâtiment hors secteur',
        )
      }
      const assign = admin && a.agent ? a.agent : ''
      if (assign)
        check(
          role(assign).active &&
            role(assign).role === 'agent' &&
            role(assign).zone === zone,
          'Affectation incorrecte',
        )
      const name = text(a.name, 80),
        phone = text(a.phone || '', 25, true)
      check(
        !s.homes.some(
          (h) =>
            h.id !== old?.id &&
            !h.archived &&
            h.building === building &&
            h.name.toLowerCase() === name.toLowerCase(),
        ),
        'Ce foyer existe déjà',
      )
      check(
        Number.isFinite(a.lat) &&
          Number.isFinite(a.lng) &&
          Math.abs(a.lat - 11.155) < 0.1 &&
          Math.abs(a.lng - 42.71) < 0.1,
        'Coordonnées à vérifier',
      )
      const h = {
        id: old?.id || key(),
        ref:
          old?.ref || zone + '-' + String(s.homes.length + 1).padStart(4, '0'),
        name,
        phone,
        zone,
        building,
        lat: a.lat,
        lng: a.lng,
        accuracy: typeof a.accuracy === 'number' ? a.accuracy : null,
        agent: assign,
        kind: text(a.kind, 50),
        notes: text(a.notes || '', 300, true),
        exempt: admin && a.exempt === true,
        archived: admin && a.archived === true,
        created: old?.created || now,
        author: old?.author || uid,
      }
      result = put('homes', h)
      break
    }
    case 'visit': {
      check(agent)
      const h = get(s, 'homes', a.home)
      check(canSee(me, h) && !h.archived, 'Foyer hors affectation ou archivé')
      open(a.month)
      const m = get(s, 'months', a.month)
      const amount = money(a.amount),
        before = paid(h.id, m.id)
      check(
        !amount || (!h.exempt && before + amount <= m.fee),
        'Montant supérieur au solde ou foyer exempté',
      )
      check(
        a.expected === before,
        'Solde modifié depuis la saisie. Actualisez la fiche.',
      )
      if (h.exempt) check(!amount, 'Foyer exempté')
      const status = amount
        ? before + amount === m.fee
          ? 'Payé'
          : 'Partiel'
        : choice(a.status, [
            'Absent',
            'Reporté',
            'Refus',
            'Inhabité',
            'Impayé',
            'Visité',
          ])
      const next = text(a.next || '', 10, true)
      if (next) check(/^20\d\d-\d\d-\d\d$/.test(next), 'Date invalide')
      const common = {
        home: h.id,
        agent: uid,
        month: m.id,
        created: now,
        day,
        zone: h.zone,
      }
      const visit = put('visits', {
        ...common,
        observedAt: Number.isSafeInteger(a.observedAt) ? a.observedAt : now,
        id: key(),
        status,
        next,
        service: choice(a.service, ['Non vérifié', 'Ramassé', 'Non ramassé']),
        notes: text(a.notes || '', 300, true),
      })
      result = amount
        ? put('payments', {
            ...common,
            id: key(),
            visit: visit.id,
            amount,
            original: amount,
            batch: '',
            fee: m.fee,
            balance: m.fee - before - amount,
          })
        : visit
      break
    }
    case 'submit': {
      check(agent)
      const rows = s.payments.filter((p) => p.agent === uid && !p.batch)
      check(
        rows.length && sum(rows) === a.expected,
        'Total modifié ou caisse vide',
      )
      check(
        !s.issues.some(
          (i) => i.status === 'Ouverte' && rows.some((p) => p.id === i.payment),
        ),
        'Correction en attente',
      )
      result = put('batches', {
        id: key(),
        agent: uid,
        amount: sum(rows),
        count: rows.length,
        status: 'Soumise',
        day,
        created: now,
      })
      rows.forEach((p) => put('payments', { ...p, batch: result.id }))
      break
    }
    case 'count': {
      const b = get(s, 'batches', a.id)
      check(accountant && b.agent !== uid && b.status !== 'Validée')
      const cash = money(a.cash, 0, 1000000000),
        gap = cash - b.amount
      const note = gap || b.status === 'Écart' ? why() : ''
      result = put('batches', {
        ...b,
        cash,
        gap,
        checked: now,
        by: uid,
        note,
        status: gap ? 'Écart' : 'Validée',
      })
      const issue = s.issues.find((i) => i.batch === b.id)
      if (gap || issue)
        put('issues', {
          ...issue,
          id: issue?.id || key(),
          author: uid,
          batch: b.id,
          created: issue?.created || now,
          status: gap ? 'Ouverte' : 'Résolue',
          reason: note,
          kind: 'Écart de caisse',
        })
      break
    }
    case 'issue': {
      const p = a.payment ? get(s, 'payments', a.payment) : null
      if (p) {
        check(!agent || p.agent === uid)
        check(
          !p.batch,
          'Remise déjà soumise. Signalez une anomalie pour régularisation.',
        )
        open(p.month)
        check(
          !s.issues.some((i) => i.payment === p.id && i.status === 'Ouverte'),
          'Correction déjà en attente',
        )
      }
      result = put('issues', {
        id: key(),
        author: uid,
        created: now,
        kind: p ? 'Correction' : 'Signalement',
        reason: why(),
        status: 'Ouverte',
        payment: p?.id || '',
        amount: p ? money(a.amount) : 0,
      })
      break
    }
    case 'resolve': {
      const i = get(s, 'issues', a.id)
      check(typeof a.approve === 'boolean')
      check(accountant && !i.batch && i.status === 'Ouverte')
      if (i.payment && a.approve) {
        const p = get(s, 'payments', i.payment)
        check(
          uid !== i.author && uid !== p.agent && !p.batch,
          'Un autre comptable doit valider cette correction',
        )
        open(p.month)
        check(
          paid(p.home, p.month) - p.amount + i.amount <= p.fee,
          'Dépassement du tarif',
        )
        put('payments', {
          ...p,
          amount: i.amount,
          correction: i.id,
          balance: p.fee - paid(p.home, p.month) + p.amount - i.amount,
        })
      }
      result = put('issues', {
        ...i,
        by: uid,
        resolution: why(),
        status: a.approve ? 'Résolue' : 'Rejetée',
      })
      break
    }
    default:
      throw new Refusal('Opération inconnue')
  }
  const first = changes[0]
  const audit = {
    id: a.request,
    actor: uid,
    op: a.op,
    created: now,
    entity: first.k,
    target: first.next.id,
    before: first.old,
    after: first.next,
  }
  if (a.op === 'resolve' && changes.length > 1) audit.decision = result
  put('audit', audit)
  return { changes, result }
}
module.exports = { initial, apply, profile, view, types, Refusal, check }
