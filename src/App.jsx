import { useEffect } from 'react'
import { Navigate, Routes, Route, NavLink } from 'react-router-dom'
import { Bookmark, Leaf, PlusCircle, Settings, Wallet } from 'lucide-react'
import { useStore } from './store/useStore'
import { useNotes } from './store/useNotes'
import { useSaved } from './store/useSaved'
import { useReminders } from './hooks/useReminders'
import { useRecurringReminders } from './hooks/useRecurringReminders'
import { useCloudSync } from './hooks/useCloudSync'
import ReminderBanner from './components/ReminderBanner'
import PaymentPrompt from './components/PaymentPrompt'
import TodayPage from './pages/TodayPage'
import MoneyPage from './pages/MoneyPage'
import IncomesPage from './pages/IncomesPage'
import SubscriptionsPage from './pages/SubscriptionsPage'
import FixedPaymentsPage from './pages/FixedPaymentsPage'
import CapturePage from './pages/CapturePage'
import DebtsPage from './pages/DebtsPage'
import SettingsPage from './pages/SettingsPage'
import SavedPage from './pages/SavedPage'

function tabClass({ isActive }) {
  return `flex flex-1 flex-col items-center justify-center gap-1 transition-colors ${isActive ? 'text-warning' : 'text-text-muted hover:text-text'}`
}

function App() {
  const initStore = useStore((s) => s.initStore)
  const initNotes = useNotes((s) => s.initNotes)
  const storeReady = useStore((s) => s.ready)
  const notesReady = useNotes((s) => s.ready)
  const initSaved = useSaved((s) => s.initSaved)

  useReminders()
  useRecurringReminders()
  useCloudSync()

  useEffect(() => {
    initStore()
    initNotes()
    initSaved()
  }, [initStore, initNotes, initSaved])

  // Al volver a la app se despejan las tareas hechas hace más de 7 días
  // (en el iPhone la app puede quedar abierta en memoria varios días).
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && useNotes.getState().ready) useNotes.getState().cleanup()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <ReminderBanner />

      <div className="flex min-h-0 flex-1 flex-col">
        {storeReady && notesReady && (
          <Routes>
            <Route path="/" element={<TodayPage />} />
            <Route path="/dinero" element={<MoneyPage />} />
            <Route path="/dinero/ingresos" element={<IncomesPage />} />
            <Route path="/dinero/suscripciones" element={<SubscriptionsPage />} />
            <Route path="/dinero/fijos" element={<FixedPaymentsPage />} />
            <Route path="/dinero/deudas" element={<DebtsPage />} />
            <Route path="/capture" element={<CapturePage />} />
            <Route path="/guardado" element={<SavedPage />} />
            <Route path="/ajustes" element={<SettingsPage />} />
            {/* Direcciones de versiones anteriores */}
            <Route path="/presupuesto" element={<Navigate to="/dinero" replace />} />
            <Route path="/debts" element={<Navigate to="/dinero/deudas" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </div>

      <PaymentPrompt />

      <nav
        aria-label="Navegación principal"
        className="pb-safe z-40 flex h-20 shrink-0 items-center rounded-t-3xl border-t border-white/10 bg-surface/95 px-3 pt-2 backdrop-blur-xl"
      >
        <NavLink to="/" end className={tabClass}>
          <Leaf size={24} aria-hidden="true" />
          <span className="text-[11px] font-medium">Hoy</span>
        </NavLink>
        <NavLink to="/dinero" className={tabClass}>
          <Wallet size={24} aria-hidden="true" />
          <span className="text-[11px] font-medium">Dinero</span>
        </NavLink>
        <NavLink to="/capture" className="flex flex-1 -translate-y-4 flex-col items-center justify-center gap-1">
          {({ isActive }) => (
            <>
              <span
                className={`flex h-14 w-14 items-center justify-center rounded-full border border-white/10 shadow-xl ${
                  isActive ? 'bg-primary text-white' : 'bg-surface text-warning'
                }`}
              >
                <PlusCircle size={30} aria-hidden="true" />
              </span>
              <span className={`text-[11px] font-medium ${isActive ? 'text-warning' : 'text-text-muted'}`}>Registrar</span>
            </>
          )}
        </NavLink>
        <NavLink to="/guardado" className={tabClass}>
          <Bookmark size={24} aria-hidden="true" />
          <span className="text-[11px] font-medium">Guardado</span>
        </NavLink>
        <NavLink to="/ajustes" className={tabClass}>
          <Settings size={24} aria-hidden="true" />
          <span className="text-[11px] font-medium">Ajustes</span>
        </NavLink>
      </nav>
    </div>
  )
}

export default App
