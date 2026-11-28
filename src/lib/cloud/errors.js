// Mensajes amables para los errores de Supabase y de la red.
export function friendlyError(error) {
  const text = `${error?.code ?? ''} ${error?.message ?? error ?? ''}`.toLowerCase()
  if (/rate.?limit|too many|429|security purposes/.test(text)) return 'Pediste muchos códigos seguidos. Espera un minuto e inténtalo otra vez.'
  if (/otp.*(expired|invalid)|token.*(expired|invalid)|invalid.*(otp|token)|expired/.test(text)) return 'Ese código no es válido o ya venció. Pide uno nuevo.'
  if (/signups? not allowed|signup.*disabled|not allowed for otp/.test(text)) return 'Esta cuenta no está registrada y los registros nuevos están cerrados.'
  if (/invalid.*email|email.*invalid|unable to validate email/.test(text)) return 'Revisa el correo: no parece válido.'
  if (/failed to fetch|networkerror|network request failed|load failed|offline|sin conexión/.test(text)) return 'Sin conexión. Se sincroniza cuando vuelva internet.'
  if (/jwt|refresh_token|not authenticated|session/.test(text)) return 'Tu sesión venció. Vuelve a entrar con un código.'
  return 'No se pudo completar. Inténtalo de nuevo en un momento.'
}

export function isNetworkError(error) {
  return /failed to fetch|networkerror|network request failed|load failed/i.test(`${error?.message ?? error ?? ''}`)
}
