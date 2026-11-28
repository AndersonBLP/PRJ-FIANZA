// Quita mayúsculas, tildes y ñ letra por letra, así los índices del texto
// normalizado coinciden con los del texto original.
export function normalize(text) {
  return (text ?? '')
    .toLowerCase()
    .replace(/[áàä]/g, 'a')
    .replace(/[éèë]/g, 'e')
    .replace(/[íìï]/g, 'i')
    .replace(/[óòö]/g, 'o')
    .replace(/[úùü]/g, 'u')
    .replace(/ñ/g, 'n')
}

export function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text
}

// Reemplaza por espacios los tramos [inicio, fin) del texto original.
export function blankSpans(text, spans) {
  const chars = text.split('')
  for (const [start, end] of spans) for (let i = start; i < end; i += 1) chars[i] = ' '
  return chars.join('')
}

const EDGE_WORDS = 'el|la|los|las|en|de|del|un|una|por|para|y|a|al|pesos|hoy|con'

// Quita espacios, signos y palabras de relleno al principio y al final.
export function trimFiller(text) {
  const leading = new RegExp(`^(?:[\\s,;:.\\-–]+|(?:${EDGE_WORDS})(?=\\s|$))`, 'i')
  const trailing = new RegExp(`(?:[\\s,;:.\\-–]+|(?<=\\s|^)(?:${EDGE_WORDS}))$`, 'i')
  let result = text.replace(/\s+/g, ' ').trim()
  let previous
  do {
    previous = result
    result = result.replace(leading, '').replace(trailing, '').trim()
  } while (result !== previous)
  return result
}
