import Money from './Money'

const TONE_BAR = {
  steady: 'bg-success',
  gentle: 'bg-warning',
  quiet: 'bg-text-muted',
}

// Barra suave de "disponible para esta semana". En modo calma solo muestra la barra
// y una frase; los montos aparecen únicamente si el usuario los muestra.
export default function WeekBar({ budget, hidden }) {
  const percent = Math.round(budget.weekRatio * 100)

  return (
    <div className="space-y-3">
      <div
        role="progressbar"
        aria-label="Presupuesto disponible para esta semana"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-3 overflow-hidden rounded-full bg-white/10"
      >
        <div
          className={`h-full rounded-full transition-all duration-700 ${TONE_BAR[budget.tone.key]}`}
          style={{ width: `${Math.max(percent, 4)}%` }}
        />
      </div>
      <p className="text-sm text-text">{budget.tone.message}</p>
      {!hidden && (
        <p className="text-sm text-text-muted">
          Disponible esta semana: <Money value={budget.weekAllowance} className="font-medium text-text" />
        </p>
      )}
    </div>
  )
}
