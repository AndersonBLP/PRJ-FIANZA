import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import PreviewApp from './PreviewApp.jsx'

createRoot(document.getElementById('preview-root')).render(
  <StrictMode>
    <PreviewApp />
  </StrictMode>,
)
