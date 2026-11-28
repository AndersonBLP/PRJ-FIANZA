import { platformIcon } from '../lib/platforms'

// Logo de la plataforma en un solo color (el del texto), para que la lista se vea
// tranquila y pareja. Si no hay logo, muestra las iniciales.
export default function PlatformIcon({ subscription, platform, size = 36 }) {
  const icon = platformIcon(platform ?? subscription)
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-xl bg-white/[0.07] text-text"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {icon.path ? (
        <svg viewBox="0 0 24 24" width={size * 0.5} height={size * 0.5} fill="currentColor">
          <path d={icon.path} />
        </svg>
      ) : (
        <span className="text-xs font-semibold tracking-tight">{icon.initials}</span>
      )}
    </span>
  )
}
