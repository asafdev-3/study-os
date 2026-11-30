import { createRoot } from 'react-dom/client'
import AdminEntry from './pages/AdminEntry'

document.body.classList.add('admin-document')
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker.register('/sw.js').catch(() => {})
}
createRoot(document.getElementById('root')).render(<AdminEntry />)
