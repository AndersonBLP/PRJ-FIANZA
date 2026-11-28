import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, ChevronRight, Download, ShieldCheck, Upload } from 'lucide-react'
import { useStore } from '../store/useStore'
import { useNotes } from '../store/useNotes'
import { useSaved } from '../store/useSaved'
import { hasMedia, loadMedia, saveMedia } from '../lib/media'
import { blobToDataUrl, dataUrlToBlob } from '../lib/dataUrl'
import { useToast } from '../hooks/useToast'
import { buildBackup, mergeBackup, parseBackup, saveBackupFile } from '../lib/backup'
import { isPersisted, requestPersistence } from '../lib/storage'
import { isIOS, isStandalone, notificationsSupported, permissionState, requestPermission } from '../lib/notify'
import CloudCard from '../components/CloudCard'
import Toast from '../components/Toast'

const INPUT =
  'min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-text outline-none focus:border-warning/60'
// Presupuesto, ingresos fijos y suscripciones viven ahora en la pestaña Dinero.
const PRIMARY_BUTTON = 'min-h-11 rounded-xl bg-primary px-4 font-medium text-white hover:bg-primary/90'
const SECONDARY_BUTTON = 'flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-text hover:bg-white/15'

function Card({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="glass space-y-4 rounded-3xl p-5">
      <h2 id={id} className="text-sm font-semibold uppercase tracking-wider text-text-muted">
        {title}
      </h2>
      {children}
    </section>
  )
}

const PERMISSION_TEXT = {
  granted: 'Avisos activados en este dispositivo.',
  denied: 'Los avisos están bloqueados. Puedes activarlos desde los ajustes del navegador o del sistema.',
  default: 'Todavía no están activados.',
  unsupported: 'Este navegador no permite notificaciones.',
}

function hourLabel(hour) {
  return new Date(2000, 0, 1, hour).toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit' })
}

