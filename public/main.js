import * as map from './map.js'
import * as queue from './queue.js'
import { drawQR } from './qr.js'
const $ = (id) => document.getElementById(id)
const show = (id, on = true) => ($(id).hidden = !on)
const html = (id, v) => ($(id).innerHTML = v)
const e = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const today = () => new Date(Date.now() + 10800000).toISOString().slice(0, 10)
const date = (v) =>
  v
    ? new Date(v).toLocaleString('fr-FR', {
        timeZone: 'Africa/Djibouti',
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : '—'
const fdj = (n) => Number(n).toLocaleString('fr-FR') + ' FDJ'
const sum = (rows) => rows.reduce((n, p) => n + p.amount, 0)
const btn = (op, label, id = '', cls = 'light') =>
  `<button type="button" class="${cls}" data-action="${op}" data-id="${e(id)}">${e(label)}</button>`
const field = (label, name, v = '', type = 'text', extra = 'required') =>
  `<label>${e(label)}<input name="${name}" type="${type}" value="${e(v)}" ${extra}></label>`
const select = (label, name, values, v) =>
  `<label>${e(label)}<select name="${name}">${options(values, v)}</select></label>`
function options(values, v) {
  return values
    .map((z) => {
      let [id, label] = Array.isArray(z) ? z : [z, z]
      return `<option value="${e(id)}" ${id === v ? 'selected' : ''}>${e(label)}</option>`
    })
    .join('')
}
const row = (...cells) => '<div class="row">' + cells.join('') + '</div>'
const cards = (items) =>
  '<div class="cards">' +
  items
    .map(([l, n]) => `<article>${e(l)}<strong>${e(n)}</strong></article>`)
    .join('') +
  '</div>'
const table = (labels, rows) =>
  `<div class="scroll"><table><thead><tr>${labels.map((l) => '<th>' + e(l) + '</th>').join('')}</tr></thead><tbody>${rows.map((cells) => '<tr>' + cells.map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('') || '<tr><td colspan="12">Aucune donnée pour cette sélection.</td></tr>'}</tbody></table></div>`
const roles = {
  admin: 'Administration',
  agent: 'Collecteur',
  comptable: 'Comptable',
}
let cloud,
  s,
  me,
  month,
  page = 'Bilan',
  admin,
  agent,
  accountant,
  task,
  busy = false,
  stream,
  timer,
  deferred,
  seq = 0,
  pending = [],
  reportRows = [],
  formRequest,
  filterZone = '',
  filterStatus = '',
  filterText = '',
  mapStatus = '',
  near = null
const lookup = (k, id) => s[k].find((v) => v.id === id)
const person = (id) => lookup('users', id)?.name || 'Autre agent'
const ref = (id) => lookup('homes', id)?.ref || id
const active = () => s.homes.filter((h) => !h.archived)
const users = () => s.users.filter((u) => u.role === 'agent')
const zones = () => s.zones.map((z) => [z.id, z.district + ' · ' + z.name])
const campaign = () => lookup('months', month)
const payments = () => s.payments.filter((p) => p.month === month)
const own = () => s.payments.filter((p) => p.agent === me.id)
const loose = () => own().filter((p) => !p.batch)
const statusColors = {
  Payé: '#67bd87',
  Impayé: '#f38471',
  Absent: '#f6cf58',
  Partiel: '#ff9e4f',
  Reporté: '#bc99f5',
  Exempté: '#67b2ee',
  Refus: '#696466',
  'Non visité': '#d4d8cd',
  Inhabité: '#a78066',
  Visité: '#90c9c3',
}
function metrics(h) {
  const paid = sum(payments().filter((p) => p.home === h.id))
  const due = h.exempt ? 0 : campaign()?.fee || 0
  const last = s.visits.find((v) => v.home === h.id && v.month === month)
  const status = h.exempt
    ? 'Exempté'
    : paid
      ? paid >= due
        ? 'Payé'
        : 'Partiel'
      : ['Payé', 'Partiel'].includes(last?.status)
        ? 'Impayé'
        : last?.status || 'Non visité'
  return { paid, due, last, status, left: Math.max(0, due - paid) }
}
function badge(status) {
  return `<span class="badge" style="background:${statusColors[status] || '#e7ede9'};color:${status === 'Refus' ? 'white' : '#142d25'}">${e(status)}</span>`
}
function warn(m) {
  if ($('modal').open) {
    $('alert').textContent = m
    return
  }
  clearTimeout(timer)
  $('error').textContent = m
  show('error')
  timer = setTimeout(() => show('error', false), 8000)
}
async function run(fn) {
  if (busy) return
  busy = true
  show('error', false)
  $('alert').textContent = ''
  try {
    await fn()
  } catch (err) {
    warn(
      err.code?.startsWith('auth/')
        ? 'Compte, mot de passe ou service Authentication à vérifier.'
        : err instanceof TypeError
          ? 'Connexion impossible. Vérifiez le réseau.'
          : err.message,
    )
  } finally {
    busy = false
  }
}
function modal(title, body, fn, label = 'Enregistrer') {
  stop()
  task = fn
  formRequest = crypto.randomUUID()
  $('alert').textContent = ''
  html(
    'content',
    '<h2>' +
      e(title) +
      '</h2>' +
      (fn
        ? '<form method="dialog" id="edit">' +
          body +
          '<p><button>' +
          e(label) +
          '</button></p></form>'
        : body),
  )
  if (!$('modal').open) $('modal').showModal()
  $('modal').scrollTop = 0
}
const close = () => $('modal').close()
$('modal').onclose = () => {
  stop()
  task = null
}
document.addEventListener('submit', (ev) => {
  if (ev.target !== $('edit')) return
  ev.preventDefault()
  const values = Object.fromEntries(new FormData(ev.target))
  run(() => task(values))
})
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-action]')
  if (b) run(() => act(b.dataset.action, b.dataset.id))
})
function network() {
  $('online').textContent = navigator.onLine ? '● En ligne' : '○ Hors ligne'
}
network()
window.onoffline = network
window.ononline = () => {
  network()
  if (me && pending.length) run(sync)
}
window.addEventListener('beforeinstallprompt', (ev) => {
  ev.preventDefault()
  deferred = ev
  show('install')
})
$('install').onclick = async () => {
  await deferred.prompt()
  show('install', false)
}
if ('serviceWorker' in navigator)
  navigator.serviceWorker
    .register('./sw.js')
    .catch(() => warn('Cache indisponible'))
