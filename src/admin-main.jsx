import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import Admin from './pages/Admin'
import { supabase } from './lib/supabase'

function AdminEntry() {
  const [session, setSession] = useState(undefined)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(() => {
    const failed = [window.location.search, window.location.hash.slice(1)]
      .some(value => new URLSearchParams(value).has('error'))
    return failed ? 'A entrada com Google não foi concluída.' : ''
  })

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, current) => setSession(current))
    return () => subscription.unsubscribe()
  }, [])

  async function signIn(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { error: failure } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (failure) setError('Não foi possível entrar. Confira o e-mail e a senha.')
      else setPassword('')
    } catch {
      setError('Falha de conexão. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  async function signInWithGoogle() {
    setBusy(true)
    setError('')
    try {
      sessionStorage.setItem('studyos.admin.oauth', String(Date.now()))
      const { error: failure } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: new URL('/dashboard', window.location.origin).href, queryParams: { prompt: 'select_account' } },
      })
      if (!failure) return
      setError('Não foi possível iniciar a entrada com Google.')
    } catch {
      setError('Falha de conexão. Tente novamente.')
    }
    try { sessionStorage.removeItem('studyos.admin.oauth') } catch { /* Storage can be restricted. */ }
    setBusy(false)
  }

  async function signOut() {
    setError('')
    setBusy(false)
    const { error: failure } = await supabase.auth.signOut({ scope: 'local' })
    if (failure) setError('Não foi possível sair da conta. Tente novamente.')
  }

  if (session) return <Admin key={session.user.id} onSignOut={signOut} authError={error} />

  return <main className="admin-shell admin-center admin-login">
    <section>
      <div className="admin-brand">StudyOS <span>ADMIN</span></div>
      <h1>{session === undefined ? 'Verificando sessão…' : 'Entrar no painel'}</h1>
      {session === null && <>
        <p>Use a conta proprietária do StudyOS.</p>
        <form onSubmit={signIn}>
          <label>E-mail<input type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} /></label>
          <label>Senha<input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></label>
          <button className="admin-primary" disabled={busy}>{busy ? 'Aguarde…' : 'Entrar'}</button>
          <button type="button" disabled={busy} onClick={signInWithGoogle}>Entrar com Google</button>
        </form>
        {error && <p role="alert">{error}</p>}
        <a href="/">Voltar ao StudyOS</a>
      </>}
    </section>
  </main>
}

document.body.classList.add('admin-document')
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker.register('/sw.js').catch(() => {})
}
createRoot(document.getElementById('root')).render(<AdminEntry />)
