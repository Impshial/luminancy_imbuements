// Remove the retired fragment locally, including on history navigation.
function cleanBookmark() {
  const original = location.hash.slice(1)
  const kept = original.split('&').filter(part => !new URLSearchParams(part).has('key')).join('&')
  if (kept !== original) history.replaceState(history.state, '', location.pathname + location.search + (kept ? '#' + kept : ''))
}
cleanBookmark()
window.addEventListener('hashchange', cleanBookmark)
window.addEventListener('pageshow', cleanBookmark)
