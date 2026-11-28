import { useState } from 'react';
import { useStore } from '../store/useStore';
import { Calculator, Plus, HandCoins } from 'lucide-react';
import Money from '../components/Money';
import PrivacyToggle from '../components/PrivacyToggle';
import Segmented from '../components/Segmented';
import { Link } from 'react-router-dom';
import { ChevronLeft, Pencil } from 'lucide-react';
import { localDateStr } from '../lib/dates';

const KINDS = [
  { value: 'loan', label: 'Préstamo' },
  { value: 'card', label: 'Tarjeta' },
  { value: 'other', label: 'Otra' },
];
const KIND_NAME = { loan: 'Préstamo', card: 'Tarjeta', other: 'Deuda' };
const EMPTY_DEBT = { kind: 'loan', name: '', balance: '', annual_interest_rate: '', min_payment: '', due_date: '' };

// Cuotas que faltan (aproximado, sin contar intereses): 155,000 / 7,750 = 20.
const remainingInstallments = (debt) =>
  Number(debt.min_payment) > 0 ? Math.ceil(Number(debt.balance) / Number(debt.min_payment)) : null;

export default function DebtsPage() {
  const { debts, addDebt, payDebt, updateDebt } = useStore();
  const [editingId, setEditingId] = useState(null);
  const hidden = useStore((s) => s.settings.hideAmounts);
  const [showSim, setShowSim] = useState(false);
  const [showNewDebt, setShowNewDebt] = useState(false);
  const [showPayDebt, setShowPayDebt] = useState(false);
  
  const [selectedDebt, setSelectedDebt] = useState(null);
  const [extraPayment, setExtraPayment] = useState(0);

  // Estados modales
  const [newDebtData, setNewDebtData] = useState(EMPTY_DEBT);
  const [payData, setPayData] = useState({ amount: '', date: localDateStr() });

  const handleAddDebt = (e) => {
    e.preventDefault();
    if (!newDebtData.name || !newDebtData.balance) return;
    const save = (data) => (editingId ? updateDebt(editingId, data) : addDebt(data));
    save({
      kind: newDebtData.kind,
      name: newDebtData.name,
      balance: parseFloat(newDebtData.balance) || 0,
      annual_interest_rate: parseFloat(newDebtData.annual_interest_rate) || 0,
      min_payment: parseFloat(newDebtData.min_payment) || 0,
      due_date: parseInt(newDebtData.due_date) || null
    });
    closeDebtForm();
  };

  const closeDebtForm = () => {
    setShowNewDebt(false);
    setEditingId(null);
    setNewDebtData(EMPTY_DEBT);
  };

  // Abre el mismo formulario con los datos de la deuda (para ponerle día de pago, por ejemplo).
  const openEdit = (debt) => {
    setEditingId(debt.id);
    setNewDebtData({
      kind: debt.kind ?? 'other',
      name: debt.name ?? '',
      balance: String(debt.balance ?? ''),
      annual_interest_rate: debt.annual_interest_rate ? String(debt.annual_interest_rate) : '',
      min_payment: debt.min_payment ? String(debt.min_payment) : '',
      due_date: debt.due_date ? String(debt.due_date) : '',
    });
    setShowNewDebt(true);
  };

  const handlePayDebt = (e) => {
    e.preventDefault();
    if (!payData.amount || payData.amount <= 0) return;
    payDebt(selectedDebt.id, parseFloat(payData.amount), payData.date);
    setShowPayDebt(false);
    setPayData({ amount: '', date: localDateStr() });
  };

  const calculateSim = (debt, extra) => {
    const rate = debt.annual_interest_rate / 100 / 12; // Mensual
    const totalPayment = debt.min_payment + parseFloat(extra || 0);
    
    if (totalPayment <= debt.balance * rate) return { monthsDiff: '∞', saved: 0, dateOpt: 'Nunca' };
    if (rate === 0) {
      const base = debt.balance / debt.min_payment;
      const opt = debt.balance / totalPayment;
      return { monthsDiff: Math.max(0, Math.ceil(base - opt)), saved: 0 };
    }
    
    const calcMonths = (P, A, r) => {
      const val = 1 - (r * P) / A;
      if (val <= 0) return 999;
      return -Math.log(val) / Math.log(1 + r);
    };

    const monthsBase = calcMonths(debt.balance, debt.min_payment, rate);
    const monthsExtra = calcMonths(debt.balance, totalPayment, rate);
    
    const interestBase = (monthsBase * debt.min_payment) - debt.balance;
    const interestExtra = (monthsExtra * totalPayment) - debt.balance;
    
    const saved = interestBase - interestExtra;
    
    const d = new Date();
    d.setMonth(d.getMonth() + Math.ceil(monthsExtra));
    const releaseDate = d.toLocaleString('es-DO', { month: 'short', year: 'numeric' });

    return {
      monthsDiff: Math.max(0, Math.ceil(monthsBase - monthsExtra)),
      saved: Math.max(0, saved),
      releaseDate
    };
  };

  return (
    <main className="flex-1 flex flex-col p-6 pb-10 overflow-y-auto relative">
      <Link to="/dinero" className="-ml-2 mb-1 flex min-h-10 w-fit items-center gap-0.5 rounded-lg pr-2 text-sm text-text-muted hover:text-text">
        <ChevronLeft size={18} aria-hidden="true" /> Dinero
      </Link>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-semibold text-text">Deudas y préstamos</h1>
        <div className="flex items-center gap-1">
          <PrivacyToggle />
          <button 
            onClick={() => setShowNewDebt(true)}
            aria-label="Agregar deuda"
            className="flex h-11 w-11 items-center justify-center text-success hover:text-success/80 transition-colors glass rounded-full"
          >
            <Plus size={20} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {debts.map(debt => (
          <div key={debt.id} className="glass p-5 rounded-2xl border-l-4 border-l-danger hover:bg-white/5 transition-colors">
            <div 
              className="cursor-pointer"
              onClick={() => { setSelectedDebt(debt); setExtraPayment(0); setShowSim(true); }}
            >
              <div className="flex justify-between items-start mb-2">
                <div>
                  <h3 className="font-bold text-lg text-text">{debt.name}</h3>
                  <p className="text-xs text-text-muted">{KIND_NAME[debt.kind] ?? 'Deuda'}{debt.due_date ? ` · paga el día ${debt.due_date}` : ''}</p>
                </div>
                <p className="text-danger font-bold text-lg"><Money value={debt.balance} hidden={hidden} /></p>
              </div>
              <div className="flex justify-between text-sm text-text-muted mb-4">
                <span>{debt.kind === 'loan' ? 'Cuota' : 'Mínimo'}: <Money value={Number(debt.min_payment)} hidden={hidden} /></span>
                {debt.kind === 'loan' && remainingInstallments(debt) !== null
                  ? <span>≈ {remainingInstallments(debt)} cuotas restantes</span>
                  : <span>Tasa: {debt.annual_interest_rate}%</span>}
              </div>
            </div>
            
            {/* Botón Registrar Pago separado */}
            <div className="pt-3 border-t border-white/5 flex items-center justify-end gap-2">
              {!debt.due_date && (
                <span className="mr-auto text-xs text-text-muted">Sin día de pago</span>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openEdit(debt);
                }}
                aria-label={`Editar ${debt.name}`}
                className="flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm text-text-muted hover:bg-white/10 hover:text-text"
              >
                <Pencil size={15} aria-hidden="true" />
                <span>Editar</span>
              </button>
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedDebt(debt);
                  setShowPayDebt(true);
                }}
                className="flex items-center space-x-2 text-sm bg-white/10 hover:bg-white/20 text-white py-2 px-4 rounded-xl transition-colors"
              >
                <HandCoins size={16} />
                <span>Registrar Pago</span>
              </button>
            </div>
          </div>
        ))}
        {debts.length === 0 && (
          <div className="text-center p-8 glass rounded-2xl text-text-muted">
            <p>No tienes deudas registradas.</p>
            <button onClick={() => setShowNewDebt(true)} className="mt-4 px-4 py-2 bg-white/10 rounded-xl hover:bg-white/20 transition-colors text-sm">
              Agregar mi primera deuda
            </button>
          </div>
        )}
      </div>

      {/* Modal Pagar Deuda */}
      {showPayDebt && selectedDebt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-sm glass bg-surface/90 p-6 rounded-3xl border border-white/10 shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold flex items-center space-x-2">
                <HandCoins size={20} className="text-success" />
                <span>Abonar a {selectedDebt.name}</span>
              </h2>
              <button onClick={() => setShowPayDebt(false)} className="text-text-muted hover:text-white">✕</button>
            </div>
            <form onSubmit={handlePayDebt} className="space-y-4">
              <p className="text-sm text-text-muted">Balance actual: RD$ {selectedDebt.balance}</p>
              <div>
                <label className="block text-sm text-text-muted mb-1">Monto a abonar (RD$)</label>
                <input 
                  type="number" required autoFocus
                  className="w-full bg-black/30 border border-white/10 rounded-xl p-3 text-white text-lg"
                  value={payData.amount} onChange={e => setPayData({...payData, amount: e.target.value})}
                  placeholder="Ej. 1500"
                />
              </div>
              <div>
                <label className="block text-sm text-text-muted mb-1">Fecha</label>
                <input 
                  type="date" required
                  className="w-full bg-black/30 border border-white/10 rounded-xl p-3 text-white text-lg"
                  value={payData.date} onChange={e => setPayData({...payData, date: e.target.value})}
                />
              </div>
              <button type="submit" className="w-full bg-success hover:bg-success/90 text-white font-bold py-3 rounded-xl mt-4 transition-colors shadow-[0_0_15px_#10b98155]">
                Confirmar Pago
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Nueva Deuda */}
      {showNewDebt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-sm glass bg-surface/90 p-6 rounded-3xl border border-white/10 shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold">{editingId ? 'Editar' : 'Nueva deuda o préstamo'}</h2>
              <button onClick={closeDebtForm} aria-label="Cerrar" className="text-text-muted hover:text-white">✕</button>
            </div>
            <form onSubmit={handleAddDebt} className="space-y-3">
              <Segmented label="Tipo de deuda" options={KINDS} value={newDebtData.kind} onChange={(kind) => setNewDebtData({ ...newDebtData, kind })} />
              <input 
                type="text" required aria-label="Nombre" placeholder={newDebtData.kind === 'loan' ? 'Nombre (ej. Préstamo del carro)' : 'Nombre (ej. Tarjeta de crédito)'} 
                className="w-full bg-black/30 border border-white/10 rounded-xl p-3 text-white"
                value={newDebtData.name} onChange={e => setNewDebtData({...newDebtData, name: e.target.value})}
              />
              <input 
                type="number" required aria-label="Saldo pendiente" placeholder={newDebtData.kind === 'loan' ? 'Lo que falta por pagar (RD$)' : 'Balance total (RD$)'} 
                className="w-full bg-black/30 border border-white/10 rounded-xl p-3 text-white"
                value={newDebtData.balance} onChange={e => setNewDebtData({...newDebtData, balance: e.target.value})}
              />
              <div className="flex space-x-3">
                <input 
                  type="number" step="0.1" aria-label="Tasa anual" placeholder="Tasa % anual (opcional)" 
                  className="w-1/2 bg-black/30 border border-white/10 rounded-xl p-3 text-white"
                  value={newDebtData.annual_interest_rate} onChange={e => setNewDebtData({...newDebtData, annual_interest_rate: e.target.value})}
                />
                <input 
                  type="number" step="any" aria-label={newDebtData.kind === 'loan' ? 'Cuota mensual' : 'Pago mínimo'} placeholder={newDebtData.kind === 'loan' ? 'Cuota mensual' : 'Pago mínimo'} 
                  className="w-1/2 bg-black/30 border border-white/10 rounded-xl p-3 text-white"
                  value={newDebtData.min_payment} onChange={e => setNewDebtData({...newDebtData, min_payment: e.target.value})}
                />
              </div>
              <select
                aria-label="Día de pago"
                className="w-full bg-black/30 border border-white/10 rounded-xl p-3 text-white"
                value={newDebtData.due_date} onChange={e => setNewDebtData({...newDebtData, due_date: e.target.value})}
              >
                <option value="">Día de pago (para recordártelo)</option>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>Se paga el día {d}</option>)}
              </select>
              {newDebtData.kind === 'loan' && parseFloat(newDebtData.balance) > 0 && parseFloat(newDebtData.min_payment) > 0 && (
                <p className="text-sm text-text-muted">≈ {Math.ceil(parseFloat(newDebtData.balance) / parseFloat(newDebtData.min_payment))} cuotas restantes. Te recuerdo cada una y, al pagarla, baja el saldo.</p>
              )}
              <button type="submit" className="w-full bg-primary hover:bg-primary/90 text-white font-bold py-3 rounded-xl mt-4 transition-colors">
                Guardar
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Simulador */}
      {showSim && selectedDebt && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-sm glass bg-surface/90 p-6 rounded-t-3xl border border-white/10 shadow-2xl animate-slide-up">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold flex items-center space-x-2">
                <Calculator size={24} className="text-primary" />
                <span>Acelerador de Pagos</span>
              </h2>
              <button onClick={() => setShowSim(false)} className="text-text-muted hover:text-white">✕</button>
            </div>
            
            <p className="text-sm text-text-muted mb-4 border-b border-white/10 pb-3">
              ¿Qué pasaría si haces un esfuerzo extra? Descubre cómo afecta a tu deuda de {selectedDebt.name}.
            </p>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-text-muted mb-1">Tu Abono Extra (Mensual)</label>
                <div className="relative">
                  <span className="absolute left-3 top-3 text-text-muted">RD$</span>
                  <input 
                    type="number" 
                    value={extraPayment}
                    onChange={(e) => setExtraPayment(e.target.value)}
                    className="w-full bg-black/30 border border-white/10 rounded-xl p-3 pl-10 text-white text-lg focus:outline-none focus:border-primary transition-colors"
                    placeholder="Ej. 1000"
                  />
                </div>
              </div>

              {extraPayment > 0 && calculateSim(selectedDebt, extraPayment).saved > 0 && (() => {
                const sim = calculateSim(selectedDebt, extraPayment);
                return (
                  <div className="bg-gradient-to-br from-success/20 to-success/5 border border-success/30 rounded-2xl p-5 mt-4">
                    <p className="text-sm text-success mb-3 font-semibold uppercase tracking-wider">Tu Plan Acelerado</p>
                    
                    <div className="space-y-3 text-sm text-white/90">
                      <div className="flex items-start">
                        <span className="mr-2">📉</span>
                        <span>Intereses ahorrados: <strong className="text-success">RD$ {sim.saved.toLocaleString('es-DO', { maximumFractionDigits: 0 })}</strong></span>
                      </div>
                      
                      <div className="flex items-start">
                        <span className="mr-2">🗓️</span>
                        <span>Libertad financiera: <strong>{sim.releaseDate}</strong> <span className="text-success text-xs bg-success/20 px-2 py-0.5 rounded-full ml-1">{sim.monthsDiff} meses antes</span></span>
                      </div>
                      
                      <div className="pt-2">
                        <div className="flex justify-between text-xs text-text-muted mb-1">
                          <span>Mínimo vs Tu plan</span>
                          <span>🚀 Más rápido</span>
                        </div>
                        <div className="h-2 bg-black/40 rounded-full overflow-hidden flex">
                          <div className="bg-white/20 h-full w-1/3"></div>
                          <div className="bg-success h-full w-2/3 shadow-[0_0_8px_#10b981]"></div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
