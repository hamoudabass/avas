const test = require('node:test')
const assert = require('node:assert/strict')
const { initial, apply, view, Refusal } = require('./domain')
const { randomUUID } = require('node:crypto')
function fixture() {
  const s = initial()
  for (const role of ['admin', 'agent', 'comptable'])
    s.users.push({ id: role, role, name: role, active: true, zone: 'A' })
  s.users.push({ id: 'other', role: 'agent', active: true, zone: 'B' })
  s.zones.push({ id: 'A' }, { id: 'B' })
  function op(actor, action) {
    return apply(s, actor, { ...action, request: randomUUID() }).result
  }
  const campaign = { op: 'month', id: '2027-01', open: true, fee: 500 }
  op('admin', campaign)
  const data = {
    op: 'home',
    zone: 'A',
    building: 'G0001',
    name: 'Essai',
    lat: 11.15972,
    lng: 42.70826,
    kind: 'Maison',
  }
  const h = op('agent', data)
  const visit = {
    op: 'visit',
    home: h.id,
    month: campaign.id,
    expected: 0,
    amount: 300,
    service: 'Non vérifié',
  }
  return { s, op, campaign, data, visit, h }
}
test('Habilitations et cloisonnement', () => {
  const { s, op, data, visit, campaign } = fixture()
  assert.throws(() => op('agent', campaign), Refusal)
  assert.throws(() => op('agent', { ...data, building: 'G0215' }), Refusal)
  assert.throws(() => op('agent', data), Refusal)
  assert.throws(() => op('other', visit), Refusal)
  assert.throws(() => op('admin', visit), Refusal)
  assert.throws(() => op('comptable', visit), Refusal)
  assert.equal(view(s, 'other').homes.length, 0)
  assert.equal(view(s, 'comptable').audit.length, 0)
  s.users[1].active = false
  assert.throws(() => view(s, 'agent'), Refusal)
})
test('Visite sans paiement, acomptes et solde', () => {
  const { s, op, visit } = fixture()
  op('agent', { ...visit, amount: 0, status: 'Absent' })
  assert.equal(s.payments.length, 0)
  op('agent', visit)
  assert.throws(() => op('agent', { ...visit, amount: 100 }), Refusal)
  assert.throws(
    () => op('agent', { ...visit, amount: 250, expected: 300 }),
    Refusal,
  )
  op('agent', { ...visit, amount: 200, expected: 300 })
  assert.equal(s.visits.at(-1).status, 'Payé')
  assert.throws(
    () => op('agent', { ...visit, amount: 1, expected: 500 }),
    Refusal,
  )
})
test('Correction tracée, écart, clôture et non-réouverture de la remise', () => {
  const { s, op, visit, campaign } = fixture()
  const p = op('agent', visit)
  const i = op('agent', {
    op: 'issue',
    payment: p.id,
    amount: 250,
    reason: 'Montant saisi',
  })
  assert.throws(() => op('agent', { op: 'submit', expected: 300 }), Refusal)
  const decision = {
    op: 'resolve',
    id: i.id,
    approve: true,
    reason: 'Recomptage',
  }
  assert.throws(() => op('agent', decision), Refusal)
  op('comptable', decision)
  assert.equal(s.payments[0].original, 300)
  assert.equal(s.payments[0].amount, 250)
  const b = op('agent', { op: 'submit', expected: 250 })
  const count = { op: 'count', id: b.id, cash: 240, reason: 'Écart' }
  assert.throws(() => op('agent', count), Refusal)
  assert.throws(() => op('admin', count), Refusal)
  assert.equal(op('comptable', count).gap, -10)
  assert.throws(() => op('admin', { ...campaign, open: false }), Refusal)
  assert.equal(
    op('comptable', { ...count, cash: 250, reason: 'Complément remis' }).status,
    'Validée',
  )
  assert.throws(() => op('comptable', count), Refusal)
  op('admin', { ...campaign, open: false })
  assert.throws(
    () => op('agent', { ...visit, amount: 10, expected: 250 }),
    Refusal,
  )
  assert.equal(s.issues.at(-1).status, 'Résolue')
})
test('Exemption et archivage limités', () => {
  const { op, h, data, visit } = fixture()
  assert.throws(() => op('agent', { ...data, id: h.id, exempt: true }), Refusal)
  op('admin', { ...data, id: h.id, exempt: true })
  assert.throws(() => op('agent', visit), Refusal)
  op('admin', { ...data, id: h.id, archived: true })
  assert.throws(() => op('agent', visit), Refusal)
})