$('reveal').onclick = () => {
  const hide = $('password').type === 'text'
  $('password').type = hide ? 'password' : 'text'
  $('reveal').textContent = hide ? 'Afficher' : 'Masquer'
}
$('forgot').onclick = () =>
  run(async () => {
    if (!$('email').reportValidity()) return
    await (await import('./cloud.js')).reset($('email').value.trim())
    warn('Si ce compte existe, consultez votre messagerie.')
  })
$('auth').onsubmit = (ev) => {
  ev.preventDefault()
  run(async () => {
    $('enter').disabled = true
    try {
      cloud = await import('./cloud.js')
      const response = await cloud.login(
        $('email').value.trim(),
        $('password').value,
      )
      await mapReady
      await receive(response)
      show('login', false)
      show('workspace')
      show('logout')
    } finally {
      $('enter').disabled = false
      $('password').value = ''
    }
  })
}
$('logout').onclick = () =>
  run(async () => {
    await cloud.logout()
    location.reload()
  })
$('reload').onclick = () => run(refresh)
$('period').onchange = () => {
  month = $('period').value
  render()
}
const mapReady = map
  .initMap((id) => run(() => building(id)), warn)
  .then(() => {
    const area = $('map').cloneNode(true)
    for (const el of [area, ...area.querySelectorAll('[id]')])
      el.removeAttribute('id')
    area.setAttribute('viewBox', '810 70 320 180')
    area.setAttribute('preserveAspectRatio', 'xMidYMid slice')
    $('pattern').append(area)
  })
  .catch(() => warn('Carte indisponible. Rechargez le site.'))
