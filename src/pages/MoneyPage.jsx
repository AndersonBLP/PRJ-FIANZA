import { lazy, Suspense, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, PieChart as PieChartIcon, Trash2, Wallet } from 'lucide-react'
import { useStore } from '../store/useStore'
import { useMoney } from '../hooks/useMoney'
import { useToast } from '../hooks/useToast'
import { cycleTitle, daysBetween, expensesByCategory } from '../lib/budget'
import { categoryById } from '../lib/categories'
import { addDays, startOfDay } from '../lib/dates'
import WeekBar from '../components/WeekBar'
import Money from '../components/Money'
import PrivacyToggle from '../components/PrivacyToggle'
import Segmented from '../components/Segmented'
import CommitmentRow from '../components/CommitmentRow'
import IncomeLineRow from '../components/IncomeLineRow'
import IncomeCheck from '../components/IncomeCheck'
import PlanPaymentForm from '../components/PlanPaymentForm'
import ManualBudgetForm from '../components/ManualBudgetForm'
import Toast from '../components/Toast'

const SpendingChart = lazy(() => import('../components/SpendingChart'))

// Colores suaves, sin rojos.
const COLORS = ['#8fb89a', '#e3b15c', '#d4a373', '#a89f93', '#7fa6b8', '#c49bb0', '#b8b27a']
const VIEWS = [
  { value: 'current', label: 'Este ciclo' },
  { value: 'next', label: 'Próximo' },
]
const SECTION_TITLE = 'mb-1 px-1 text-sm font-semibold uppercase tracking-wider text-text-muted'

function MoneySetup() {
  const navigate = useNavigate()
  const [manual, setManual] = useState(false)
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 overflow-y-auto p-6 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-full bg-warning/15 text-warning">
        <Wallet size={36} aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-semibold">Empecemos por lo que cobras</h1>
      <p className="max-w-xs text-text-muted">
        Con tus ingresos fijos te muestro en cada quincena cuánto te queda libre después de tus pagos fijos, sin números que asusten.
      </p>
      {manual ? (
        <div className="w-full max-w-xs">
          <ManualBudgetForm />
        </div>
      ) : (
        <div className="flex w-full max-w-xs flex-col gap-2">
          <button
            type="button"
            onClick={() => navigate('/dinero/ingresos?nuevo=1')}
            className="min-h-12 rounded-xl bg-primary px-6 font-semibold text-white hover:bg-primary/90"
          >
            Añadir mi ingreso fijo
          </button>
          <button type="button" onClick={() => setManual(true)} className="min-h-11 rounded-xl px-4 text-sm text-text-muted hover:text-text">
            Prefiero poner un monto por ciclo
          </button>
        </div>
      )}
    </main>
  )
}

