import { useEffect, useRef } from 'react'
import { Share, X } from 'lucide-react'
import { useMediaUrl } from '../hooks/useMediaUrl'
import { loadMedia } from '../lib/media'

// Foto a pantalla completa, con opción de compartirla o descargarla.
export default function ImageViewer({ mediaId, onClose }) {
  const dialogRef = useRef(null)
  const { url } = useMediaUrl(mediaId)

  useEffect(() => {
    const dialog = dialogRef.current
    if (mediaId && dialog && !dialog.open) dialog.showModal()
    if (!mediaId && dialog?.open) dialog.close()
  }, [mediaId])

  const share = async () => {
    const blob = await loadMedia(mediaId)
    if (!blob) return
    const file = new File([blob], 'fianza-foto.jpg', { type: blob.type })
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] })
        return
      } catch (error) {
        if (error?.name === 'AbortError') return
      }
    }
    const link = document.createElement('a')
    link.href = url
    link.download = 'fianza-foto.jpg'
    link.click()
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && onClose()}
      aria-label="Foto"
      className="m-0 h-full max-h-none w-full max-w-none bg-black/95 p-0 text-text backdrop:bg-black/80"
    >
      {mediaId && (
        <div className="flex h-full flex-col" onClick={(e) => e.target === e.currentTarget && onClose()}>
          <div className="flex justify-end gap-1 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <button type="button" onClick={share} aria-label="Compartir o guardar la foto" className="flex h-11 w-11 items-center justify-center rounded-full text-text hover:bg-white/10">
              <Share size={20} aria-hidden="true" />
            </button>
            <button type="button" onClick={onClose} aria-label="Cerrar" className="flex h-11 w-11 items-center justify-center rounded-full text-text hover:bg-white/10">
              <X size={22} aria-hidden="true" />
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-3" onClick={(e) => e.target === e.currentTarget && onClose()}>
            {url && <img src={url} alt="Foto guardada" className="max-h-full max-w-full rounded-lg object-contain" />}
          </div>
        </div>
      )}
    </dialog>
  )
}