async function receive(r) {
  s = r.state
  me = s.me
  admin = me.role === 'admin'
  agent = me.role === 'agent'
  accountant = me.role === 'comptable'
  document.body.classList.toggle('agent', agent)
  $('who').textContent = me.name + ' · ' + roles[me.role]
  s.months.sort((a, b) => b.id.localeCompare(a.id))
  for (const k of ['visits', 'payments', 'audit', 'issues', 'batches'])
    s[k].sort((a, b) => b.created - a.created)
  if (!campaign())
    month = s.months.find((m) => m.open)?.id || s.months[0]?.id || ''
  html(
    'period',
    options(
      s.months.length
        ? s.months.map((m) => [m.id, m.id + (m.open ? '' : ' · close')])
        : [['', 'Aucune campagne']],
      month,
    ),
  )
  pending = agent ? await queue.list(me.id) : []
  render()
}
async function refresh() {
  await receive(await cloud.request({ op: 'read' }))
}
async function send(a, request = crypto.randomUUID()) {
  const r = await cloud.request({ ...a, request })
  await receive(r)
  return r.result
}
async function submit(a) {
  const result = await send(a, formRequest)
  close()
  return result
}
function render() {
  const nav = agent
    ? ['Bilan', 'Carte', 'Collecter', 'Foyers', 'Caisse']
    : admin
      ? [
          'Bilan',
          'Équipe',
          'Secteurs',
          'Campagnes',
          'Foyers',
          'Carte',
          'Paiements',
          'Caisses',
          'Anomalies',
          'Rapports',
          'Audit',
        ]
      : [
          'Bilan',
          'Caisses',
          'Paiements',
          'Anomalies',
          'Foyers',
          'Carte',
          'Équipe',
          'Rapports',
        ]
  if (!nav.includes(page) && !(agent && page === 'Anomalies')) page = 'Bilan'
  html(
    'nav',
    nav.map((n) => btn('go', n, n, n === page ? '' : 'light')).join(''),
  )
  html(
    'pending',
    pending.length
      ? row(
          pending.length + ' visite(s) provisoire(s)',
          btn('queue', 'Vérifier'),
          btn('sync', 'Synchroniser'),
        )
      : '',
  )
  show('plan', page === 'Carte')
  html('houses', '')
  html('page', '<h2>' + e(page === 'Bilan' ? 'Vue d’ensemble' : page) + '</h2>')
  const renderers = {
    Bilan: dashboard,
    Carte: plan,
    Foyers: homes,
    Équipe: team,
    Secteurs: sectors,
    Campagnes: months,
    Paiements: journal,
    Caisse: cash,
    Caisses: cash,
    Anomalies: issues,
    Rapports: reports,
    Audit: audit,
  }
  renderers[page]()
}
function append(body) {
  $('page').insertAdjacentHTML('beforeend', body)
}
function dashboard() {
  const hs = active(),
    ms = hs.map(metrics),
    due = ms.reduce((n, v) => n + v.due, 0),
    paid = ms.reduce((n, v) => n + v.paid, 0)
  const ps = payments().filter((p) => !agent || p.agent === me.id)
  const settled = ps.filter(
    (p) => lookup('batches', p.batch)?.status === 'Validée',
  )
  if (campaign())
    append(
      '<p>' +
        e(month) +
        ' · ' +
        fdj(campaign().fee) +
        ' par foyer · ' +
        (agent
          ? 'Chiffres des foyers accessibles et de votre caisse personnelle'
          : 'Campagne ' + (campaign().open ? 'ouverte' : 'close')) +
        '</p>',
    )
  if (!campaign())
    append(
      '<article>La première campagne doit être ouverte par l’administration.</article>',
    )
  append(
    cards([
      ['Foyers actifs', hs.length],
      ['Visités ce mois', ms.filter((m) => m.last).length],
      ['Soldés', ms.filter((m) => m.status === 'Payé').length],
      ['À recouvrer', fdj(ms.reduce((n, m) => n + m.left, 0))],
      ['Encaissements', fdj(sum(ps))],
      ['Remises validées', fdj(sum(settled))],
      ['Exemptés', ms.filter((m) => m.status === 'Exempté').length],
      ['Partiels', ms.filter((m) => m.status === 'Partiel').length],
      ['Non visités', ms.filter((m) => !m.last).length],
      ['Attendu · foyers actifs', fdj(due)],
      ['Recouvrement', due ? Math.round((100 * paid) / due) + ' %' : '—'],
      ['À valider ou remettre', fdj(sum(ps) - sum(settled))],
    ]),
  )
  if (agent) {
    append(
      '<h3>Aujourd’hui · ' +
        today() +
        '</h3>' +
        cards([
          [
            'Passages',
            s.visits.filter((v) => v.agent === me.id && v.day === today())
              .length,
          ],
          ['Encaissé', fdj(sum(own().filter((p) => p.day === today())))],
        ]),
    )
    append(
      row(
        btn('go', 'Nouvelle visite', 'Collecter', ''),
        btn('go', 'Ma carte', 'Carte'),
        btn('go', 'Ma caisse · ' + fdj(sum(loose())), 'Caisse'),
      ),
    )
    const todo = hs
      .filter((h) => metrics(h).left)
      .sort((a, b) =>
        (metrics(a).last?.next || '9999').localeCompare(
          metrics(b).last?.next || '9999',
        ),
      )
    append('<h3>Prochains passages</h3>' + homeTable(todo.slice(0, 20)))
  } else {
    append(
      '<h3>Collecteurs · ' +
        e(month) +
        '</h3>' +
        table(
          ['Agent', 'Visites', 'Encaissements', 'Validés', 'À remettre'],
          users().map((u) => {
            const p = ps.filter((v) => v.agent === u.id)
            return [
              e(u.name),
              s.visits.filter((v) => v.agent === u.id && v.month === month)
                .length,
              fdj(sum(p)),
              fdj(sum(settled.filter((v) => v.agent === u.id))),
              fdj(sum(p.filter((v) => !v.batch))),
            ]
          }),
        ),
    )
  }
}
function team() {
  if (admin) append(btn('user', 'Ajouter un employé', '', ''))
  append(
    table(
      [
        'Employé',
        'Fonction',
        'Secteur',
        'État',
        'Dernière opération',
        'Actions',
      ],
      s.users.map((u) => [
        e(u.name) + '<br>' + e(u.email),
        roles[u.role],
        e(u.zone || '—'),
        u.active ? 'Actif' : 'Suspendu',
        date(
          Math.max(
            0,
            ...[...s.visits, ...s.audit]
              .filter((v) => (v.actor || v.agent) === u.id)
              .map((v) => v.created),
          ),
        ),
        btn('history', 'Activité', u.id) +
          (admin && u.id !== me.id
            ? btn('user', 'Modifier', u.id) +
              btn('password', 'Réinitialiser', u.id)
            : ''),
      ]),
    ),
  )
}
function employee(id) {
  const u = lookup('users', id) || {}
  modal(
    id ? 'Modifier le profil' : 'Nouvel employé',
    field('Nom', 'name', u.name) +
      field('E-mail', 'email', u.email, 'email', id ? 'readonly' : 'required') +
      select('Rôle', 'role', Object.entries(roles), u.role || 'agent') +
      select('Secteur des collecteurs', 'zone', zones(), u.zone) +
      select(
        'Compte',
        'active',
        ['Actif', 'Suspendu'],
        u.active === false ? 'Suspendu' : 'Actif',
      ),
    async (v) => {
      await submit({ ...v, id, op: 'user', active: v.active === 'Actif' })
      if (!id) {
        try {
          await cloud.reset(v.email)
          warn('Compte créé. Lien de définition du mot de passe demandé.')
        } catch {
          warn('Profil créé. Utilisez Réinitialiser pour renvoyer le lien.')
        }
      }
    },
  )
}
function sectors() {
  append(
    btn('zone', 'Nouveau secteur', '', '') +
      table(
        ['Quartier', 'Secteur', 'Foyers', 'Actions'],
        s.zones.map((z) => [
          e(z.district),
          e(z.name),
          active().filter((h) => h.zone === z.id).length,
          btn('zone', 'Modifier', z.id),
        ]),
      ),
  )
}
function months() {
  append(
    btn('month', 'Ouvrir une campagne', '', '') +
      table(
        ['Campagne', 'Tarif', 'Statut', 'Actions'],
        s.months.map((m) => [
          m.id,
          fdj(m.fee),
          m.open ? 'Ouverte' : 'Close',
          btn('toggleMonth', m.open ? 'Clôturer' : 'Rouvrir', m.id),
        ]),
      ),
  )
}
function homeTable(hs) {
  return table(
    ['Référence', 'Foyer', 'Bâtiment', 'État', 'Reste', 'Actions'],
    hs.map((h) => {
      const m = metrics(h)
      return [
        e(h.ref),
        e(h.name),
        e(h.building),
        h.archived ? 'Archivé' : badge(m.status),
        fdj(m.left),
        btn('details', 'Fiche', h.id) +
          (agent && !h.archived ? btn('visit', 'Visite', h.id, '') : ''),
      ]
    }),
  )
}
function homes() {
  append(
    row(
      '<input placeholder="Nom, téléphone, code…" aria-label="Recherche" id="search">',
      select('Secteur', 'zone', [['', 'Tous'], ...zones()], filterZone),
      select(
        'État',
        'status',
        ['', ...Object.keys(statusColors), 'Archivé', 'Avec solde'],
        filterStatus,
      ),
      btn('near', 'À proximité'),
      !accountant ? btn('go', 'Ajouter sur la carte', 'Carte', '') : '',
    ) + '<div id="homeList"></div>',
  )
  $('search').value = filterText
  const zone = document.querySelector('[name=zone]'),
    status = document.querySelector('[name=status]')
  const update = () => {
    filterText = $('search').value
    filterZone = zone.value
    filterStatus = status.value
    const hs = s.homes.filter(
      (h) =>
        (!filterZone || h.zone === filterZone) &&
        [h.ref, h.name, h.phone, h.building, h.id]
          .join(' ')
          .toLowerCase()
          .includes(filterText.toLowerCase()) &&
        (filterStatus === 'Archivé'
          ? h.archived
          : !h.archived &&
            (!filterStatus ||
              (filterStatus === 'Avec solde'
                ? metrics(h).left
                : metrics(h).status === filterStatus))),
    )
    if (near) {
      const dist = (h) =>
        Math.hypot(h.lat - near.latitude, h.lng - near.longitude)
      hs.sort((a, b) => dist(a) - dist(b))
    }
    html(
      'homeList',
      '<p>' +
        hs.length +
        ' foyer(s)' +
        (near ? ' · proximité croissante' : '') +
        '</p>' +
        homeTable(hs),
    )
  }
  $('search').oninput = zone.onchange = status.onchange = update
  update()
}
function plan() {
  append(
    row(
      select(
        'Afficher',
        'mapStatus',
        [['', 'Tous les foyers'], ...Object.keys(statusColors)],
        mapStatus,
      ),
      !accountant ? btn('manual', 'Bâtiment manquant', '', '') : '',
    ) +
      '<p>' +
      Object.keys(statusColors).map(badge).join(' ') +
      ' · Plusieurs états en bleu foncé.</p>',
  )
  const sel = document.querySelector('[name=mapStatus]')
  sel.onchange = () => {
    mapStatus = sel.value
    planColors()
  }
  planColors()
  requestAnimationFrame(() => {
    if (!$('map').dataset.ready) {
      $('reset').click()
      $('map').dataset.ready = 1
    }
  })
}
function planColors() {
  const groups = new Map()
  for (const h of active()) {
    const status = metrics(h).status
    if (mapStatus && status !== mapStatus) continue
    const set = groups.get(h.building) || new Set()
    groups.set(h.building, set.add(status))
  }
  map.markers(active(), (id) => {
    const group = groups.get(id)
    return group?.size > 1
      ? '#155676'
      : group
        ? statusColors[[...group][0]]
        : null
  })
}
function building(id) {
  map.highlight(id)
  const hs = active().filter((h) => h.building === id)
  html(
    'houses',
    row(
      ...hs.map((h) =>
        btn('details', h.name + ' · ' + metrics(h).status, h.id),
      ),
      !accountant ? btn('new', 'Nouveau foyer', id, '') : '',
    ) + (!hs.length ? '<p>Aucun foyer visible pour ce bâtiment.</p>' : ''),
  )
  $('houses').scrollIntoView({ block: 'center' })
}
const sector = (b) =>
  +b.slice(1) <= 214
    ? 'A'
    : +b.slice(1) <= 566
      ? 'B'
      : +b.slice(1) <= 968
        ? 'C'
        : 'D'
