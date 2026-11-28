import { FoldableTransition } from './components/FoldableTransition'
import { createBrowserRouter, RouterProvider, Routes, Route, useLocation, useNavigate, Navigate } from 'react-router-dom'
import { lazy, Suspense, useState, useEffect, useCallback } from 'react'
import { supabase } from './lib/supabase'
import { readPreferences } from './lib/preferences'
import { StudyMotion, PageMotion } from './components/StudyMotion'
import { loadStudyRoute, warmStudyRoutes } from './lib/studyRoutes'

import { pendingDestination, clearDestination } from './lib/nfc'
import Splash from './pages/Splash'
import Login from './pages/Login'
import NativeSession from './pages/NativeSession'
import TopBar from './components/TopBar'
import Navbar from './components/Navbar'
import PaywallModal from './components/PaywallModal'
import './components/glass.css'
import './styles/ios27.css'
import './styles/ios27-transitions.css'
import './styles/apple-polish.css'
import './styles/study-surfaces.css'
import SceneBackdrop from './components/SceneBackdrop'
import InstallPwaModal from './components/InstallPwaModal'
import DemoSession from './components/DemoSession'
import GrowthMetrics from './components/GrowthMetrics'
import StudyPrivacyChoice from './components/StudyPrivacyChoice'
import { isDemo, demoExpiry, endDemo } from './lib/demo'

const Lock = lazy(() => import('./pages/Lock'))
const Dashboard = lazy(loadStudyRoute['/dashboard'])
const Anotacoes = lazy(loadStudyRoute['/anotacoes'])
const Chat = lazy(loadStudyRoute['/chat'])
const Lembretes = lazy(loadStudyRoute['/lembretes'])
const Perfil = lazy(loadStudyRoute['/perfil'])
const Configuracoes = lazy(loadStudyRoute['/configuracoes'])
const Upgrade = lazy(() => import('./pages/Upgrade'))
const Sucesso = lazy(() => import('./pages/Sucesso'))
const EsqueciSenha = lazy(() => import('./pages/EsqueciSenha'))
const NFC = lazy(loadStudyRoute['/nfc'])
const NovaAnotacao = lazy(() => import('./pages/NovaAnotacao'))
const EnemScreen = lazy(loadStudyRoute['/enem'])
const Onboarding = lazy(() => import('./pages/Onboarding'))
const Caverna = lazy(() => import('./pages/Caverna'))

const oauthReturn = new URLSearchParams(window.location.search).has('code')
  || new URLSearchParams(window.location.hash.slice(1)).has('access_token')

function TelaCarregando() {
  return <div className="study-loading" role="status">Carregando StudyOS…</div>
}

const ROTAS_PUBLICAS = ['/', '/login', '/upgrade', '/esqueci-senha', '/native-session']

// Rotas sem sidebar desktop (públicas + onboarding + foco fullscreen)
const SEM_SIDEBAR = ['/', '/login', '/upgrade', '/sucesso', '/esqueci-senha', '/onboarding', '/lock', '/native-session', '/caverna']

function PageWrapper({ children }) {
  return <PageMotion>{children}</PageMotion>
}

function DashboardEntry() {
  const [destination] = useState(pendingDestination)
  useEffect(() => { clearDestination() }, [])
  return destination ? <Navigate to={destination} replace /> : <Dashboard />
}

function AppRoutes({ sessao, bloqueado, desbloquear }) {
  const location = useLocation()
  const publica = ROTAS_PUBLICAS.includes(location.pathname)

  if (isDemo(sessao) && ['/upgrade','/sucesso','/lock','/native-session','/esqueci-senha','/configuracoes/assinatura'].includes(location.pathname)) return <Navigate to="/dashboard" replace />

  if (sessao && bloqueado && location.pathname !== '/lock') {
    return <Navigate to="/lock" replace state={{ destino: publica ? '/dashboard' : location.pathname + location.search }} />
  }

  if (sessao && ['/', '/login'].includes(location.pathname)) {
    return <Navigate to="/dashboard" replace />
  }

  if (!sessao && !publica) {
    return <Navigate to="/login" replace state={{ destino: location.pathname + location.search }} />
  }

  return (
    <Routes location={location}>
      <Route path="/" element={<PageWrapper><Splash /></PageWrapper>} />
      <Route path="/login" element={<Login />} />
      <Route path="/native-session" element={<NativeSession />} />
      <Route path="/lock" element={<Lock onUnlock={desbloquear} />} />
      <Route path="/dashboard" element={<PageWrapper><DashboardEntry /></PageWrapper>} />
      <Route path="/anotacoes" element={<PageWrapper><Anotacoes /></PageWrapper>} />
      <Route path="/chat" element={<Chat key={sessao?.user.id} userId={sessao?.user.id} />} />
      <Route path="/lembretes" element={<PageWrapper><Lembretes key={sessao?.user.id} userId={sessao?.user.id} /></PageWrapper>} />
      <Route path="/perfil" element={<PageWrapper><Perfil canManagePrivacy={Boolean(sessao) && !bloqueado && !isDemo(sessao)} /></PageWrapper>} />
      <Route path="/configuracoes/:secao?" element={<PageWrapper><Configuracoes /></PageWrapper>} />
      <Route path="/upgrade" element={<PageWrapper><Upgrade /></PageWrapper>} />
      <Route path="/sucesso" element={<PageWrapper><Sucesso /></PageWrapper>} />
      <Route path="/esqueci-senha" element={<PageWrapper><EsqueciSenha /></PageWrapper>} />
      <Route path="/nfc" element={<PageWrapper><NFC /></PageWrapper>} />
      <Route path="/nova-anotacao" element={<NovaAnotacao />} />
      <Route path="/enem" element={<PageWrapper><EnemScreen key={location.search} userId={sessao?.user.id} /></PageWrapper>} />
      <Route path="/onboarding" element={<Onboarding />} />
      <Route path="/caverna" element={<Caverna />} />
    </Routes>
  )
}

