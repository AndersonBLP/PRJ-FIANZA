import { useCallback, useEffect, useRef, useState } from 'react'
import { BellRing, Clock, ExternalLink, RotateCcw, RefreshCw, Smartphone, Monitor, Wallet } from 'lucide-react'
import { SCENARIOS } from '../lib/scenarios.js'
import { addTestReminder, applyScenario, getBackupInfo, restoreBackup, simulatePendingIncome } from './previewData.js'

const DEVICES = [
  { id: 'iphone15', label: 'iPhone 15', width: 393, height: 852, kind: 'phone' },
  { id: 'iphoneSE', label: 'iPhone SE', width: 375, height: 667, kind: 'phone' },
  { id: 'desktop', label: 'Computadora', width: 1280, height: 800, kind: 'desktop' },
]

const ZOOMS = [1, 0.85, 0.7]

const BUTTON =
  'flex min-h-10 w-full items-center gap-2 rounded-xl bg-white/5 px-3 text-left text-sm text-text transition-colors hover:bg-white/10 disabled:opacity-50'

function PanelSection({ title, children }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted">{title}</h2>
      {children}
    </section>
  )
}

// Marco de un dispositivo. El iframe se dibuja a su tamaño real y se escala para caber.
function DeviceFrame({ device, scale, frameRef }) {
  const isPhone = device.kind === 'phone'
  const border = isPhone ? 10 : 6
  const width = device.width * scale
  const height = device.height * scale

  return (
    <figure className="m-0 flex flex-col items-center gap-2">
      <div
        className={`overflow-hidden bg-background shadow-2xl ring-1 ring-white/10 ${isPhone ? 'rounded-[2.75rem]' : 'rounded-xl'}`}
        style={{ width: width + border * 2, height: height + border * 2, borderWidth: border, borderColor: '#0d0b0a' }}
      >
        <div className={`overflow-hidden ${isPhone ? 'rounded-[2.1rem]' : 'rounded-md'}`} style={{ width, height }}>
          <iframe
            ref={frameRef}
            src="/"
            title={`Fianza en ${device.label}`}
            style={{ width: device.width, height: device.height, transform: `scale(${scale})`, transformOrigin: 'top left' }}
            className="block border-0"
          />
        </div>
      </div>
      <figcaption className="text-xs text-text-muted">
        {device.label} · {device.width}×{device.height}
        {scale < 1 && ` · ${Math.round(scale * 100)}%`}
      </figcaption>
    </figure>
  )
}

