import { Eye, EyeOff } from 'lucide-react'
import { useStore } from '../store/useStore'

export default function PrivacyToggle() {
  const hidden = useStore((s) => s.settings.hideAmounts)
  const toggle = useStore((s) => s.toggleHideAmounts)
  const label = hidden ? 'Mostrar montos' : 'Ocultar montos'

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      aria-pressed={!hidden}
      title={label}
      className="flex h-11 w-11 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-white/5 hover:text-text"
    >
      {hidden ? <EyeOff size={22} aria-hidden="true" /> : <Eye size={22} aria-hidden="true" />}
    </button>
  )
}
