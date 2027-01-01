// Service autonome derrière un proxy HTTPS. N'expose que l'API.
const http = require('node:http')
const { handle } = require('./api')
http
  .createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'no-store')
    if (
      req.url !== '/api/avas' ||
      req.method !== 'POST' ||
      !req.headers['content-type']?.startsWith('application/json')
    ) {
      res.writeHead(404)
      return res.end('{}')
    }
    try {
      let raw = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 16000) throw Error()
      }
      const r = await handle(
        (req.headers.authorization || '').replace(/^Bearer /, ''),
        JSON.parse(raw),
      )
      res.writeHead(r.code)
      res.end(JSON.stringify(r.data))
    } catch {
      res.writeHead(400)
      res.end('{}')
    }
  })
  .listen(Number(process.env.PORT || 8097), '127.0.0.1')