function AppContent({ sessao, bloqueado, desbloquear, onDemoEnd }) {
  const userId = sessao?.user.id
  useEffect(() => {
    if (!userId || bloqueado) return
    if (document.documentElement.classList.contains('is-android')) return
    return warmStudyRoutes()
  }, [userId, bloqueado])
  const location = useLocation()
  const adminRoute = location.pathname === '/admin'
  useEffect(() => {
    if (adminRoute) window.location.replace('/admin.html' + window.location.search + window.location.hash)
  }, [adminRoute])
  if (adminRoute) return <TelaCarregando />
  const comSidebar = !!sessao && !bloqueado && !SEM_SIDEBAR.includes(location.pathname)

  const scene = location.pathname.split('/')[1] || 'splash'
  const scenic = !['login', 'native-session'].includes(scene)
  return (
    <>
      {scenic && scene !== 'splash' && <SceneBackdrop scene={scene} />}
      {!adminRoute && <GrowthMetrics path={location.pathname} mode={isDemo(sessao) ? 'demo' : sessao ? 'account' : 'visitor'} />}
      {!!userId && !bloqueado && !isDemo(sessao) && !adminRoute && <StudyPrivacyChoice userId={userId} /> }
      {comSidebar && <InstallPwaModal auto={!isDemo(sessao) && location.pathname === '/dashboard'} />}
      {isDemo(sessao) && <DemoSession session={sessao} onEnd={onDemoEnd} />}
      {comSidebar && <TopBar />}
      {comSidebar && <Navbar />}
      {comSidebar && <FoldableTransition />}
      {comSidebar && !isDemo(sessao) && <PaywallModal />}
      <div style={{ paddingLeft: comSidebar ? undefined : 0 }} data-scene={scene} data-scenic={scenic || undefined} className={'study-route-stage' + (comSidebar && location.pathname !== '/dashboard' ? ' md:pl-[88px]' : '')}>
        <Suspense fallback={<TelaCarregando />}>
          <AppRoutes sessao={sessao} bloqueado={bloqueado} desbloquear={desbloquear} />
        </Suspense>
      </div>
    </>
  )
}

function StudySession() {
  const [auth, setAuth] = useState({ session: undefined, locked: false })
  const navigate = useNavigate()
  const onDemoEnd = useCallback(() => {
    setAuth({session:null, locked:false})
    navigate('/login', {replace:true, state:{demoEnded:true}})
  }, [navigate])

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setAuth((previous) => {
        if (event === 'INITIAL_SESSION') return { session, locked: Boolean(session) && !isDemo(session) && !oauthReturn && readPreferences().lock }
        if (previous.session === undefined) return previous
        return { session, locked: Boolean(session) && !isDemo(session) && previous.locked }
      })
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!auth.session?.user.id || isDemo(auth.session)) return
    let hiddenAt = null
    function onVisibility() {
      if (document.hidden) {
        hiddenAt = Date.now()
      } else {
        if (hiddenAt !== null && Date.now() - hiddenAt >= 60_000 && readPreferences().lock) {
          setAuth((previous) => previous.session ? { ...previous, locked: true } : previous)
        }
        hiddenAt = null
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [auth.session?.user.id])

  function desbloquear() {
    setAuth((previous) => ({ ...previous, locked: false }))
  }

  useEffect(() => {
    if (!isDemo(auth.session)) return
    const timeout = window.setTimeout(() => { onDemoEnd(); void endDemo() }, Math.max(0, demoExpiry(auth.session) - Date.now()))
    return () => window.clearTimeout(timeout)
  }, [auth.session, onDemoEnd])
  if (auth.session === undefined) return <TelaCarregando />

  return <AppContent key={auth.session?.user.id ?? 'visitante'} sessao={auth.session}
    bloqueado={auth.locked} desbloquear={desbloquear} onDemoEnd={onDemoEnd} />
}

const router = createBrowserRouter([{ path: '*', element: <StudySession /> }])

export default function App() {
  return <StudyMotion><RouterProvider router={router} /></StudyMotion>
}