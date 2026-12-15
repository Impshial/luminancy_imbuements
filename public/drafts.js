import {valid, same} from './model.js'

export const draftKey = 'luminancy.catalog.pending.v2'
const oldPrefix = 'luminancy.pending.v1.'

function isDraft(value) {
  return Number.isSafeInteger(value?.base?.revision) && value.base.revision >= 0 &&
    valid(value.base.payload) && valid(value.local)
}

function currentEntries(storage) {
  const value = storage.getItem(draftKey)
  if (value === null) return []
  const entries = JSON.parse(value)
  if (!Array.isArray(entries)) throw Error('Invalid pending edit storage')
  return entries
}

export function readDrafts(storage) {
  let found = []
  try {
    found = currentEntries(storage).filter(entry => typeof entry?.id === 'string' && isDraft(entry))
      .map(({id,base,local}) => ({id,base,local}))
  }
  catch { /* Still check legacy records if the current store is unreadable. */ }
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index)
    if (!key?.startsWith(oldPrefix)) continue
    const raw = storage.getItem(key)
    try {
      const draft = JSON.parse(raw)
      if (isDraft(draft)) found.push({base:draft.base, local:draft.local, legacyKey:key, raw})
    } catch { /* Leave unreadable legacy data in place. */ }
  }
  return found
}

// Each open tab owns one entry. Retire recovered copies only if they still match
// the snapshot that was acknowledged, since another tab may have edited it.
export function writeDraft(storage, id, draft, acknowledged) {
  const previous = currentEntries(storage)
  const entries = previous.filter(entry => entry?.id !== id)
  const legacy = []
  for (const {source, keep} of acknowledged) {
    if (source.legacyKey) {
      if (!source.legacyKey.startsWith(oldPrefix) || storage.getItem(source.legacyKey) !== source.raw) continue
      legacy.push(source)
    } else {
      const index = entries.findIndex(entry => entry?.id === source.id && same(entry, source))
      if (index === -1) continue
      entries.splice(index, 1)
    }
    if (keep) entries.push(keep)
  }
  if (draft) entries.push({id, ...draft})
  if (entries.length) storage.setItem(draftKey, JSON.stringify(entries))
  else if (previous.length) storage.removeItem(draftKey)
  for (const source of legacy) {
    if (storage.getItem(source.legacyKey) === source.raw) storage.removeItem(source.legacyKey)
  }
}