function homeForm(id, building) {
  const old = lookup('homes', id)
  const h = old || {}
  const b =
    h.building ||
    building ||
    'M-' + crypto.randomUUID().slice(0, 8).toUpperCase()
  const existing = building
    ? s.homes.find((h) => h.building === building)
    : null
  const pos = existing
    ? [existing.lat, existing.lng]
    : building
      ? map.coordinates(b)
      : null
  const lat = h.lat ?? pos?.[0] ?? map.center().lat,
    lng = h.lng ?? pos?.[1] ?? map.center().lng
  const zone = h.zone || existing?.zone || (b[0] === 'G' ? sector(b) : me.zone)
  if (agent && zone !== me.zone) throw Error('Hors de votre secteur.')
  modal(
    old ? 'Modifier le foyer' : 'Recenser un foyer',
    row(
      field('Bâtiment', 'building', b, 'text', old ? 'required' : 'readonly'),
      select('Secteur', 'zone', zones(), zone),
    ) +
      field('Nom ou repère distinctif', 'name', h.name) +
      row(
        field('Téléphone facultatif', 'phone', h.phone, 'tel', ''),
        select(
          'Type',
          'kind',
          ['Maison', 'Appartement', 'Commerce', 'Autre'],
          h.kind,
        ),
      ) +
      row(
        field('Latitude', 'lat', lat, 'number', 'required step="any"'),
        field('Longitude', 'lng', lng, 'number', 'required step="any"'),
      ) +
      (!building && !old
        ? '<p>Position initiale au centre de la carte. Vérifiez les coordonnées.</p>'
        : '') +
      field('Observations', 'notes', h.notes, 'text', 'maxlength="300"') +
      (admin
        ? select(
            'Affectation',
            'agent',
            [
              ['', 'Selon le secteur'],
              ...users()
                .filter((u) => u.active)
                .map((u) => [u.id, u.name]),
            ],
            h.agent,
          ) +
          select(
            'Tarif',
            'exempt',
            ['Normal', 'Exempté'],
            h.exempt ? 'Exempté' : 'Normal',
          ) +
          select(
            'État',
            'archived',
            ['Actif', 'Archivé'],
            h.archived ? 'Archivé' : 'Actif',
          )
        : ''),
    async (v) => {
      const result = await send(
        {
          ...v,
          id,
          op: 'home',
          lat: +v.lat,
          lng: +v.lng,
          accuracy: h.accuracy ?? map.precision,
          exempt: v.exempt === 'Exempté',
          archived: v.archived === 'Archivé',
        },
        formRequest,
      )
      details(result.id)
    },
  )
}
function details(id) {
  const h = lookup('homes', id),
    m = metrics(h)
  modal(
    h.name,
    `<p>${e(h.ref)} · ${e(h.building)} · ${e(h.kind)} · ${e(h.phone)}<br>${e(h.lat)}, ${e(h.lng)} · ${e(h.notes)}</p>` +
      badge(m.status) +
      cards([
        ['Payé', fdj(m.paid)],
        ['Reste', fdj(m.left)],
      ]) +
      row(
        agent && !h.archived
          ? btn('visit', 'Enregistrer une visite', id, '')
          : '',
        btn('label', 'QR code', id),
        !h.archived ? btn('locate', 'Localiser', id) : '',
        admin ? btn('editHome', 'Modifier', id) : '',
      ) +
      '<h3>Paiements</h3>' +
      paymentTable(s.payments.filter((p) => p.home === id)) +
      '<h3>Passages</h3>' +
      visits(s.visits.filter((v) => v.home === id)),
  )
}
function visits(list) {
  return table(
    ['Date', 'Foyer', 'Motif', 'Ramassage', 'Suite'],
    list.map((v) => [
      date(v.created),
      e(ref(v.home)),
      e(v.status),
      e(v.service),
      e(v.next) + ' ' + e(v.notes),
    ]),
  )
}
function visit(id) {
  const h = lookup('homes', id),
    m = metrics(h)
  if (!campaign()?.open) throw Error('Sélectionnez une campagne ouverte.')
  if (pending.some((p) => p.action.home === id))
    throw Error('Synchronisez la visite provisoire de ce foyer.')
  modal(
    h.name + ' · ' + month,
    '<p>' +
      e(h.ref) +
      ' · Reste dû ' +
      fdj(m.left) +
      '</p>' +
      field(
        'Espèces reçues (FDJ)',
        'amount',
        0,
        'number',
        'min="0" step="1" required max="' + m.left + '"',
      ) +
      select('Si aucun versement', 'status', [
        'Visité',
        'Absent',
        'Reporté',
        'Refus',
        'Inhabité',
        'Impayé',
      ]) +
      select('Ramassage', 'service', [
        'Non vérifié',
        'Ramassé',
        'Non ramassé',
      ]) +
      field('Prochain passage', 'next', '', 'date', '') +
      field('Note facultative', 'notes', '', 'text', 'maxlength="300"'),
    async (v) => {
      const amount = +v.amount
      if (
        !confirm(
          h.name +
            ' · ' +
            month +
            ' · ' +
            (amount ? fdj(amount) : v.status) +
            ' — Confirmer cette visite ?',
        )
      )
        return
      const action = {
        ...v,
        amount,
        observedAt: Date.now(),
        op: 'visit',
        month,
        home: id,
        expected: m.paid,
        request: formRequest,
      }
      if (!navigator.onLine) {
        await stage(action)
        return
      }
      try {
        const result = await send(action, formRequest)
        if (amount) receipt(result.id)
        else {
          close()
          warn('Visite enregistrée.')
        }
      } catch (err) {
        if (err instanceof TypeError) await stage(action)
        else throw err
      }
    },
    'Vérifier la visite',
  )
}
async function stage(action) {
  await queue.save({
    uid: me.id,
    at: Date.now(),
    request: action.request,
    action,
  })
  pending = await queue.list(me.id)
  close()
  render()
  warn(
    'Visite provisoire. Attendez la synchronisation avant de délivrer un reçu.',
  )
}
async function sync() {
  for (const item of pending) {
    await send(item.action, item.request)
    await queue.remove(item.request)
  }
  await refresh()
  warn('Synchronisation terminée. Les reçus sont disponibles dans la caisse.')
}
function receipt(id) {
  const p = lookup('payments', id),
    h = lookup('homes', p.home)
  modal(
    'Reçu · ' + id,
    '<b>AVAS · EcoCollect</b><p>' +
      date(p.created) +
      ' · ' +
      e(person(p.agent)) +
      '</p><p>' +
      e(h?.name || p.home) +
      ' · ' +
      e(p.month) +
      '</p>' +
      cards([
        ['Versement', fdj(p.amount)],
        ['Solde après opération', fdj(p.balance)],
      ]) +
      (p.correction
        ? '<p>Rectifié · montant initial ' + fdj(p.original) + '</p>'
        : '') +
      btn('print', 'Imprimer / PDF') +
      btn('share', 'Partager', p.id),
  )
}
function paymentTable(ps) {
  return table(
    ['Date', 'Foyer', 'Collecteur', 'Période', 'Montant', 'Remise', 'Action'],
    ps.map((p) => [
      date(p.created),
      e(ref(p.home)),
      e(person(p.agent)),
      e(p.month),
      fdj(p.amount) + (p.correction ? ' *' : ''),
      e(lookup('batches', p.batch)?.status || 'À remettre'),
      btn('receipt', 'Reçu', p.id) +
        (!p.batch && (!agent || p.agent === me.id)
          ? btn('correct', 'Corriger', p.id)
          : ''),
    ]),
  )
}
function journal() {
  append(
    row(btn('issue', 'Signaler une anomalie'), btn('print', 'Imprimer')) +
      paymentTable(payments()),
  )
}
function cash() {
  if (agent)
    append(
      cards([
        ['Mes espèces à remettre', fdj(sum(loose()))],
        ['Opérations', loose().length],
      ]) +
        row(
          btn('submit', 'Soumettre la caisse', '', ''),
          btn('issue', 'Signaler une anomalie'),
          btn('go', 'Mes signalements', 'Anomalies'),
        ) +
        '<h3>Mes versements · toutes périodes</h3>' +
        paymentTable(own()),
    )
  else
    append(
      '<p>Remises de toutes les campagnes · montants en FDJ</p>' +
        row(btn('issue', 'Signaler une anomalie'), btn('print', 'Imprimer')),
    )
  append(
    '<h3>Bordereaux de remise</h3>' +
      table(
        ['Jour', 'Agent', 'Attendu', 'Compté', 'Écart', 'Statut', 'Contrôle'],
        s.batches.map((b) => [
          e(b.day),
          e(person(b.agent)),
          fdj(b.amount),
          b.cash ?? '—',
          b.gap ?? '—',
          e(b.status),
          btn('batch', 'Détail', b.id),
        ]),
      ),
  )
}
function batch(id) {
  const b = lookup('batches', id),
    verify = accountant && b.status !== 'Validée'
  modal(
    'Bordereau · ' + id,
    '<p>AVAS · ' +
      date(b.created) +
      ' · ' +
      e(person(b.agent)) +
      ' · ' +
      e(b.status) +
      '</p>' +
      cards([
        ['Attendu', fdj(b.amount)],
        ['Opérations', b.count],
        ['Compté', b.cash == null ? '—' : fdj(b.cash)],
        ['Écart', b.gap == null ? '—' : fdj(b.gap)],
      ]) +
      (b.by
        ? '<p>' +
          e(person(b.by)) +
          ' · ' +
          date(b.checked) +
          ' · ' +
          e(b.note) +
          '</p>'
        : '') +
      paymentTable(s.payments.filter((p) => p.batch === id)) +
      btn('print', 'Imprimer / PDF') +
      (verify
        ? field(
            'Total des espèces comptées',
            'cash',
            '',
            'number',
            'min="0" required',
          ) +
          '<p id="difference"></p>' +
          field(
            'Justification obligatoire en cas d’écart ou de régularisation',
            'reason',
            '',
            'text',
            'maxlength="400"',
          )
        : '<p>Signature du collecteur __________________</p><p>Signature du comptable __________________</p>'),
    verify
      ? async (v) => {
          if (confirm('Confirmer le comptage de ' + fdj(v.cash) + ' ?'))
            await submit({ ...v, op: 'count', id, cash: +v.cash })
        }
      : null,
    'Enregistrer le contrôle',
  )
  if (verify)
    $('edit').elements.cash.oninput = (ev) =>
      ($('difference').textContent =
        'Écart : ' + fdj(+ev.target.value - b.amount))
}
function issues() {
  append(
    btn('issue', 'Signaler une anomalie', '', '') +
      table(
        ['Date', 'Auteur', 'Type', 'Motif', 'État', 'Traitement'],
        s.issues.map((i) => [
          date(i.created),
          e(person(i.author)),
          e(i.kind),
          e(i.reason),
          e(i.status),
          btn(i.batch ? 'batch' : 'resolve', 'Examiner', i.batch || i.id),
        ]),
      ),
  )
}
function audit() {
  append(
    table(
      ['Horodatage', 'Utilisateur', 'Action', 'Objet', 'Historique'],
      s.audit.map((a) => [
        date(a.created),
        e(person(a.actor)),
        e(a.op),
        e(a.target),
        btn('log', 'Comparer', a.id),
      ]),
    ),
  )
}
function reports() {
  append(
    '<form id="filters" class="filters row">' +
      field('Du', 'start', today(), 'date') +
      field('Au', 'end', today(), 'date') +
      select('Agent', 'agent', [
        ['', 'Tous'],
        ...users().map((u) => [u.id, u.name]),
      ]) +
      select('Secteur', 'zone', [['', 'Tous'], ...zones()]) +
      select('Quartier', 'district', [
        '',
        ...new Set(s.zones.map((z) => z.district)),
      ]) +
      select('Rapport', 'kind', [
        'Encaissements',
        'Soldes de campagne',
        'Anomalies',
      ]) +
      '<button>Afficher</button></form><div id="result"></div>',
  )
  $('filters').oninput = () => html('result', '')
  $('filters').onsubmit = (ev) => {
    ev.preventDefault()
    const f = Object.fromEntries(new FormData(ev.target))
    if (f.start > f.end) return warn('Dates inversées.')
    const match = (zone, agent) =>
      (!f.agent || agent === f.agent) &&
      (!f.zone || zone === f.zone) &&
      (!f.district || lookup('zones', zone)?.district === f.district)
    const ps = s.payments.filter(
      (p) => p.day >= f.start && p.day <= f.end && match(p.zone, p.agent),
    )
    let title = f.kind + ' · ' + f.start + ' — ' + f.end,
      totals = ''
    if (f.kind === 'Encaissements') {
      reportRows = [
        ['Jour', 'Agent', 'Foyer', 'Mois', 'Reçu', 'FDJ'],
        ...ps.map((p) => [
          p.day,
          person(p.agent),
          ref(p.home),
          p.month,
          p.id,
          p.amount,
        ]),
      ]
      totals = cards([
        ['Paiements', ps.length],
        ['Total', fdj(sum(ps))],
        [
          'En caisse validée',
          fdj(
            sum(
              ps.filter(
                (p) => lookup('batches', p.batch)?.status === 'Validée',
              ),
            ),
          ),
        ],
      ])
    } else if (f.kind === 'Soldes de campagne') {
      title = f.kind + ' · ' + month + ' · situation actuelle'
      const hs = active().filter(
        (h) =>
          match(
            h.zone,
            h.agent ||
              users().find((u) => u.zone === h.zone && u.id === f.agent)?.id,
          ) && metrics(h).left,
      )
      reportRows = [
        ['Foyer', 'Secteur', 'État', 'Reste FDJ'],
        ...hs.map((h) => [h.ref, h.zone, metrics(h).status, metrics(h).left]),
      ]
      totals = cards([
        ['Foyers', hs.length],
        ['Reste', fdj(hs.reduce((n, h) => n + metrics(h).left, 0))],
      ])
    } else {
      title += ' · par auteur et secteur de rattachement'
      reportRows = [
        ['Date', 'Auteur', 'Type', 'État', 'Motif'],
        ...s.issues
          .filter((i) => {
            const day = new Date(i.created + 10800000)
              .toISOString()
              .slice(0, 10)
            return (
              day >= f.start &&
              day <= f.end &&
              match(lookup('users', i.author)?.zone, i.author)
            )
          })
          .map((i) => [
            date(i.created),
            person(i.author),
            i.kind,
            i.status,
            i.reason,
          ]),
      ]
    }
    html(
      'result',
      '<h3>' +
        e(title) +
        '</h3>' +
        totals +
        row(
          btn('export', 'Excel (.xml)'),
          btn('print', 'Imprimer / PDF'),
          btn('summary', 'Bilan sans détail'),
        ) +
        table(
          reportRows[0],
          reportRows.slice(1).map((r) => r.map(e)),
        ),
    )
  }
  $('filters').requestSubmit()
}
function exportFile() {
  const xml =
    '<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="AVAS"><Table>' +
    reportRows
      .map(
        (r) =>
          '<Row>' +
          r
            .map(
              (v) =>
                '<Cell><Data ss:Type="' +
                (typeof v === 'number' ? 'Number' : 'String') +
                '">' +
                e(v) +
                '</Data></Cell>',
            )
            .join('') +
          '</Row>',
      )
      .join('') +
    '</Table></Worksheet></Workbook>'
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([xml], { type: 'application/vnd.ms-excel' }),
  )
  a.download = 'AVAS-' + today() + '.xml'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
