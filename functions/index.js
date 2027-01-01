const { onRequest } = require('firebase-functions/v2/https')
const { handle } = require('./api')
exports.avas = onRequest(
  { region: 'us-central1', maxInstances: 3, timeoutSeconds: 60 },
  async (req, res) => {
    res.set('Cache-Control', 'no-store')
    if (req.method !== 'POST' || !req.is('application/json'))
      return res.sendStatus(405)
    const r = await handle(
      (req.get('authorization') || '').replace(/^Bearer /, ''),
      req.body,
    )
    res.status(r.code).json(r.data)
  },
)
