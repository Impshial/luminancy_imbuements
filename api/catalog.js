import {currentCatalog, valid, validRecord} from '../public/model.js'

export function allowsWrite(req) {
  const site = req.headers['sec-fetch-site']
  if (site && site !== 'same-origin' && site !== 'none') return false
  const origin = req.headers.origin
  if (origin === undefined) return true
  const scheme = process.env.VERCEL || req.socket?.encrypted ? 'https' : 'http'
  return origin === scheme + '://' + req.headers.host
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  const reply = (code, value) => {
    res.statusCode = code
    res.end(JSON.stringify(value))
  }
  if (!['GET', 'PUT'].includes(req.method)) {
    res.setHeader('Allow', 'GET, PUT')
    return reply(405, {error: 'Method not allowed'})
  }
  const {SUPABASE_URL: url, SUPABASE_SECRET_KEY: key} = process.env
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url || '') || !key?.startsWith('sb_secret_')) {
    return reply(503, {error: 'Catalog storage is unavailable'})
  }
  const path = new URL('/rest/v1/luminancy_imbuements_v1', url)
  path.searchParams.set('id', 'eq.1')
  path.searchParams.set('select', 'revision,payload,updated_at')
  const options = {method: 'GET', headers: {apikey: key, Accept: 'application/json'}, signal: AbortSignal.timeout(9000), redirect: 'error'}
  if (req.method === 'PUT') {
    if (!allowsWrite(req)) return reply(403, {error: 'Use this site to save changes'})
    if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return reply(415, {error: 'Use JSON'})
    let input
    try {
      const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body)
      if (Buffer.byteLength(body) > 2100000) return reply(413, {error: 'Catalog size limit'})
      input = JSON.parse(body)
    } catch { return reply(400, {error: 'Invalid JSON'}) }
    if (!Number.isSafeInteger(input?.revision) || input.revision < 0 || input.revision >= Number.MAX_SAFE_INTEGER ||
        Object.keys(input).some(field => !['revision', 'payload'].includes(field)) || !valid(input.payload)) {
      return reply(400, {error: 'Invalid revision or edits'})
    }
    input.payload = currentCatalog(input.payload)
    if (Buffer.byteLength(JSON.stringify(input.payload)) > 2000000) return reply(413, {error: 'Catalog size limit'})
    // Older open tabs send legacy choices without prices. Keep saved overrides for
    // surviving entries, including choices absent from a legacy backup.
    try {
      const read = await fetch(path,options)
      if (!read.ok) return reply(502,{error:'Storage request failed'})
      const [current] = await read.json()
      if (!validRecord(current) || current.revision !== input.revision) return reply(409,{error:'Revision changed'})
      const retained = new Set(input.payload.ideas.map(idea=>idea.id))
      for (const [id,choice] of Object.entries(current.payload.choices)) {
        if (!choice.cost || (id.startsWith('personal-') && !retained.has(id))) continue
        const next = input.payload.choices[id] ?? choice
        input.payload.choices[id] = {...next,cost:{...choice.cost,...next.cost}}
      }
      if (!valid(input.payload) || Buffer.byteLength(JSON.stringify(input.payload)) > 2000000) return reply(413,{error:'Catalog size limit'})
    } catch { return reply(502,{error:'Database unavailable'}) }
    path.searchParams.set('revision', 'eq.' + input.revision)
    options.method = 'PATCH'
    options.headers['Content-Type'] = 'application/json'
    options.headers.Prefer = 'return=representation'
    options.body = JSON.stringify({payload: input.payload, revision: input.revision + 1, updated_at: new Date().toISOString()})
  }
  try {
    const response = await fetch(path, options)
    if (!response.ok) return reply(502, {error: 'Storage request failed'})
    const rows = await response.json()
    if (Array.isArray(rows) && !rows.length) return reply(req.method === 'GET' ? 503 : 409, {error: 'Missing record or revision changed'})
    if (!Array.isArray(rows) || rows.length !== 1 || !validRecord(rows[0])) return reply(502, {error: 'Unexpected catalog data'})
    const {revision, payload, updated_at} = rows[0]
    return reply(200, {revision, payload: currentCatalog(payload), updated_at})
  } catch { return reply(502, {error: 'Database unavailable'}) }
}