export default function PreviewApp() {
  const [visible, setVisible] = useState({ iphone15: true, iphoneSE: false, desktop: true })
  const [zoom, setZoom] = useState(ZOOMS[0])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [activeScenario, setActiveScenario] = useState(null)
  const [backup, setBackup] = useState(null)
  const [areaWidth, setAreaWidth] = useState(1000)
  const areaRef = useRef(null)
  const frames = useRef({})

  useEffect(() => {
    getBackupInfo().then(setBackup)
  }, [])

  useEffect(() => {
    if (!areaRef.current) return undefined
    const observer = new ResizeObserver(([entry]) => setAreaWidth(entry.contentRect.width))
    observer.observe(areaRef.current)
    return () => observer.disconnect()
  }, [])

  // Recarga cada marco conservando la pantalla en la que estaba.
  const reloadFrames = useCallback(() => {
    Object.values(frames.current).forEach((frame) => frame?.contentWindow?.location.reload())
  }, [])

  const run = async (action, message) => {
    setBusy(true)
    try {
      await action()
      setStatus(message)
    } catch (error) {
      setStatus(`No se pudo: ${error.message}`)
    } finally {
      setBusy(false)
    }
  }

  const loadScenario = (scenario) =>
    run(async () => {
      await applyScenario(scenario.id)
      setActiveScenario(scenario.id)
      setBackup(await getBackupInfo())
      reloadFrames()
    }, `Escenario cargado: ${scenario.label}`)

  const restore = () =>
    run(async () => {
      await restoreBackup()
      setBackup(null)
      setActiveScenario(null)
      reloadFrames()
    }, 'Tus datos originales volvieron')

  const phones = DEVICES.filter((d) => d.kind === 'phone' && visible[d.id])
  const desktop = visible.desktop ? DEVICES.find((d) => d.id === 'desktop') : null

  // La computadora va al lado de los teléfonos si cabe a un tamaño legible; si no, debajo.
  const GAP = 40
  const FRAME_BORDER = 20
  const phonesWidth = phones.reduce((sum, d) => sum + d.width * zoom + FRAME_BORDER + GAP, 0)
  const usable = areaWidth - 48
  const sideScale = desktop ? (usable - phonesWidth - 12) / desktop.width : 0
  const sideBySide = desktop && phones.length > 0 && sideScale >= 0.5
  const desktopScale = desktop ? Math.min(1, sideBySide ? sideScale : (usable - 12) / desktop.width) : 1

  return (
    <div className="flex min-h-screen flex-col bg-[#141210] text-text lg:flex-row">
      <aside className="space-y-6 border-b border-white/10 p-5 lg:sticky lg:top-0 lg:h-screen lg:w-80 lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <header>
          <h1 className="text-xl font-semibold">Simulador de Fianza</h1>
          <p className="mt-1 text-sm text-text-muted">
            Lo que cambies en un marco aparece en los demás al instante. Se guarda en los datos de esta computadora.
          </p>
        </header>

        <PanelSection title="Escenarios">
          {SCENARIOS.map((scenario) => (
            <button
              key={scenario.id}
              type="button"
              disabled={busy}
              onClick={() => loadScenario(scenario)}
              aria-pressed={activeScenario === scenario.id}
              className={`${BUTTON} flex-col items-start gap-0.5 py-2 ${activeScenario === scenario.id ? 'ring-1 ring-warning/60' : ''}`}
            >
              <span className="font-medium">{scenario.label}</span>
              <span className="text-xs text-text-muted">{scenario.description}</span>
            </button>
          ))}
        </PanelSection>

        <PanelSection title="Simular">
          <button type="button" disabled={busy} className={BUTTON} onClick={() => run(() => addTestReminder(0), 'Recordatorio enviado: míralo arriba en cada marco')}>
            <BellRing size={16} className="text-warning" aria-hidden="true" /> Recordatorio ahora
          </button>
          <button
            type="button"
            disabled={busy}
            className={BUTTON}
            onClick={() => run(() => addTestReminder(60), 'Llegará en 1 minuto. Cambia de pestaña para ver la notificación del sistema.')}
          >
            <Clock size={16} className="text-warning" aria-hidden="true" /> Recordatorio en 1 minuto
          </button>
          <button
            type="button"
            disabled={busy}
            className={BUTTON}
            onClick={() => run(simulatePendingIncome, 'Listo: en Hoy y en Dinero aparece "¿Ya te llegó?"')}
          >
            <Wallet size={16} className="text-success" aria-hidden="true" /> Cobro sin confirmar
          </button>
          <button type="button" disabled={busy} className={BUTTON} onClick={() => { reloadFrames(); setStatus('Vistas recargadas') }}>
            <RefreshCw size={16} aria-hidden="true" /> Recargar vistas
          </button>
        </PanelSection>

        <PanelSection title="Dispositivos">
          {DEVICES.map((device) => (
            <label key={device.id} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={visible[device.id]}
                onChange={(e) => setVisible((v) => ({ ...v, [device.id]: e.target.checked }))}
                className="h-4 w-4 accent-[#e3b15c]"
              />
              {device.kind === 'phone' ? <Smartphone size={16} aria-hidden="true" /> : <Monitor size={16} aria-hidden="true" />}
              {device.label}
            </label>
          ))}
          <label className="flex items-center justify-between gap-2 pt-1 text-sm">
            <span className="text-text-muted">Tamaño de los teléfonos</span>
            <select
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="min-h-9 rounded-lg border border-white/10 bg-surface px-2 text-text"
            >
              {ZOOMS.map((z) => (
                <option key={z} value={z}>{Math.round(z * 100)}%</option>
              ))}
            </select>
          </label>
          <a href="/" target="_blank" rel="noreferrer" className={`${BUTTON} mt-1`}>
            <ExternalLink size={16} aria-hidden="true" /> Abrir la app en otra pestaña
          </a>
        </PanelSection>

        <PanelSection title="Tus datos">
          {backup ? (
            <>
              <p className="text-sm text-text-muted">
                Guardé lo que tenías antes del primer escenario (
                {new Date(backup.savedAt).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' })}).
              </p>
              <button type="button" disabled={busy} className={BUTTON} onClick={restore}>
                <RotateCcw size={16} aria-hidden="true" /> Restaurar mis datos
              </button>
            </>
          ) : (
            <p className="text-sm text-text-muted">
              Si ya tenías datos aquí, se guardan solos antes de cargar el primer escenario y puedes volver a ellos.
            </p>
          )}
        </PanelSection>

        <PanelSection title="En tu iPhone real">
          <p className="text-sm text-text-muted">
            Con el celular en el mismo Wi-Fi, ejecuta <code className="rounded bg-white/10 px-1 text-text">npm run dev:movil</code> y abre en
            Safari la dirección “Network” que aparece en la terminal.
          </p>
        </PanelSection>

        <p role="status" aria-live="polite" className="min-h-5 text-sm text-warning">
          {status}
        </p>
      </aside>

      <main ref={areaRef} className="flex-1 space-y-10 overflow-x-hidden p-6">
        {phones.length === 0 && !desktop && (
          <p className="pt-20 text-center text-text-muted">Elige al menos un dispositivo en el panel.</p>
        )}
        <div className={`flex items-start justify-center gap-10 ${sideBySide ? '' : 'flex-wrap'}`}>
          {phones.map((device) => (
            <DeviceFrame key={device.id} device={device} scale={zoom} frameRef={(el) => { frames.current[device.id] = el }} />
          ))}
          {desktop && (
            <div className={sideBySide ? '' : 'flex w-full justify-center'}>
              <DeviceFrame device={desktop} scale={desktopScale} frameRef={(el) => { frames.current.desktop = el }} />
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
