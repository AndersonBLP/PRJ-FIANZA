import { Link } from 'react-router-dom'
import { Cloud } from 'lucide-react'
import { useStore } from '../store/useStore'
import { useCloud } from '../store/useCloud'

// Invitación amable a entrar con el correo, mientras no haya una cuenta en este dispositivo.
export default function CloudNudge() {
  const status = useCloud((s) => s.status)
  const dismissed = useStore((s) => s.settings.cloudNudgeDismissed)
  const updateSettings = useStore((s) => s.updateSettings)

  if (status !== 'signedOut' || dismissed) return null

  return (
    <section aria-label="Entrar con tu correo" className="rounded-2xl border border-white/10 bg-surface p-4">
      <div className="flex items-start gap-3">
        <Cloud size={20} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
        <div className="flex-1 text-sm">
          <p className="text-text">Entra con tu correo para tener tus notas, tu dinero y tus fotos en el iPhone y en la computadora.</p>
          <div className="mt-3 flex gap-2">
            <Link to="/ajustes" className="flex min-h-10 items-center rounded-xl bg-warning/20 px-3 font-medium text-warning hover:bg-warning/30">
              Entrar
            </Link>
            <button type="button" onClick={() => updateSettings({ cloudNudgeDismissed: true })} className="min-h-10 rounded-xl px-3 text-text-muted hover:text-text">
              Ahora no
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
