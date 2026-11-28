import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { useStore } from '../store/useStore'
import { isIOS, isStandalone, notificationsSupported, permissionState, requestPermission } from '../lib/notify'

// Invitación amable (una sola vez) para activar avisos cuando ya hay notas con fecha.
export default function NotificationNudge({ hasReminders }) {
  const dismissed = useStore((s) => s.settings.nudgeDismissed)
  const updateSettings = useStore((s) => s.updateSettings)
  const [permission, setPermission] = useState(permissionState)

  const needsInstall = isIOS() && !isStandalone() && !notificationsSupported()
  if (!hasReminders || dismissed || permission === 'granted' || permission === 'denied') return null
  if (permission === 'unsupported' && !needsInstall) return null

  const dismiss = () => updateSettings({ nudgeDismissed: true })

  const enable = async () => {
    const result = await requestPermission()
    setPermission(result)
    if (result !== 'default') dismiss()
  }

  return (
    <section aria-label="Activar avisos" className="rounded-2xl border border-white/10 bg-surface p-4">
      <div className="flex items-start gap-3">
        <Bell size={20} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
        <div className="flex-1 text-sm">
          {needsInstall ? (
            <p className="text-text">
              Para que te avise en el iPhone, primero añade Fianza a tu pantalla de inicio.{' '}
              <Link to="/ajustes" className="text-warning underline underline-offset-2">
                Ver cómo
              </Link>
            </p>
          ) : (
            <p className="text-text">¿Quieres que te avise suavemente cuando llegue la hora de tus notas?</p>
          )}
          <div className="mt-3 flex gap-2">
            {!needsInstall && (
              <button
                type="button"
                onClick={enable}
                className="min-h-10 rounded-xl bg-warning/20 px-3 font-medium text-warning hover:bg-warning/30"
              >
                Activar avisos
              </button>
            )}
            <button
              type="button"
              onClick={dismiss}
              className="min-h-10 rounded-xl px-3 text-text-muted hover:text-text"
            >
              Ahora no
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
