import { KEYS, load, save } from '../lib/storage.js'
import { DEFAULT_SETTINGS } from '../store/useStore.js'
import { buildScenario, reminderNote } from '../lib/scenarios.js'
import { cycleFromSettings, getCycleInfo } from '../lib/budget.js'
import { liveIncomes } from '../lib/incomes.js'
import { localDateStr } from '../lib/dates.js'

// Copia de los datos reales de este navegador, guardada antes del primer escenario.
const BACKUP_KEY = 'preview_backup'

const DATA_KEYS = ['transactions', 'debts', 'subscriptions', 'notes', 'incomes', 'fixedPayments', 'saved', 'budget', 'settings']

async function readAll() {
  const entries = await Promise.all(
    DATA_KEYS.map(async (name) => [name, await load(KEYS[name], name === 'budget' ? 0 : name === 'settings' ? {} : [])]),
  )
  return Object.fromEntries(entries)
}

function hasRealData(data) {
  return data.budget > 0 || ['transactions', 'debts', 'subscriptions', 'notes', 'incomes', 'fixedPayments', 'saved'].some((key) => data[key].length > 0)
}

export async function getBackupInfo() {
  return load(BACKUP_KEY, null)
}

// Antes de reemplazar nada, guarda una sola vez lo que había (si había algo).
async function ensureBackup() {
  if (await load(BACKUP_KEY, null)) return
  const current = await readAll()
  if (hasRealData(current)) await save(BACKUP_KEY, { savedAt: new Date().toISOString(), data: current })
}

export async function applyScenario(kind) {
  await ensureBackup()
  const currentSettings = await load(KEYS.settings, {})
  const { data, settings } = buildScenario(kind, new Date())
  await Promise.all([
    save(KEYS.transactions, data.transactions),
    save(KEYS.debts, data.debts),
    save(KEYS.subscriptions, data.subscriptions),
    save(KEYS.notes, data.notes),
    save(KEYS.incomes, data.incomes),
    save(KEYS.fixedPayments, data.fixedPayments),
    save(KEYS.saved, data.saved),
    save(KEYS.budget, data.budget),
    save(KEYS.settings, { ...DEFAULT_SETTINGS, ...currentSettings, ...settings }),
  ])
}

// Quita la confirmación del último cobro del ciclo actual, para ver la tarjeta "¿Ya te llegó?".
export async function simulatePendingIncome() {
  const [incomes, transactions, settings] = await Promise.all([
    load(KEYS.incomes, []),
    load(KEYS.transactions, []),
    load(KEYS.settings, {}),
  ])
  if (liveIncomes(incomes).length === 0) throw new Error('primero carga un escenario con ingresos fijos')
  const cycle = getCycleInfo(new Date(), cycleFromSettings({ ...DEFAULT_SETTINGS, ...settings }, liveIncomes(incomes)))
  const from = localDateStr(cycle.start)
  const remaining = transactions.filter((t) => !(t.type === 'income' && t.date >= from))
  await save(KEYS.transactions, remaining)
  // Que no quede "Aún no" guardado de una prueba anterior.
  await save(KEYS.incomes, incomes.map((i) => ({ ...i, snoozed: {} })))
}

export async function addTestReminder(inSeconds) {
  const notes = await load(KEYS.notes, [])
  await save(KEYS.notes, [reminderNote(new Date(), inSeconds), ...notes])
}

export async function restoreBackup() {
  const backup = await load(BACKUP_KEY, null)
  if (!backup) return false
  await Promise.all(DATA_KEYS.map((name) => save(KEYS[name], backup.data[name])))
  await save(BACKUP_KEY, null)
  return true
}
