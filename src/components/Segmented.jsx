import { useId } from 'react'

// Control de opciones tipo "pastilla". Por dentro son radios reales: se puede usar con
// teclado (flechas) y lo entiende un lector de pantalla.
export default function Segmented({ label, options, value, onChange, className = '' }) {
  const name = useId()
  return (
    <fieldset className={`m-0 border-0 p-0 ${className}`}>
      <legend className="sr-only">{label}</legend>
      <div className="flex rounded-xl bg-black/30 p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex min-h-9 flex-1 cursor-pointer items-center justify-center rounded-lg px-3 text-sm font-medium transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-warning ${
              value === option.value ? 'bg-surface text-text shadow' : 'text-text-muted hover:text-text'
            }`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
