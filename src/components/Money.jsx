// Muestra un monto en RD$ o lo oculta con puntitos suaves cuando el modo calma está activo.
export default function Money({ value, hidden, className = '', signed = false }) {
  if (hidden) {
    return (
      <span className={className} aria-label="Monto oculto">
        RD$ ••••
      </span>
    )
  }
  const text = Math.abs(value).toLocaleString('es-DO', { maximumFractionDigits: 2 })
  const sign = value < 0 ? '-' : signed ? '+' : ''
  return <span className={className}>{`${sign}RD$ ${text}`}</span>
}
