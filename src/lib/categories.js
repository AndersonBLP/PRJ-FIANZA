import { normalize } from './text.js'

// Los ids '1' a '5' y 'debt_payment' son los de la versión anterior: no se cambian
// para que los movimientos ya guardados sigan mostrando su categoría.
export const CATEGORIES = [
  { id: '1', name: 'Comida', icon: '🍔', type: 'expense' },
  { id: 'super', name: 'Supermercado', icon: '🛒', type: 'expense' },
  { id: '2', name: 'Transporte', icon: '🚗', type: 'expense' },
  { id: '3', name: 'Servicios', icon: '💡', type: 'expense' },
  { id: 'casa', name: 'Casa', icon: '🏠', type: 'expense' },
  { id: 'salud', name: 'Salud', icon: '💊', type: 'expense' },
  { id: '4', name: 'Ocio', icon: '🎉', type: 'expense' },
  { id: 'otros', name: 'Otros', icon: '📦', type: 'expense' },
  { id: 'uber', name: 'Uber', icon: '🚕', type: 'expense' },
  { id: 'pedidos', name: 'Pedidos', icon: '🛵', type: 'expense' },
  { id: 'gym', name: 'Gym', icon: '🏋️', type: 'expense' },
  { id: 'suplementos', name: 'Suplementos', icon: '🥤', type: 'expense' },
  { id: 'prestamos', name: 'Préstamos', icon: '🏦', type: 'expense' },
  { id: 'telefono', name: 'Teléfono', icon: '📱', type: 'expense' },
  { id: 'educacion', name: 'Educación', icon: '📚', type: 'expense' },
  { id: 'ropa', name: 'Ropa', icon: '👕', type: 'expense' },
  { id: 'cuidado', name: 'Cuidado personal', icon: '💈', type: 'expense' },
  { id: 'suscripciones', name: 'Suscripciones', icon: '🔁', type: 'expense' },
  { id: 'regalos', name: 'Regalos', icon: '🎁', type: 'expense' },
  { id: 'mascotas', name: 'Mascotas', icon: '🐾', type: 'expense' },
  { id: 'ahorro', name: 'Ahorro', icon: '🐷', type: 'expense' },
  { id: 'debt_payment', name: 'Deuda', icon: '💳', type: 'expense' },
  { id: '5', name: 'Salario', icon: '💰', type: 'income' },
  { id: 'extra', name: 'Extra', icon: '💼', type: 'income' },
  { id: 'regalo_recibido', name: 'Regalo', icon: '🎁', type: 'income' },
  { id: 'reembolso', name: 'Reembolso', icon: '↩️', type: 'income' },
  { id: 'otros_ingresos', name: 'Otros ingresos', icon: '✨', type: 'income' },
]

// Las 8 que se ven en Registrar. El usuario puede cambiarlas; el orden no cambia solo.
export const DEFAULT_PINNED = ['1', 'super', '2', '3', 'casa', 'salud', '4', 'otros']
export const MAX_PINNED = 8

export const DEFAULT_CATEGORY = { expense: 'otros', income: 'extra' }

export function categoryById(id) {
  return CATEGORIES.find((c) => c.id === id) ?? null
}

export function categoriesOfType(type) {
  return CATEGORIES.filter((c) => c.type === type)
}

// Palabras que sugieren una categoría. Se revisan en este orden (lo más específico primero).
const KEYWORDS = [
  ['suscripciones', 'netflix|spotify|disney|hbo|max|youtube premium|icloud|prime video|suscripcion'],
  ['prestamos', 'prestamo|prestamos|cuota del prestamo|financiamiento'],
  ['3', 'luz|agua|internet|cable|edenorte|edesur|edeeste|caasd|gas|basura|factura'],
  ['telefono', 'telefono|celular|recarga|claro|altice|viva|plan movil'],
  ['super', 'super|supermercado|colmado|mercado|compra de la semana|despensa'],
  ['pedidos', 'pedidosya|pedidos ya|pedido|delivery|ubereats|uber eats|hugo|glovo'],
  ['uber', 'uber|didi|indrive|cabify'],
  ['1', 'almuerzo|desayuno|cena|comida|pizza|pica pollo|empanada|cafe|restaurante|hamburguesa|sandwich|helado|pollo|picadera'],
  ['2', 'gasolina|combustible|taxi|guagua|carro|peaje|motoconcho|parqueo|pasaje|metro|teleferico|mecanico'],
  ['gym', 'gym|gimnasio|smartfit|smart fit|crossfit|entrenador'],
  ['suplementos', 'suplemento|suplementos|proteina|creatina|whey|vitaminas|pre entreno|preentreno'],
  ['salud', 'farmacia|medicina|medicamento|doctor|medico|consulta|clinica|analisis|dentista|seguro medico|laboratorio'],
  ['casa', 'alquiler|renta|casa|hogar|mantenimiento|mueble|limpieza|ferreteria'],
  ['educacion', 'colegio|universidad|libro|curso|clase|escuela|matricula|utiles'],
  ['ropa', 'ropa|zapato|zapatos|tenis|camisa|pantalon|vestido'],
  ['cuidado', 'barberia|barbero|salon|peluqueria|unas|corte|pelo'],
  ['regalos', 'regalo|cumpleanos|detalle'],
  ['mascotas', 'perro|gato|veterinario|mascota|alimento para'],
  ['ahorro', 'ahorro|ahorrar|alcancia'],
  ['4', 'cine|fiesta|juego|bar|cerveza|concierto|salida|discoteca|playa|paseo|vacaciones'],
  ['5', 'salario|sueldo|quincena|nomina'],
  ['reembolso', 'reembolso|devolucion|me devolvieron'],
  ['regalo_recibido', 'me regalaron'],
]
const KEYWORD_RES = KEYWORDS.map(([id, words]) => [id, new RegExp(`\\b(?:${words})\\b`)])

// Devuelve el id de categoría sugerido para un texto, o null si no hay pistas.
// Solo sugiere categorías del tipo indicado (gasto o ingreso).
export function guessCategory(text, type = 'expense') {
  const norm = normalize(text)
  for (const [id, re] of KEYWORD_RES) {
    if (categoryById(id).type === type && re.test(norm)) return id
  }
  return null
}
