import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import './StudyPrivacyChoice.css'

export default function StudyPrivacyChoice({ userId }) {
  const [choice, setChoice] = useState(undefined)
  const [saving, setSaving] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let active = true
    supabase.rpc('studyos_my_consents').then(({ data }) => {
      if (active) setChoice(data ?? null)
    }).catch(() => { if (active) setChoice(null) })
    return () => { active = false }
  }, [userId])

  useEffect(() => {
    const showPreferences = () => setOpen(true)
    window.addEventListener('studyos:open-privacy', showPreferences)
    return () => window.removeEventListener('studyos:open-privacy', showPreferences)
  }, [])

  async function save(analytics, marketing) {
    setSaving(true)
    const { error } = await supabase.rpc('studyos_set_my_consents', { p_analytics: analytics, p_marketing: marketing })
    if (!error) { setChoice({ analytics_consent: analytics, marketing_consent: marketing }); setOpen(false) }
    setSaving(false)
  }

  useEffect(() => {
    if (!choice?.analytics_consent) return
    const pulse = (signal) => {
      if (document.visibilityState === 'visible') void supabase.rpc('studyos_pulse', { p_signal: signal })
    }
    const resume = () => pulse('resume')
    const error = () => pulse('error')
    let lastTick = performance.now()
    const clock = window.setInterval(() => {
      const now = performance.now()
      const delay = now - lastTick
      lastTick = now
      if (delay > 4000 && delay < 30000 && document.hasFocus()) pulse('stall')
    }, 2000)
    const beat = window.setInterval(() => pulse('presence'), 30000)
    resume()
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('error', error)
    window.addEventListener('unhandledrejection', error)
    return () => {
      window.clearInterval(clock)
      window.clearInterval(beat)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('error', error)
      window.removeEventListener('unhandledrejection', error)
    }
  }, [choice?.analytics_consent, userId])

  const [announcement, setAnnouncement] = useState(null)
  useEffect(() => {
    if (!choice?.marketing_consent) return
    let active = true
    const check = async () => {
      if (document.visibilityState !== 'visible') return
      const { data } = await supabase.rpc('studyos_latest_announcement')
      if (active && data && !localStorage.getItem('studyos:announcement:' + userId + ':' + data.id)) setAnnouncement(data)
    }
    void check()
    const timer = window.setInterval(check, 120000)
    return () => { active = false; window.clearInterval(timer) }
  }, [choice?.marketing_consent, userId])

  function dismissAnnouncement() {
    localStorage.setItem('studyos:announcement:' + userId + ':' + announcement.id, '1')
    setAnnouncement(null)
  }

  if (choice === undefined) return null
  return <>
    {choice === null && !open && (
      <button type="button" className="study-privacy-reopen" onClick={() => setOpen(true)}>Configurar privacidade</button>
    )}
    {!open && choice?.marketing_consent && announcement && <aside className="study-privacy-choice" aria-label="Comunicado do StudyOS">
      <div><strong>{announcement.title}</strong><p>{announcement.message}</p></div>
      <div className="study-privacy-actions"><button onClick={dismissAnnouncement}>Dispensar</button></div>
    </aside>}
    {open && <aside className="study-privacy-choice" aria-label="Preferências de privacidade">
    <div><strong>Privacidade e personalização</strong><p>Com métricas, registramos dias de acesso, tempo em primeiro plano e sinais técnicos de falha. Se autorizar novidades, você poderá receber comunicados no StudyOS e seu e-mail ficará disponível para campanhas.</p></div>
    <div className="study-privacy-actions"><button type="button" disabled={saving} onClick={() => setOpen(false)}>Fechar</button><button disabled={saving} onClick={() => save(false, false)}>Não permitir</button><button disabled={saving} onClick={() => save(true, false)}>Permitir métricas</button><button className="study-privacy-primary" disabled={saving} onClick={() => save(true, true)}>Métricas e novidades</button></div>
  </aside>}
  </>
}
