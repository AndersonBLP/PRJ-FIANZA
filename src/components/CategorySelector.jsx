// Cuadrícula de categorías. Tocar una guarda el movimiento (si hay monto).
// Las posiciones no cambian solas: el orden es el que el usuario fijó.
export default function CategorySelector({ categories, onSelect, disabled }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {categories.map((cat) => (
        <button
          type="button"
          key={cat.id}
          onClick={() => onSelect(cat)}
          disabled={disabled}
          aria-label={`${cat.name}${disabled ? '' : ': guardar'}`}
          className={`flex h-14 short:h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl bg-white/5 px-1 transition-all ${
            disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer hover:bg-white/10 active:scale-95'
          }`}
        >
          <span className="text-xl leading-none" aria-hidden="true">{cat.icon}</span>
          <span className="w-full truncate text-center text-[11px] font-medium text-text">{cat.name}</span>
        </button>
      ))}
    </div>
  )
}
