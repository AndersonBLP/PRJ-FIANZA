import { create } from 'zustand'
import { v4 as uuidv4 } from 'uuid'
import { KEYS, load, onExternalChange, save, withLock } from '../lib/storage.js'
import { computeBalance } from '../lib/budget.js'
import { localDateStr } from '../lib/dates.js'
import { CATEGORIES, DEFAULT_PINNED, MAX_PINNED } from '../lib/categories.js'
import { debtCategory } from '../lib/plan.js'
import { tomorrowKey } from '../lib/incomes.js'
import { SHARED_KEYS } from '../lib/cloud/meta.js'
import { stableStringify } from '../lib/cloud/syncEngine.js'

export const DEFAULT_SETTINGS = {
  hideAmounts: true, // modo calma por defecto
  reminderHour: 9, // hora habitual de los avisos que no tienen hora
  nudgeDismissed: false,
  lastBackupAt: null,
  budgetCycle: 'biweekly', // sin ingresos fijos: 'biweekly' (1 y 16) o 'monthly'
  payday: 1, // día de cobro si el ciclo manual es mensual
  pinnedCategories: DEFAULT_PINNED, // las 8 categorías fijas de Registrar
  cloudNudgeDismissed: false, // este dispositivo: ya no invitar a entrar
  pushOptIn: false, // este dispositivo: quiere avisos con la app cerrada
}

// Colecciones guardadas como listas en IndexedDB: nombre en el estado -> clave.
const LISTS = {
  transactions: KEYS.transactions,
  debts: KEYS.debts,
  subscriptions: KEYS.subscriptions,
  incomes: KEYS.incomes,
  fixedPayments: KEYS.fixedPayments,
}

let initPromise = null
const nowIso = () => new Date().toISOString()