function stop() {
  seq++
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop()
})
async function scan() {
  const token = ++seq
  try {
    const detector = new BarcodeDetector({ formats: ['qr_code'] })
    const camera = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' },
    })
    if (seq !== token) {
      camera.getTracks().forEach((t) => t.stop())
      return
    }
    stream = camera
    $('camera').srcObject = stream
    await $('camera').play()
    while (seq === token) {
      const [hit] = await detector.detect($('camera'))
      if (hit && seq === token) {
        stop()
        $('edit').elements.code.value = hit.rawValue
        $('edit').requestSubmit()
        break
      }
      await new Promise((r) => setTimeout(r, 300))
    }
  } catch {
    stop()
    warn('Caméra indisponible. Entrez le code ou recherchez le foyer.')
  }
}
async function act(op, id) {
  switch (op) {
    case 'close':
      return close()
    case 'print':
      return window.print()
    case 'summary':
      return modal(
        'AVAS · Bilan',
        document.querySelector('#result h3').outerHTML +
          (document.querySelector('#result .cards')?.outerHTML ||
            'Éléments : ' + (reportRows.length - 1)) +
          btn('print', 'Imprimer / PDF'),
      )
    case 'export':
      return exportFile()
    case 'go':
      if (id === 'Collecter') {
        modal(
          'Nouvelle visite',
          row(
            btn('go', 'Carte', 'Carte'),
            btn('go', 'Rechercher', 'Foyers'),
            btn('scan', 'Scanner le QR'),
          ) +
            '<video id="camera" muted playsinline></video>' +
            field('Code QR ou référence du foyer', 'code'),
          (v) => {
            const h = active().find((h) =>
              [h.id, h.ref].includes(v.code.trim().toUpperCase()),
            )
            if (!h) throw Error('Foyer introuvable dans votre secteur.')
            visit(h.id)
          },
          'Retrouver',
        )
        return
      }
      close()
      page = id
      render()
      window.scrollTo(0, 0)
      return
    case 'scan':
      stop()
      void scan()
      return
    case 'near':
      return navigator.geolocation.getCurrentPosition(
        (p) => {
          near = p.coords
          render()
        },
        () => warn('Position indisponible'),
      )
    case 'user':
      return employee(id)
    case 'password':
      if (confirm('Envoyer un lien de réinitialisation ?')) {
        await cloud.reset(lookup('users', id).email)
        warn('Demande envoyée.')
      }
      return
    case 'history':
      return modal(
        person(id),
        '<h3>Visites</h3>' +
          visits(s.visits.filter((v) => v.agent === id)) +
          '<h3>Paiements</h3>' +
          paymentTable(s.payments.filter((p) => p.agent === id)),
      )
    case 'zone': {
      const z = lookup('zones', id)
      return modal(
        'Secteur',
        field('Code', 'id', id, 'text', id ? 'readonly' : 'required') +
          field('Nom', 'name', z?.name) +
          field('Quartier', 'district', z?.district || 'Quartier Ali'),
        (v) => submit({ ...v, op: 'zone' }),
      )
    }
    case 'month':
      return modal(
        'Nouvelle campagne',
        field('Mois', 'id', today().slice(0, 7), 'month') +
          field('Tarif mensuel en FDJ', 'fee', '', 'number', 'required min=1'),
        (v) => {
          if (lookup('months', v.id)) throw Error('Campagne existante.')
          return submit({ ...v, op: 'month', open: true, fee: +v.fee })
        },
      )
    case 'toggleMonth':
      if (confirm('Modifier le statut de ' + id + ' ?'))
        await send({ op: 'month', id, open: !lookup('months', id).open })
      return
    case 'new':
      return homeForm('', id)
    case 'manual':
      return homeForm()
    case 'editHome':
      return homeForm(id)
    case 'details':
      return details(id)
    case 'visit':
      return visit(id)
    case 'receipt':
      return receipt(id)
    case 'share': {
      const p = lookup('payments', id)
      const text =
        'AVAS · reçu ' +
        id +
        ' · ' +
        p.month +
        ' · ' +
        fdj(p.amount) +
        ' · ' +
        date(p.created)
      if (navigator.share) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        warn('Référence copiée.')
      }
      return
    }
    case 'label':
      modal(
        'AVAS · ' + ref(id),
        '<div id="label"><canvas id="qr"></canvas>' +
          e(id) +
          '</div>' +
          btn('print', 'Imprimer'),
      )
      drawQR($('qr'), id)
      return
    case 'locate': {
      const h = lookup('homes', id)
      close()
      page = 'Carte'
      render()
      $('map').dataset.ready = 1
      map.focus(h.lat, h.lng)
      building(h.building)
      return
    }
    case 'submit':
      if (pending.length)
        throw Error('Synchronisez les visites avant la remise.')
      if (!loose().length) throw Error('Aucun encaissement à remettre.')
      if (confirm('Soumettre ' + fdj(sum(loose())) + ' au comptable ?'))
        await send({ op: 'submit', expected: sum(loose()) })
      return
    case 'batch':
      return batch(id)
    case 'correct':
    case 'issue':
      return modal(
        id ? 'Demander une correction' : 'Signaler une anomalie',
        (id
          ? field(
              'Montant corrigé en FDJ (0 pour annulation)',
              'amount',
              lookup('payments', id).amount,
              'number',
              'min=0 required',
            )
          : '') + field('Motif et référence', 'reason'),
        (v) =>
          submit({
            op: 'issue',
            payment: id,
            amount: Number(v.amount || 0),
            reason: v.reason,
          }),
      )
    case 'resolve': {
      const i = lookup('issues', id),
        p = lookup('payments', i.payment)
      const review = accountant && i.status === 'Ouverte'
      return modal(
        i.kind,
        '<p>' +
          e(i.reason) +
          ' · ' +
          e(i.status) +
          ' · ' +
          e(i.resolution) +
          '</p>' +
          (p
            ? '<p>' +
              e(p.id) +
              ' · ' +
              fdj(p.amount) +
              ' → ' +
              fdj(i.amount) +
              '</p>'
            : '') +
          (review
            ? select('Décision', 'decision', ['Rejeter', 'Approuver']) +
              field('Justification', 'reason')
            : ''),
        review
          ? (v) =>
              submit({
                op: 'resolve',
                id,
                approve: v.decision === 'Approuver',
                reason: v.reason,
              })
          : null,
      )
    }
    case 'log':
      return modal(
        'Historique',
        '<pre>' + e(JSON.stringify(lookup('audit', id), null, 2)) + '</pre>',
      )
    case 'sync':
      return sync()
    case 'queue':
      return modal(
        'Visites provisoires',
        table(
          ['Foyer', 'Somme', 'Action'],
          pending.map((p) => [
            e(ref(p.action.home)),
            fdj(p.action.amount),
            btn('discard', 'Retirer', p.request),
          ]),
        ),
      )
    case 'discard':
      if (
        confirm(
          'Vérifiez d’abord le journal des paiements. Retirer cette saisie locale sans annuler une écriture déjà validée ?',
        )
      ) {
        await queue.remove(id)
        pending = await queue.list(me.id)
        close()
        render()
      }
      return
  }
}