export default function SettingsPage() {
  const { toast, show, dismiss } = useToast()
  const fileInput = useRef(null)

  const settings = useStore((s) => s.settings)
  const updateSettings = useStore((s) => s.updateSettings)

  const [permission, setPermission] = useState(permissionState)
  const [persisted, setPersisted] = useState(null)

  useEffect(() => {
    isPersisted().then(setPersisted)
  }, [])

  const enableNotifications = async () => {
    setPermission(await requestPermission())
  }

  const currentData = () => {
    const { transactions, debts, subscriptions: subs, incomes, fixedPayments, budget: b } = useStore.getState()
    return {
      transactions, debts, subscriptions: subs, incomes, fixedPayments, budget: b,
      notes: useNotes.getState().notes,
      saved: useSaved.getState().items,
    }
  }

  const exportBackup = async () => {
    const data = currentData()
    // Fotos y audios de Guardado van dentro del mismo archivo.
    const media = {}
    for (const item of data.saved.filter((i) => !i.deleted_at)) {
      for (const attachment of item.attachments ?? []) {
        const blob = await loadMedia(attachment.id)
        if (blob) media[attachment.id] = await blobToDataUrl(blob)
      }
    }
    const backup = buildBackup({ ...data, media, settings: useStore.getState().settings })
    const result = await saveBackupFile(backup)
    if (result === 'cancelled') return
    updateSettings({ lastBackupAt: new Date().toISOString() })
    setPersisted(await requestPersistence())
    show(result === 'shared' ? 'Copia lista para guardar' : 'Copia descargada')
  }

  const importBackup = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const incoming = parseBackup(await file.text())
      const { data, summary } = mergeBackup(currentData(), incoming)
      // Primero los archivos, así las notas de Guardado ya encuentran sus fotos al aparecer.
      // Un archivo dañado no detiene el resto: se cuenta y se avisa al final.
      let damaged = 0
      for (const [id, dataUrl] of Object.entries(incoming.media)) {
        try {
          if (!(await hasMedia(id))) await saveMedia(id, dataUrlToBlob(dataUrl))
        } catch {
          damaged += 1
        }
      }
      useStore.getState().importData(data)
      useNotes.getState().setNotes(data.notes)
      useSaved.getState().setItems(data.saved)
      if (damaged > 0) {
        show(`Listo, pero ${damaged} ${damaged === 1 ? 'archivo no se pudo' : 'archivos no se pudieron'} recuperar`)
        return
      }
      show(summary.added + summary.updated === 0 ? 'No había nada nuevo que añadir' : `Listo: ${summary.added} nuevos, ${summary.updated} actualizados`)
    } catch (error) {
      show(error.message)
    }
  }

  const lastBackup = settings.lastBackupAt
    ? new Date(settings.lastBackupAt).toLocaleDateString('es-DO', { day: 'numeric', month: 'long', year: 'numeric' })
    : 'Todavía no has guardado una copia'

  return (
    <main className="flex-1 space-y-5 overflow-y-auto px-4 pb-10 pt-4">
      <header className="px-1">
        <h1 className="text-2xl font-semibold text-text">Ajustes</h1>
      </header>

      <CloudCard onMessage={show} />

      <Link to="/dinero" className="glass flex min-h-14 items-center gap-3 rounded-3xl px-5 text-sm text-text hover:bg-white/[0.03]">
        <span className="flex-1">Presupuesto, ingresos fijos y suscripciones</span>
        <span className="text-text-muted">en Dinero</span>
        <ChevronRight size={16} className="text-text-muted" aria-hidden="true" />
      </Link>

      <Card id="set-privacy" title="Calma">
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span>
            <span className="block text-text">Ocultar montos</span>
            <span className="block text-sm text-text-muted">Se muestran solo cuando tú lo decidas con el ojo.</span>
          </span>
          <input
            type="checkbox"
            checked={settings.hideAmounts}
            onChange={(e) => updateSettings({ hideAmounts: e.target.checked })}
            className="h-6 w-6 shrink-0 accent-[#e3b15c]"
          />
        </label>
      </Card>

      <Card id="set-reminders" title="Avisos">
        <p className="flex items-start gap-2 text-sm text-text-muted">
          <Bell size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          {PERMISSION_TEXT[permission]}
        </p>
        {permission === 'default' && notificationsSupported() && (
          <button type="button" onClick={enableNotifications} className={`${PRIMARY_BUTTON} w-full`}>
            Activar avisos
          </button>
        )}
        {isIOS() && !isStandalone() && (
          <p className="rounded-xl bg-warning/10 p-3 text-sm text-text">
            En iPhone los avisos solo funcionan si abres Fianza desde el ícono de tu pantalla de inicio (instrucciones abajo).
          </p>
        )}
        <div>
          <label htmlFor="reminder-hour" className="mb-1 block text-sm text-text-muted">
            Hora habitual para recordatorios sin hora
          </label>
          <select
            id="reminder-hour"
            className={INPUT}
            value={settings.reminderHour}
            onChange={(e) => updateSettings({ reminderHour: Number(e.target.value) })}
          >
            {Array.from({ length: 16 }, (_, i) => i + 6).map((h) => (
              <option key={h} value={h}>{hourLabel(h)}</option>
            ))}
          </select>
        </div>
        <p className="text-sm text-text-muted">
          Los avisos llegan mientras la app está abierta o en segundo plano. Si la cierras por completo, los verás apenas la abras.
        </p>
      </Card>

      <Card id="set-data" title="Tus datos">
        <p className="flex items-start gap-2 text-sm text-text-muted">
          <ShieldCheck size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          Todo se guarda en este dispositivo.{' '}
          {persisted === true && 'El navegador ya protege estos datos de borrados automáticos.'}
          {persisted === false && 'Instala la app en tu pantalla de inicio y guarda copias para estar tranquilo.'}
        </p>
        <p className="text-sm text-text-muted">Última copia: {lastBackup}</p>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={exportBackup} className={SECONDARY_BUTTON}>
            <Download size={18} aria-hidden="true" /> Guardar copia
          </button>
          <button type="button" onClick={() => fileInput.current?.click()} className={SECONDARY_BUTTON}>
            <Upload size={18} aria-hidden="true" /> Importar
          </button>
        </div>
        <input ref={fileInput} type="file" accept="application/json,.json" onChange={importBackup} className="hidden" aria-label="Archivo de copia de seguridad" />
        <p className="text-sm text-text-muted">
          Importar combina la copia con lo que ya tienes: no borra nada. La copia incluye las fotos y audios de Guardado, así que puede pesar varios MB.
        </p>
      </Card>

      <details className="glass rounded-3xl p-5">
        <summary className="min-h-8 cursor-pointer text-sm font-semibold uppercase tracking-wider text-text-muted">
          Instalar en el iPhone
        </summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-text">
          <li>Abre la dirección de Fianza en Safari.</li>
          <li>Toca el botón Compartir.</li>
          <li>Elige “Añadir a pantalla de inicio” y confirma.</li>
          <li>Abre Fianza desde ese ícono y activa los avisos.</li>
        </ol>
      </details>

      <Toast toast={toast} onDismiss={dismiss} />
    </main>
  )
}