export const useStore = create((set, get) => {
  const setList = (name, list) => {
    set(name === 'transactions' ? { transactions: list, balance: computeBalance(list) } : { [name]: list })
    return save(LISTS[name], list)
  }
  const setTransactions = (list) => setList('transactions', list)
  const updateIn = (name, id, changes) =>
    setList(name, get()[name].map((item) => (item.id === id ? { ...item, ...changes, updated_at: nowIso() } : item)))

  // Ajusta el saldo de una deuda (negativo = abono, positivo = deshacer el abono).
  const shiftDebt = (debtId, delta) => {
    const debt = get().debts.find((d) => d.id === debtId)
    if (debt) updateIn('debts', debtId, { balance: Math.max(0, Number(debt.balance) + delta) })
  }

  return {
    ready: false,
    balance: 0,
    budget: 0,
    transactions: [],
    debts: [],
    subscriptions: [],
    incomes: [],
    fixedPayments: [],
    settings: DEFAULT_SETTINGS,
    categories: CATEGORIES,

    updateSettings: (patch) => {
      // Los ajustes compartidos (ciclo, favoritas, hora de avisos) llevan su fecha de cambio
      // para que, entre dispositivos, gane el más reciente.
      const current = get().settings
      const sharedChanged = SHARED_KEYS.some((key) => key in patch && stableStringify(patch[key]) !== stableStringify(current[key]))
      const settings = { ...current, ...patch, ...(sharedChanged ? { sharedUpdatedAt: nowIso() } : {}) }
      set({ settings })
      save(KEYS.settings, settings)
    },

    toggleHideAmounts: () => get().updateSettings({ hideAmounts: !get().settings.hideAmounts }),

    // Fija o quita una favorita. Devuelve 'pinned', 'unpinned' o 'full' (ya hay 8).
    togglePinned: (categoryId) => {
      const pinned = get().settings.pinnedCategories
      if (pinned.includes(categoryId)) {
        get().updateSettings({ pinnedCategories: pinned.filter((id) => id !== categoryId) })
        return 'unpinned'
      }
      if (pinned.length >= MAX_PINNED) return 'full'
      get().updateSettings({ pinnedCategories: [...pinned, categoryId] })
      return 'pinned'
    },

    setBudget: (amount) => {
      set({ budget: amount })
      save(KEYS.budget, amount)
      get().updateSettings({ budgetUpdatedAt: nowIso() })
    },

    // Presupuesto y ajustes que llegan de la nube: se guardan con la fecha original, sin volver a subirlos.
    applyCloudMeta: (patch) => {
      const settings = { ...get().settings, ...patch.settings }
      set({ settings })
      const saves = [save(KEYS.settings, settings)]
      if (patch.budget !== undefined) {
        set({ budget: patch.budget })
        saves.push(save(KEYS.budget, patch.budget))
      }
      return Promise.all(saves)
    },

    // Cambios de una colección que llegan de la nube (otro dispositivo).
    mergeCloud: (name, upserts, removed) => {
      const byId = new Map(get()[name].map((item) => [item.id, item]))
      for (const id of removed) byId.delete(id)
      for (const item of upserts) byId.set(item.id, item)
      let list = [...byId.values()]
      if (name === 'transactions') list = list.sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? ''))
      return setList(name, list)
    },

    // ---------- Movimientos

    // extra: datos opcionales que conectan el movimiento con otra cosa
    // (income_id, fixed_id, debt_id, subscription_id, occurrence).
    addTransaction: (amount, type, categoryId, note = '', dateStr = null, extra = {}) => {
      const tx = {
        id: uuidv4(),
        amount: parseFloat(amount),
        type,
        category_id: categoryId,
        date: dateStr || localDateStr(),
        note,
        is_synced: false,
        created_at: nowIso(),
        ...extra,
      }
      setTransactions([tx, ...get().transactions])
      return tx
    },

    // Devuelve el movimiento borrado para poder deshacer. Si era un abono a una deuda,
    // el saldo de la deuda vuelve a subir.
    deleteTransaction: (id) => {
      const tx = get().transactions.find((t) => t.id === id)
      if (!tx) return null
      setTransactions(get().transactions.filter((t) => t.id !== id))
      if (tx.debt_id) shiftDebt(tx.debt_id, tx.amount)
      return tx
    },

    restoreTransaction: (tx) => {
      if (get().transactions.some((t) => t.id === tx.id)) return
      const list = [...get().transactions, tx].sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
      setTransactions(list)
      if (tx.debt_id) shiftDebt(tx.debt_id, -tx.amount)
    },

    // ---------- Deudas y préstamos

    // kind: 'loan' (préstamo con cuota), 'card' (tarjeta) u 'other'. due_date: día de pago.
    addDebt: (debt) => {
      setList('debts', [...get().debts, { kind: 'other', ...debt, id: uuidv4(), created_at: nowIso() }])
    },

    // Editar nombre, tipo, saldo, tasa, cuota o día de pago (por ejemplo, a deudas viejas sin día).
    updateDebt: (id, changes) => updateIn('debts', id, changes),

    // Abona a una deuda: baja su saldo y registra el gasto (Préstamos o Deuda).
    payDebt: (debtId, amount, date, extra = {}) => {
      const debt = get().debts.find((d) => d.id === debtId)
      if (!debt) return null
      shiftDebt(debtId, -amount)
      return get().addTransaction(amount, 'expense', debtCategory(debt), `Pago a ${debt.name}`, date, { debt_id: debtId, ...extra })
    },

    // ---------- Suscripciones (solo plataformas)

    addSubscription: (sub) => {
      setList('subscriptions', [...get().subscriptions, { ...sub, id: uuidv4(), created_at: nowIso() }])
    },
    removeSubscription: (id) => {
      const sub = get().subscriptions.find((s) => s.id === id)
      setList('subscriptions', get().subscriptions.filter((s) => s.id !== id))
      return sub
    },
    restoreSubscription: (sub) => {
      if (!get().subscriptions.some((s) => s.id === sub.id)) setList('subscriptions', [...get().subscriptions, sub])
    },

    // ---------- Pagos fijos (luz, agua, internet, casa...)

    addFixedPayment: (fixed) => {
      setList('fixedPayments', [...get().fixedPayments, { ...fixed, id: uuidv4(), created_at: nowIso() }])
    },
    removeFixedPayment: (id) => {
      const fixed = get().fixedPayments.find((f) => f.id === id)
      setList('fixedPayments', get().fixedPayments.filter((f) => f.id !== id))
      return fixed
    },
    restoreFixedPayment: (fixed) => {
      if (!get().fixedPayments.some((f) => f.id === fixed.id)) setList('fixedPayments', [...get().fixedPayments, fixed])
    },

    // ---------- Ingresos fijos

    addIncome: (income) => {
      const created = nowIso()
      setList('incomes', [...get().incomes, { overrides: {}, snoozed: {}, ...income, id: uuidv4(), created_at: created, updated_at: created, deleted_at: null }])
    },
    updateIncome: (id, changes) => updateIn('incomes', id, changes),
    removeIncome: (id) => updateIn('incomes', id, { deleted_at: nowIso() }),
    restoreIncome: (id) => updateIn('incomes', id, { deleted_at: null }),

    // Cambia el monto de un solo cobro (null = volver al monto de siempre).
    setIncomeOverride: (id, key, amount) => {
      const income = get().incomes.find((i) => i.id === id)
      if (!income) return
      const overrides = { ...(income.overrides ?? {}) }
      if (amount === null) delete overrides[key]
      else overrides[key] = amount
      updateIn('incomes', id, { overrides })
    },

    // "Sí, llegó" / "Fue otro monto": registra el ingreso con la fecha del cobro.
    confirmIncome: (incomeId, key, amount) => {
      const income = get().incomes.find((i) => i.id === incomeId)
      if (!income) return null
      return get().addTransaction(amount, 'income', income.category_id ?? '5', income.name, key, { income_id: incomeId, occurrence: key })
    },

    // "Aún no": no vuelve a preguntar hasta mañana.
    snoozeIncome: (incomeId, key) => {
      const income = get().incomes.find((i) => i.id === incomeId)
      if (income) updateIn('incomes', incomeId, { snoozed: { ...(income.snoozed ?? {}), [key]: tomorrowKey() } })
    },

    // Reemplaza los datos de dinero (lo usa la importación de copias).
    importData: (data) => {
      for (const name of Object.keys(LISTS)) setList(name, data[name] ?? [])
      set({ budget: data.budget })
      save(KEYS.budget, data.budget)
    },

    // Se puede llamar muchas veces (StrictMode, recargas en caliente): carga una sola vez.
    initStore: () => {
      initPromise ??= withLock('fianza-init', async () => {
        const [savedTxs, debts, savedSubs, incomes, fixedPayments, budget, savedSettings] = await Promise.all([
          load(KEYS.transactions, []),
          load(KEYS.debts, []),
          load(KEYS.subscriptions, []),
          load(KEYS.incomes, []),
          load(KEYS.fixedPayments, []),
          load(KEYS.budget, 0),
          load(KEYS.settings, {}),
        ])

        // Suscripciones: crea el cobro del mes una sola vez cuando llega su día.
        const today = new Date()
        const monthKey = `${today.getFullYear()}-${today.getMonth() + 1}`
        const transactions = [...savedTxs]
        let changed = false
        const subscriptions = savedSubs.map((sub) => {
          if (sub.day_of_month <= today.getDate() && sub.last_processed !== monthKey) {
            const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
            // Mismo id y mismos datos en todos los dispositivos: si el iPhone y la PC lo crean a la vez,
            // al sincronizar queda un solo cobro.
            const chargeDate = localDateStr(new Date(today.getFullYear(), today.getMonth(), Math.min(sub.day_of_month, lastDay)))
            transactions.unshift({
              id: `sub-${sub.id}-${monthKey}`,
              amount: parseFloat(sub.amount),
              type: 'expense',
              category_id: sub.category_id,
              date: chargeDate,
              note: `Suscripción: ${sub.name}`,
              subscription_id: sub.id,
              is_synced: false,
              created_at: `T12:00:00.000Z`,
            })
            changed = true
            return { ...sub, last_processed: monthKey }
          }
          return sub
        })

        // Se espera a que quede guardado antes de soltar el candado, así otra pestaña
        // que abra al mismo tiempo ya ve la suscripción procesada y no la cobra dos veces.
        if (changed) {
          await Promise.all([save(KEYS.transactions, transactions), save(KEYS.subscriptions, subscriptions)])
        }

        set({
          ready: true,
          transactions,
          balance: computeBalance(transactions),
          debts,
          subscriptions,
          incomes,
          fixedPayments,
          budget,
          settings: { ...DEFAULT_SETTINGS, ...savedSettings },
        })

        // Si otra pestaña cambia algo, se recarga ese dato aquí.
        const byKey = Object.fromEntries(Object.entries(LISTS).map(([name, key]) => [key, name]))
        onExternalChange([...Object.values(LISTS), KEYS.budget, KEYS.settings], async (key) => {
          if (key === KEYS.settings) set({ settings: { ...DEFAULT_SETTINGS, ...(await load(key, {})) } })
          else if (key === KEYS.budget) set({ budget: await load(key, 0) })
          else {
            const name = byKey[key]
            const list = await load(key, [])
            set(name === 'transactions' ? { transactions: list, balance: computeBalance(list) } : { [name]: list })
          }
        })
      })
      return initPromise
    },
  }
})
