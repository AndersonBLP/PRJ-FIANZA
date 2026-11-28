export default function Toast({ toast, onDismiss }) {
  if (!toast) return null

  const runAction = () => {
    toast.action.onClick()
    onDismiss()
  }

  return (
    <div
      key={toast.id}
      role="status"
      aria-live="polite"
      className="animate-slide-up pointer-events-none fixed inset-x-0 bottom-28 z-50 flex justify-center px-4"
    >
      <div className="pointer-events-auto flex max-w-sm items-center gap-3 rounded-2xl border border-white/10 bg-surface px-4 py-3 text-sm shadow-xl">
        <span>{toast.message}</span>
        {toast.action && (
          <button
            type="button"
            onClick={runAction}
            className="min-h-9 rounded-lg px-2 font-semibold text-warning hover:bg-white/5"
          >
            {toast.action.label}
          </button>
        )}
      </div>
    </div>
  )
}
