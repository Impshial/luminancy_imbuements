// Preserve a private bookmark on catalog navigation only. No key is stored.
function connectCatalog() {
  const link = document.querySelector('[data-catalog]')
  const simulator = document.querySelector('[data-simulator]')
  const home = document.querySelector('[data-home]')
  const key = new URLSearchParams(location.hash.slice(1)).get('key')
  const fragment = /^[a-f0-9]{64}$/.test(key || '') ? '#key=' + key : ''
  if (link) link.href = '/imbuements.html' + fragment
  if (home) home.href = '/' + fragment
  if (simulator) {
    // Keep the bookmark open when using the independent simulator.
    simulator.target = fragment ? '_blank' : '_self'
    simulator.title = fragment ? 'Opens in a new tab' : ''
  }
}
window.addEventListener('hashchange', connectCatalog)
connectCatalog()
