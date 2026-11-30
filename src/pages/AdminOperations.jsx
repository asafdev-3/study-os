import { useState } from 'react'
import { supabase } from '../lib/supabase'

export function AdminCampaigns() {
  const [draft, setDraft] = useState({ title: '', message: '' })
  const [confirmation, setConfirmation] = useState(false)
  const [requestId, setRequestId] = useState(null)
  const [state, setState] = useState(null)

  async function publish() {
    const id = requestId ?? crypto.randomUUID()
    setRequestId(id)
    setState('sending')
    try {
      const { error } = await supabase.rpc('studyos_publish_announcement', {
        p_id: id, p_title: draft.title.trim(), p_message: draft.message.trim(),
      })
      if (error) throw error
      setDraft({ title: '', message: '' })
      setRequestId(null)
      setConfirmation(false)
      setState('published')
    } catch {
      setState('failed')
    }
  }

  return <section>
    <h2>Comunicado no app</h2>
    <p>O comunicado mais recente aparece por até 14 dias para quem autorizou novidades. A lista para campanhas por e-mail fica em Engajamento.</p>
    <form className="admin-tools" onSubmit={event => { event.preventDefault(); setConfirmation(true); setState(null) }}>
      <label>Título <input required maxLength={100} disabled={confirmation} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>
      <label>Mensagem <textarea required maxLength={1000} rows={4} disabled={confirmation} value={draft.message} onChange={event => setDraft({ ...draft, message: event.target.value })} /></label>
      {!confirmation && <button disabled={!draft.title.trim() || !draft.message.trim()}>Revisar publicação</button>}
    </form>
    {confirmation && <div className="admin-actions">
      <button disabled={state === 'sending'} onClick={publish}>{state === 'sending' ? 'Publicando…' : 'Confirmar publicação'}</button>
      <button disabled={state === 'sending' || state === 'failed'} onClick={() => setConfirmation(false)}>Editar</button>
    </div>}
    {state === 'published' && <p role="status">Comunicado publicado.</p>}
    {state === 'failed' && <p role="alert">Não foi possível confirmar a publicação. Tente novamente para verificar o mesmo envio.</p>}
  </section>
}
