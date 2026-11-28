import { useState } from 'react'
import { useStore } from '../store/useStore'
import { convertBudget } from '../lib/budget'
import CycleFields from './CycleFields'

// Presupuesto manual: para quien no quiere configurar ingresos fijos.
// Se elige cada cuánto (quincenal o mensual con día) y el monto por ciclo.
export default function ManualBudgetForm({ onSaved }) {
  const budget = useStore((s) => s.budget)
  const setBudget = useStore((s) => s.setBudget)
  const settings = useStore((s) => s.settings)
  const updateSettings = useStore((s) => s.updateSettings)
  const [amount, setAmount] = useState(budget > 0 ? String(budget) : '')
  const cycleName = settings.budgetCycle === 'monthly' ? 'mes' : 'quincena'

  const changeCycle = (nextType) => {
    if (nextType === settings.budgetCycle) return
    const converted = convertBudget(parseFloat(amount) || 0, settings.budgetCycle, nextType)
    updateSettings({ budgetCycle: nextType })
    if (converted > 0) setAmount(String(converted))
  }

  const submit = (event) => {
    event.preventDefault()
    const value = parseFloat(amount)
    if (!(value > 0)) return
    setBudget(value)
    onSaved?.(value)
  }

  return (
    <form onSubmit={submit} className="space-y-3 text-left">
      <CycleFields
        type={settings.budgetCycle}
        payday={settings.payday}
        onTypeChange={changeCycle}
        onPaydayChange={(payday) => updateSettings({ payday })}
      />
      <label htmlFor="manual-budget" className="block text-sm text-text-muted">
        Monto para cada {cycleName} (RD$)
      </label>
      <input
        id="manual-budget"
        type="number"
        inputMode="decimal"
        min="1"
        step="any"
        required
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-text outline-none focus:border-warning/60"
      />
      <button type="submit" className="min-h-11 w-full rounded-xl bg-primary px-4 font-medium text-white hover:bg-primary/90">
        Guardar presupuesto
      </button>
    </form>
  )
}
