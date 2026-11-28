import { useEffect, useState } from 'react'
import { BellRing, Check, Cloud, CloudOff, LogOut, RefreshCw, Stethoscope, X } from 'lucide-react'
import { useCloud } from '../store/useCloud'
import { cloudEnabled } from '../lib/cloud/client'
import { enablePush, disablePush, runCloudDiagnostics, sendCode, signOut, syncNow, verifyCode } from '../lib/cloud/cloudSync'
import { friendlyError } from '../lib/cloud/errors'

const INPUT = 'min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-text outline-none focus:border-warning/60'
const PRIMARY = 'min-h-11 rounded-xl bg-primary px-4 font-medium text-white hover:bg-primary/90 disabled:opacity-50'
const SECONDARY = 'flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-text hover:bg-white/15 disabled:opacity-50'

function ago(iso, now) {
  if (!iso) return 'todavía no'
  const minutes = Math.round((now - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'hace un momento'
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `hace ${hours} h`
  return `hace ${Math.round(hours / 24)} d`
}

function SignIn() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState('email') // 'email' | 'code'
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [wait, setWait] = useState(0)

  useEffect(() => {
    if (wait <= 0) return undefined
    const timer = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  const request = async (event) => {
    event?.preventDefault()
    if (!email.trim() || busy) return
    setBusy(true)
    setMessage('')
    try {
      await sendCode(email)
      setStep('code')
      setWait(30)
      setMessage(`Te envié un código a ${email.trim()}. Revisa también el correo no deseado.`)
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  const confirm = async (event) => {
    event.preventDefault()
    if (code.replace(/\s/g, '').length < 6 || busy) return
    setBusy(true)
    setMessage('')
    try {
      await verifyCode(email, code)
    } catch (error) {
      setMessage(error.message)
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-text-muted">
        Entra con tu correo para tener tus notas, tu dinero y tus fotos en el iPhone y en la computadora. No hay contraseña: te mando un código.
      </p>
      {step === 'email' ? (
        <form onSubmit={request} className="space-y-3">
          <label htmlFor="cloud-email" className="sr-only">Tu correo</label>
          <input id="cloud-email" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" className={INPUT} />
          <button type="submit" disabled={busy || !email.trim()} className={`${PRIMARY} w-full`}>
            {busy ? 'Enviando…' : 'Enviarme un código'}
          </button>
        </form>
      ) : (
        <form onSubmit={confirm} className="space-y-3">
          <label htmlFor="cloud-code" className="sr-only">Código de {email}</label>
          <input
            id="cloud-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            required
            maxLength={12}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^\d\s]/g, ''))}
            placeholder="Código del correo"
            className={`${INPUT} text-center text-xl tracking-[0.3em]`}
          />
          <button type="submit" disabled={busy || code.replace(/\s/g, '').length < 6} className={`${PRIMARY} w-full`}>
            {busy ? 'Entrando…' : 'Entrar'}
          </button>
          <div className="flex items-center justify-between text-sm">
            <button type="button" onClick={() => { setStep('email'); setCode(''); setMessage('') }} className="min-h-10 text-text-muted hover:text-text">
              Cambiar correo
            </button>
            <button type="button" disabled={wait > 0 || busy} onClick={request} className="min-h-10 text-text-muted hover:text-text disabled:opacity-50">
              {wait > 0 ? `Reenviar en ${wait} s` : 'Reenviar código'}
            </button>
          </div>
        </form>
      )}
      {message && <p role="status" className="text-sm text-warning">{message}</p>}
    </div>
  )
}

function Diagnostics() {
  const [steps, setSteps] = useState(null)
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    setSteps(null)
    try {
      setSteps(await runCloudDiagnostics())
    } catch (error) {
      setSteps([{ name: 'Diagnóstico', ok: false, detail: error?.message ?? String(error) }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <button type="button" onClick={run} disabled={busy} className={`${SECONDARY} w-full`}>
        <Stethoscope size={18} aria-hidden="true" /> {busy ? 'Probando…' : 'Probar la conexión'}
      </button>
      {steps && (
        <ul className="space-y-1.5 rounded-2xl bg-black/20 p-3 text-sm" aria-label="Resultado de la prueba">
          {steps.map((step) => (
            <li key={step.name} className="flex items-start gap-2">
              {step.ok ? <Check size={16} className="mt-0.5 shrink-0 text-success" aria-label="Bien" /> : <X size={16} className="mt-0.5 shrink-0 text-warning" aria-label="Falló" />}
              <span className="min-w-0 break-words text-text">
                {step.name}
                {step.detail && <span className="text-text-muted"> · {step.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function CloudCard({ onMessage }) {
  const status = useCloud((s) => s.status)
  const user = useCloud((s) => s.user)
  const lastSyncAt = useCloud((s) => s.lastSyncAt)
  const error = useCloud((s) => s.error)
  const pushState = useCloud((s) => s.pushState)
  const [now, setNow] = useState(() => Date.now())
  const [pushBusy, setPushBusy] = useState(false)

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  const togglePush = async () => {
    setPushBusy(true)
    try {
      if (pushState === 'on') await disablePush()
      else await enablePush()
      onMessage?.(pushState === 'on' ? 'Avisos con la app cerrada desactivados' : 'Listo: te aviso aunque la app esté cerrada')
    } catch (err) {
      onMessage?.(err?.message ?? friendlyError(err))
    } finally {
      setPushBusy(false)
    }
  }

  const title = (
    <h2 id="set-cloud" className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-text-muted">
      {status === 'off' ? <CloudOff size={16} aria-hidden="true" /> : <Cloud size={16} aria-hidden="true" />} Cuenta y sincronización
    </h2>
  )

  if (!cloudEnabled || status === 'off') {
    return (
      <section aria-labelledby="set-cloud" className="glass space-y-3 rounded-3xl p-5">
        {title}
        <p className="text-sm text-text-muted">
          La sincronización está apagada en modo desarrollo, para que los datos de ejemplo del simulador nunca lleguen a tu cuenta. En la versión publicada se enciende sola.
        </p>
      </section>
    )
  }

  if (status === 'loading') {
    return (
      <section aria-labelledby="set-cloud" className="glass space-y-3 rounded-3xl p-5">
        {title}
        <p className="text-sm text-text-muted">Revisando tu cuenta…</p>
      </section>
    )
  }

  if (!user) {
    return (
      <section aria-labelledby="set-cloud" className="glass space-y-3 rounded-3xl p-5">
        {title}
        <SignIn />
      </section>
    )
  }

  const statusText =
    status === 'syncing' ? 'Sincronizando…' : status === 'offline' ? 'Sin conexión. Se sincroniza cuando vuelva internet.' : status === 'error' ? `${error ?? 'No se pudo sincronizar.'} Se reintenta sola.` : `Al día · ${ago(lastSyncAt, now)}`

  return (
    <section aria-labelledby="set-cloud" className="glass space-y-4 rounded-3xl p-5">
      {title}
      <div>
        <p className="break-all text-text">{user.email}</p>
        <p role="status" aria-live="polite" className={`mt-0.5 text-sm ${status === 'error' || status === 'offline' ? 'text-warning' : 'text-text-muted'}`}>
          {statusText}
        </p>
      </div>

      <button type="button" onClick={() => syncNow()} disabled={status === 'syncing'} className={`${SECONDARY} w-full`}>
        <RefreshCw size={18} className={status === 'syncing' ? 'animate-spin' : ''} aria-hidden="true" /> Sincronizar ahora
      </button>

      <div className="space-y-1 border-t border-white/10 pt-4">
        <p className="flex items-center gap-2 text-text">
          <BellRing size={18} className="text-warning" aria-hidden="true" /> Avisos con la app cerrada
        </p>
        <p className="text-sm text-text-muted">
          {pushState === 'on' && 'Activados en este dispositivo.'}
          {pushState === 'off' && 'Actívalos en cada dispositivo donde quieras recibirlos.'}
          {pushState === 'blocked' && 'Están bloqueados. Puedes permitirlos en los ajustes del navegador o del sistema.'}
          {pushState === 'unsupported' && 'Este navegador no los permite. En iPhone, abre Fianza desde el ícono de tu pantalla de inicio.'}
          {pushState === 'unknown' && 'Revisando…'}
        </p>
        {(pushState === 'on' || pushState === 'off') && (
          <button type="button" onClick={togglePush} disabled={pushBusy} className={`${pushState === 'on' ? SECONDARY : PRIMARY} mt-2 w-full`}>
            {pushBusy ? 'Un momento…' : pushState === 'on' ? 'Desactivar en este dispositivo' : 'Activar avisos aquí'}
          </button>
        )}
      </div>

      <div className="border-t border-white/10 pt-4">
        <Diagnostics />
      </div>

      <button type="button" onClick={signOut} className="flex min-h-10 items-center gap-2 text-sm text-text-muted hover:text-text">
        <LogOut size={16} aria-hidden="true" /> Salir de esta cuenta
      </button>
      <p className="text-xs text-text-muted">Al salir, tus datos se quedan en este dispositivo; solo se detiene la sincronización.</p>
    </section>
  )
}
