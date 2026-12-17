// Color keys remain the identifiers in layouts and data packs.
const spectraNames = Object.freeze({
  Red: 'Impetus', Orange: 'Ignis', Yellow: 'Lux', Green: 'Vita',
  Cyan: 'Nexus', Blue: 'Spatium', Violet: 'Essentia'
})
function spectrumLabel(color) {
  return spectraNames[color] + ' (' + color + ')'
}