function FixedLinks() {
  const incomes = useStore((s) => s.incomes).filter((i) => !i.deleted_at)
  const subscriptions = useStore((s) => s.subscriptions)
  const fixedPayments = useStore((s) => s.fixedPayments)
  const debts = useStore((s) => s.debts).filter((d) => Number(d.balance) > 0)
  const days = [...new Set(incomes.flatMap((i) => i.schedule.map((e) => Number(e.day))))].sort((a, b) => a - b)
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

  const links = [
    { to: '/dinero/ingresos', icon: '💼', label: 'Ingresos fijos', detail: days.length ? `días ${days.join(' y ')}` : 'sin configurar' },
    { to: '/dinero/suscripciones', icon: '🔁', label: 'Suscripciones', detail: plural(subscriptions.length, 'activa', 'activas') },
    { to: '/dinero/fijos', icon: '📅', label: 'Pagos fijos', detail: fixedPayments.length ? plural(fixedPayments.length, 'pago', 'pagos') : 'luz, agua, internet…' },
    { to: '/dinero/deudas', icon: '🏦', label: 'Deudas y préstamos', detail: debts.length ? plural(debts.length, 'activa', 'activas') : 'ninguna' },
  ]
  return (
    <section aria-labelledby="fixed-title">
      <h2 id="fixed-title" className={SECTION_TITLE}>Lo fijo</h2>
      <ul className="glass divide-y divide-white/5 rounded-3xl">
        {links.map((link) => (
          <li key={link.to}>
            <Link to={link.to} className="flex min-h-14 items-center gap-3 px-4 hover:bg-white/[0.03]">
              <span className="text-lg" aria-hidden="true">{link.icon}</span>
              <span className="flex-1 text-sm text-text">{link.label}</span>
              <span className="text-sm text-text-muted">{link.detail}</span>
              <ChevronRight size={16} className="text-text-muted" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function CurrentCycle({ money, hidden, showChart, onToast }) {
  const deleteTransaction = useStore((s) => s.deleteTransaction)
  const restoreTransaction = useStore((s) => s.restoreTransaction)
  const { current, mode } = money
  const { bar, cycle } = current
  const pending = current.commitments.filter((c) => !c.paid)
  const spent = bar.spent

  const chartData = Object.entries(expensesByCategory(current.activeTransactions))
    .map(([categoryId, value], index) => ({ name: categoryById(categoryId)?.name ?? 'Otro', value, fill: COLORS[index % COLORS.length] }))
    .sort((a, b) => b.value - a.value)

  const handleDelete = (id) => {
    const removed = deleteTransaction(id)
    if (removed) onToast('Movimiento eliminado', { label: 'Deshacer', onClick: () => restoreTransaction(removed) })
  }

  return (
    <>
      <section aria-labelledby="week-title" className="glass space-y-4 rounded-3xl p-5">
        <h2 id="week-title" className="text-sm font-semibold uppercase tracking-wider text-text-muted">Disponible para esta semana</h2>
        <WeekBar budget={bar} hidden={hidden} />
        <dl className="grid grid-cols-2 gap-3 border-t border-white/10 pt-4 text-sm">
          <div>
            <dt className="text-text-muted">Faltan</dt>
            <dd className="mt-0.5 font-medium text-text">{cycle.daysRemaining} {cycle.daysRemaining === 1 ? 'día' : 'días'}</dd>
          </div>
          {!hidden && (
            <>
              <div>
                <dt className="text-text-muted">Límite diario</dt>
                <dd className="mt-0.5 font-medium text-text"><Money value={bar.dailyLimit} /></dd>
              </div>
              <div>
                <dt className="text-text-muted">Libre en {cycle.name === 'mes' ? 'el mes' : 'la quincena'}</dt>
                <dd className="mt-0.5 font-medium text-text"><Money value={bar.available} /></dd>
              </div>
              <div>
                <dt className="text-text-muted">{mode === 'auto' ? 'Cobro del ciclo' : 'Presupuesto'}</dt>
                <dd className="mt-0.5 font-medium text-text"><Money value={current.base} /></dd>
              </div>
            </>
          )}
        </dl>
      </section>

      {showChart && chartData.length > 0 && (
        <section aria-labelledby="chart-title" className="glass animate-fade-in rounded-3xl p-4">
          <h2 id="chart-title" className="mb-2 text-center text-sm font-semibold uppercase tracking-wider text-text-muted">Gastos por categoría</h2>
          <Suspense fallback={<p className="py-10 text-center text-sm text-text-muted">Cargando…</p>}>
            <SpendingChart data={chartData} hidden={hidden} total={spent} />
          </Suspense>
        </section>
      )}

      {pending.length > 0 && (
        <section aria-labelledby="pending-title">
          <h2 id="pending-title" className={SECTION_TITLE}>Por pagar en este ciclo</h2>
          <ul className="glass divide-y divide-white/5 rounded-3xl px-4">
            {pending.map((item) => <CommitmentRow key={item.key} item={item} hidden={hidden} />)}
          </ul>
          <p className="mt-1.5 px-1 text-xs text-text-muted">Ya está apartado: el límite diario cuenta con estos pagos.</p>
        </section>
      )}

      <section aria-labelledby="moves-title">
        <h2 id="moves-title" className={SECTION_TITLE}>Movimientos {cycle.name === 'mes' ? 'del mes' : 'de la quincena'}</h2>
        {current.activeTransactions.length === 0 ? (
          <p className="px-1 py-4 text-text-muted">Todavía no hay movimientos en {cycle.name === 'mes' ? 'este mes' : 'esta quincena'}.</p>
        ) : (
          <ul className="space-y-2">
            {current.activeTransactions.slice(0, 10).map((tx) => {
              const category = categoryById(tx.category_id)
              const label = tx.note || category?.name || 'Movimiento'
              // Los pagos de deudas viejos (sin debt_id) no se borran aquí: el saldo no se podría devolver.
              const locked = tx.category_id === 'debt_payment' && !tx.debt_id
              return (
                <li key={tx.id} className="glass flex items-center gap-3 rounded-2xl py-2 pl-4 pr-1">
                  <span className="text-xl" aria-hidden="true">{category?.icon ?? (tx.type === 'income' ? '💰' : '💸')}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-text">{label}</p>
                    <p className="text-xs text-text-muted">{tx.date}</p>
                  </div>
                  <Money
                    value={tx.type === 'income' ? tx.amount : -tx.amount}
                    hidden={hidden}
                    signed
                    className={`text-sm font-semibold ${tx.type === 'income' ? 'text-success' : 'text-text'}`}
                  />
                  {locked ? (
                    <span className="w-11" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDelete(tx.id)}
                      aria-label={`Eliminar movimiento: ${label}`}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-text-muted hover:bg-white/5 hover:text-text"
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <PlanPaymentForm
        defaultDate={addDays(startOfDay(new Date()), 1)}
        max={cycle.end}
        onSaved={() => onToast('Pago planeado. Te lo recuerdo ese día.')}
      />
    </>
  )
}

function NextCycle({ money, hidden, onToast }) {
  const { next, mode } = money
  const startsIn = daysBetween(startOfDay(new Date()), next.cycle.start)
  const percent = Math.round(next.ratio * 100)
  const tight = next.spendable <= 0

  return (
    <>
      <section aria-labelledby="next-title" className="glass space-y-4 rounded-3xl p-5">
        <div>
          <h2 id="next-title" className="text-lg font-semibold text-text">{next.cycle.name === 'mes' ? 'Próximo mes' : next.cycle.name === 'quincena' ? 'Próxima quincena' : 'Próximo ciclo'}</h2>
          <p className="text-sm text-text-muted">{startsIn <= 1 ? 'Empieza mañana' : `Empieza en ${startsIn} días`} · {next.cycle.daysInCycle} días</p>
        </div>

        <div className="space-y-2">
          <div
            role="progressbar"
            aria-label="Parte de lo que cobras que queda libre"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-3 overflow-hidden rounded-full bg-white/10"
          >
            <div className={`h-full rounded-full ${percent >= 40 ? 'bg-success' : percent >= 20 ? 'bg-warning' : 'bg-text-muted'}`} style={{ width: `${Math.max(percent, 4)}%` }} />
          </div>
          <p className="text-sm text-text">
            {tight
              ? 'Viene justo: lo fijo se lleva lo que cobras. Con tiempo se puede mover algún pago.'
              : `Después de tus pagos fijos te queda el ${percent}% para el día a día.`}
          </p>
        </div>

        {!hidden && !tight && (
          <dl className="grid grid-cols-2 gap-3 border-t border-white/10 pt-4 text-sm">
            <div>
              <dt className="text-text-muted">Te queda para gastar</dt>
              <dd className="mt-0.5 text-lg font-semibold text-text"><Money value={next.spendable} /></dd>
            </div>
            <div>
              <dt className="text-text-muted">Por día, más o menos</dt>
              <dd className="mt-0.5 text-lg font-semibold text-text"><Money value={Math.floor(next.perDay)} /></dd>
            </div>
          </dl>
        )}
      </section>

      <section aria-labelledby="next-income-title">
        <h2 id="next-income-title" className={SECTION_TITLE}>Lo que entra</h2>
        <ul className="glass divide-y divide-white/5 rounded-3xl px-4">
          {mode === 'auto' ? (
            next.incomeLines.map((line) => <IncomeLineRow key={`${line.income.id}-${line.key}`} line={line} hidden={hidden} />)
          ) : (
            <li className="flex items-center gap-3 py-3 text-sm">
              <span className="flex-1 text-text">Presupuesto del ciclo</span>
              <Money value={next.base} hidden={hidden} className="text-text" />
            </li>
          )}
        </ul>
        {mode === 'manual' && (
          <Link to="/dinero/ingresos" className="mt-1.5 block px-1 text-xs text-text-muted underline-offset-2 hover:underline">
            Configura tus ingresos fijos para ver el monto exacto de cada cobro
          </Link>
        )}
      </section>

      <section aria-labelledby="next-out-title">
        <h2 id="next-out-title" className={SECTION_TITLE}>Ya comprometido</h2>
        {next.commitments.length === 0 ? (
          <p className="px-1 py-2 text-sm text-text-muted">Nada fijo en ese ciclo todavía.</p>
        ) : (
          <ul className="glass divide-y divide-white/5 rounded-3xl px-4">
            {next.commitments.map((item) => <CommitmentRow key={item.key} item={item} hidden={hidden} />)}
          </ul>
        )}
      </section>

      <PlanPaymentForm
        defaultDate={next.cycle.start}
        min={next.cycle.start}
        max={next.cycle.end}
        onSaved={() => onToast('Pago planeado para el próximo ciclo')}
      />
    </>
  )
}

export default function MoneyPage() {
  const ready = useStore((s) => s.ready)
  const hidden = useStore((s) => s.settings.hideAmounts)
  const money = useMoney()
  const [view, setView] = useState('current')
  const [showChart, setShowChart] = useState(false)
  const { toast, show, dismiss } = useToast()

  if (!ready) return <main className="flex-1" />
  if (money.mode === 'none') return <MoneySetup />

  return (
    <main className="flex-1 space-y-5 overflow-y-auto px-4 pb-10 pt-4">
      <header className="flex items-start justify-between px-1">
        <div>
          <h1 className="text-2xl font-semibold text-text">Dinero</h1>
          <p className="text-sm text-text-muted">{cycleTitle(view === 'next' ? money.next.cycle : money.current.cycle)}</p>
        </div>
        <div className="flex">
          {view === 'current' && (
            <button
              type="button"
              onClick={() => setShowChart((v) => !v)}
              aria-label="Ver gastos por categoría"
              aria-pressed={showChart}
              className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-white/5 ${showChart ? 'text-warning' : 'text-text-muted hover:text-text'}`}
            >
              <PieChartIcon size={22} aria-hidden="true" />
            </button>
          )}
          <PrivacyToggle />
        </div>
      </header>

      <IncomeCheck onDone={show} />

      <Segmented label="Ciclo a mostrar" options={VIEWS} value={view} onChange={setView} />

      {view === 'current' ? (
        <CurrentCycle money={money} hidden={hidden} showChart={showChart} onToast={show} />
      ) : (
        <NextCycle money={money} hidden={hidden} onToast={show} />
      )}

      <FixedLinks />
      <Toast toast={toast} onDismiss={dismiss} />
    </main>
  )
}
