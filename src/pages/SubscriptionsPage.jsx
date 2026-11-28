import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useStore } from '../store/useStore'
import { useToast } from '../hooks/useToast'
import { PLATFORMS, platformCategory, platformOf } from '../lib/platforms'
import SubHeader from '../components/SubHeader'
import Money from '../components/Money'
import PlatformIcon from '../components/PlatformIcon'
import Toast from '../components/Toast'

const INPUT = 'min-h-11 rounded-xl border border-white/10 bg-black/30 px-3 text-text outline-none focus:border-warning/60'

function SubscriptionForm({ platform, onCancel, onSave }) {
  const [name, setName] = useState(platform.id === 'otra' ? '' : platform.name)
  const [amount, setAmount] = useState('')
  const [day, setDay] = useState(() => new Date().getDate())
  const valid = name.trim() && parseFloat(amount) > 0

  const submit = (event) => {
    event.preventDefault()
    if (valid) onSave({ platform: platform.id, name: name.trim(), amount: Math.round(parseFloat(amount) * 100) / 100, day_of_month: Number(day) })
  }

  return (
    <form onSubmit={submit} aria-label={`Nueva suscripción: ${platform.name}`} className="glass animate-fade-in space-y-3 rounded-3xl p-5">
      <div className="flex items-center gap-3">
        <PlatformIcon platform={platform.id === 'otra' ? { name } : platform} />
        {platform.id === 'otra' ? (
          <>
            <label htmlFor="sub-name" className="sr-only">Nombre de la plataforma</label>
            <input id="sub-name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre de la plataforma" className={`${INPUT} min-w-0 flex-1`} />
          </>
        ) : (
          <p className="font-medium text-text">{platform.name}</p>
        )}
      </div>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor="sub-amount" className="mb-1.5 block text-sm text-text-muted">Monto mensual</label>
          <div className={`${INPUT} flex items-center focus-within:border-warning/60`}>
            <span className="mr-1 text-sm text-text-muted" aria-hidden="true">RD$</span>
            <input id="sub-amount" type="number" inputMode="decimal" step="any" min="0" required autoFocus={platform.id !== 'otra'} value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full bg-transparent outline-none" />
          </div>
        </div>
        <div className="w-32">
          <label htmlFor="sub-day" className="mb-1.5 block text-sm text-text-muted">Día de cobro</label>
          <select id="sub-day" value={day} onChange={(e) => setDay(e.target.value)} className={`${INPUT} w-full`}>
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>Día {d}</option>)}
          </select>
        </div>
      </div>
      <p className="text-xs text-text-muted">Se registra sola cada mes ese día, y ya cuenta en el plan del ciclo.</p>
      <div className="flex gap-2">
        <button type="submit" disabled={!valid} className="min-h-11 flex-1 rounded-xl bg-primary px-4 font-medium text-white hover:bg-primary/90 disabled:opacity-50">Guardar suscripción</button>
        <button type="button" onClick={onCancel} className="min-h-11 rounded-xl px-4 text-text-muted hover:text-text">Cancelar</button>
      </div>
    </form>
  )
}

export default function SubscriptionsPage() {
  const subscriptions = useStore((s) => s.subscriptions)
  const hidden = useStore((s) => s.settings.hideAmounts)
  const addSubscription = useStore((s) => s.addSubscription)
  const removeSubscription = useStore((s) => s.removeSubscription)
  const restoreSubscription = useStore((s) => s.restoreSubscription)
  const { toast, show, dismiss } = useToast()
  const [picking, setPicking] = useState(subscriptions.length === 0)
  const [platform, setPlatform] = useState(null)

  const save = (data) => {
    const today = new Date()
    // Si el día de cobro ya pasó este mes, el primer cobro que se registra es el del mes que viene.
    const lastProcessed = data.day_of_month < today.getDate() ? `${today.getFullYear()}-${today.getMonth() + 1}` : null
    addSubscription({ ...data, category_id: platformCategory(data.platform), last_processed: lastProcessed })
    setPlatform(null)
    setPicking(false)
    show(`${data.name} añadida`)
  }

  const remove = (sub) => {
    const removed = removeSubscription(sub.id)
    show(`${sub.name} eliminada`, { label: 'Deshacer', onClick: () => restoreSubscription(removed) })
  }

  const total = subscriptions.reduce((sum, s) => sum + Number(s.amount), 0)

  return (
    <main className="flex-1 space-y-5 overflow-y-auto px-4 pb-10 pt-4">
      <SubHeader title="Suscripciones" description="Solo plataformas que se cobran solas cada mes." />

      {subscriptions.length > 0 && (
        <section aria-label="Tus suscripciones">
          <ul className="glass divide-y divide-white/5 rounded-3xl px-4">
            {[...subscriptions].sort((a, b) => a.day_of_month - b.day_of_month).map((sub) => (
              <li key={sub.id} className="flex items-center gap-3 py-2.5">
                <PlatformIcon subscription={sub} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-text">{sub.name}</p>
                  <p className="text-xs text-text-muted">Día {sub.day_of_month} de cada mes{platformOf(sub)?.category === 'gym' ? ' · Gym' : ''}</p>
                </div>
                <Money value={Number(sub.amount)} hidden={hidden} className="text-sm text-text" />
                <button type="button" onClick={() => remove(sub)} aria-label={`Eliminar ${sub.name}`} className="flex h-10 w-10 items-center justify-center rounded-full text-text-muted hover:bg-white/5 hover:text-text">
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 px-1 text-xs text-text-muted">
            Al mes: <Money value={total} hidden={hidden} />
          </p>
        </section>
      )}

      {platform ? (
        <SubscriptionForm platform={platform} onSave={save} onCancel={() => setPlatform(null)} />
      ) : picking ? (
        <section aria-labelledby="platform-title" className="glass animate-fade-in space-y-3 rounded-3xl p-5">
          <h2 id="platform-title" className="text-sm font-semibold uppercase tracking-wider text-text-muted">Elige la plataforma</h2>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {PLATFORMS.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setPlatform(p)}
                  className="flex min-h-20 w-full flex-col items-center justify-center gap-1.5 rounded-2xl bg-white/5 px-1 py-2 text-center hover:bg-white/10"
                >
                  {p.id === 'otra' ? (
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.07] text-text" aria-hidden="true"><Plus size={18} /></span>
                  ) : (
                    <PlatformIcon platform={p} />
                  )}
                  <span className="text-xs leading-tight text-text">{p.name}</span>
                </button>
              </li>
            ))}
          </ul>
          {subscriptions.length > 0 && (
            <button type="button" onClick={() => setPicking(false)} className="min-h-10 w-full rounded-xl text-sm text-text-muted hover:text-text">Cancelar</button>
          )}
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 text-sm text-text-muted hover:border-white/30 hover:text-text"
        >
          <Plus size={16} aria-hidden="true" /> Añadir suscripción
        </button>
      )}

      <p className="px-1 text-xs text-text-muted">¿Luz, agua o internet? Esos van en Pagos fijos, porque el monto cambia cada mes.</p>
      <Toast toast={toast} onDismiss={dismiss} />
    </main>
  )
}
