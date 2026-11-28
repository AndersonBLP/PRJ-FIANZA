import { Delete } from 'lucide-react'

const BUTTONS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'backspace']

export default function Numpad({ value, onChange }) {
  const handlePress = (key) => {
    if (key === 'backspace') {
      onChange(value.length > 1 ? value.slice(0, -1) : '0')
    } else if (key === '.') {
      if (!value.includes('.')) onChange(`${value}.`)
    } else {
      onChange(value === '0' ? key : value + key)
    }
  }

  return (
    <div className="grid grid-cols-3 gap-2">
      {BUTTONS.map((btn) => (
        <button
          type="button"
          key={btn}
          onClick={() => handlePress(btn)}
          aria-label={btn === 'backspace' ? 'Borrar' : btn === '.' ? 'Punto decimal' : btn}
          className="flex h-12 short:h-10 items-center justify-center rounded-xl bg-white/5 text-xl font-semibold transition-colors hover:bg-white/10 active:bg-white/20"
        >
          {btn === 'backspace' ? <Delete size={24} aria-hidden="true" /> : btn}
        </button>
      ))}
    </div>
  )
}
