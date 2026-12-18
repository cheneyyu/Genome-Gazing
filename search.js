// Keep the source order for ties and the original article objects for navigation.
function createSearch(items) {
  const entries = items.map(item => ({
    item,
    title: [item.t, item.z].join('\n').toLowerCase(),
    keywords: (item.k || '').toLowerCase()
  }))
  const entities = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' '}

  // The static article HTML has inline emphasis, links and separately displayed
  // block elements. Preserve word boundaries without constructing 270 DOM trees.
  function original(entry) {
    if (!entry.en) {
      const text = (entry.item.b || '')
        .replace(/<\/(?:p|li|h[1-6]|td|th|section|div)>|<br\s*\/?>/gi, '\n')
        .replace(/<(?:[^<>"']|"[^"]*"|'[^']*')*>/g, '')
        .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, name) => entities[name])
      entry.en = {text, lower: text.toLowerCase()}
    }
    return entry.en
  }

  function translated(entry, segments) {
    if (entry.segments !== segments) {
      const text = Object.values(segments).join('\n')
      entry.zh = {text, lower: text.toLowerCase()}
      entry.segments = segments
    }
    return entry.zh
  }

  // Warm the cache a few articles at a time. A query can fill it synchronously.
  if (typeof requestIdleCallback === 'function' && items[0]?.b) {
    let next = 0
    requestIdleCallback(function warm(deadline) {
      for (let i = 0; i < 10 && next < entries.length && deadline.timeRemaining() > 1; i++) {
        original(entries[next++])
      }
      if (next < entries.length) requestIdleCallback(warm)
    })
  }

  function excerpt(text, at, length) {
    const start = text.lastIndexOf('\n', at) + 1
    const next = text.indexOf('\n', at)
    // Give short labels (such as "Summary") context from the following text.
    const end = next - start < 32 ? text.length : next
    const size = Math.max(155, length + 32)
    let left = Math.max(start, Math.min(at - 48, end - size))
    let right = Math.min(end, left + size)
    const space = text.indexOf(' ', left)
    if (left > start && space >= left && space < Math.min(left + 16, at)) left = space + 1
    const cut = text.lastIndexOf(' ', right)
    if (right < end && cut > Math.max(right - 16, at + length)) right = cut
    const passage = text.slice(left, right).trim().replace(/\s+/g, ' ')
    return (left > start ? '…' : '') + passage + (right < end ? '…' : '')
  }

  return function search(query, translations = null) {
    const q = query.trim()
    const id = q.match(/^(?:([0-9]{1,3})|(?:#|id:)\s*([0-9]+))$/i)
    const terms = q ? q.split(/\s+/) : []
    if (!q || id) {
      const matches = id ? items.filter(a => +a.id === +(id[1] || id[2])) : items
      return matches.map(item => ({item, snippet: '', terms}))
    }

    const words = [...new Set(terms.map(t => t.toLowerCase()))].sort((a, b) => b.length - a.length)
    const results = []
    for (const entry of entries) {
      const missing = words.filter(w => !entry.title.includes(w))
      const item = entry.item
      const segments = translations?.[item.id]
      let snippet = ''
      const match = missing.every(word => {
        const zh = segments && translated(entry, segments)
        const source = zh?.lower.includes(word) ? zh : original(entry)
        const at = source.lower.indexOf(word)
        if (at < 0) return entry.keywords.includes(word)
        if (!snippet) snippet = excerpt(source.text, at, word.length)
        return true
      })
      if (!match) continue
      const rank = (words.length - missing.length) * 2 + (snippet ? 1 : 0)
      results.push({rank, hit: {item, snippet, terms}})
    }
    return results.sort((a, b) => b.rank - a.rank).map(r => r.hit)
  }
}
