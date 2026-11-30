import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export default function useAdminOperations(users, enabled) {
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!enabled) return
    let active = true
    let controller
    async function sample() {
      controller?.abort()
      const request = new AbortController()
      controller = request
      const started = performance.now()
      const timeout = setTimeout(() => request.abort(), 8000)
      try {
        const { data, error } = await supabase.rpc('studyos_admin_operations', {
          p_users: users.map(user => user.id),
        }).abortSignal(request.signal)
        if (active && controller === request) {
          setResult({ data: error ? null : data, latency: Math.round(performance.now() - started), checkedAt: new Date(), denied: error?.code === '42501' })
        }
      } catch {
        if (active && controller === request) setResult({ data: null, checkedAt: new Date() })
      } finally {
        clearTimeout(timeout)
      }
    }
    void sample()
    const timer = setInterval(sample, 15000)
    return () => { active = false; clearInterval(timer); controller?.abort() }
  }, [users, enabled])
  return enabled ? result : null
}

