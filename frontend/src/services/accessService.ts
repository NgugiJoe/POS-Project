import { retailApi } from '../api/retail.js'
import { ApiError, setExpectedEmployee } from '../api/client.js'
import { defaultSettings } from '../types/access.js'
import type { Employee, EmployeeInput, BusinessSettings } from '../types/access.js'

type State = { employee: Employee | null; settings: BusinessSettings; loading: boolean; error: string | null; busy: boolean; logoutUnconfirmed: boolean; epoch: number }
function hasUnconfirmedLogout() { try { return sessionStorage.getItem('retailshop.logout-unconfirmed') === '1' } catch { return false } }
let state: State = { employee: null, settings: defaultSettings, loading: !hasUnconfirmedLogout(), error: hasUnconfirmedLogout() ? 'Logout was not confirmed. Retry logout before using this device.' : null, busy: false, logoutUnconfirmed: hasUnconfirmedLogout(), epoch: 0 }
const listeners = new Set<() => void>()
let request = 0
let checking: number | null = null
export const getAccessSnapshot = () => state
export function subscribeToAccess(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } }
function publish(changes: Partial<State>) { state = { ...state, ...changes }; listeners.forEach(fn => fn()) }
function identity(employee: Employee | null) {
  const changed = employee?.id !== state.employee?.id || employee?.role !== state.employee?.role
  if (changed && typeof window !== 'undefined') window.dispatchEvent(new Event('retailshop:identity-change'))
  setExpectedEmployee(employee?.id ?? null, employee?.role)
  publish({ employee, ...(changed ? { epoch: state.epoch + 1, settings: defaultSettings } : {}) })
}
export async function refreshSession() {
  if (state.busy || state.logoutUnconfirmed || checking !== null) return
  const sequence = ++request
  checking = sequence
  try {
    const { data } = await retailApi.auth.me()
    if (sequence !== request) return
    if (!data.employee?.isActive) throw new ApiError('http', 'Inactive account.', 401)
    const changed = data.employee.id !== state.employee?.id || data.employee.role !== state.employee?.role
    if (changed) publish({ loading: true })
    identity(data.employee)
    const { data: settings } = await retailApi.settings.get()
    if (sequence !== request) return
    publish({ settings, loading: false, error: null })
  } catch (error) {
    if (sequence !== request) return
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      identity(null)
      publish({ loading: false, error: null })
    } else {
      publish({ loading: false, error: 'Unable to verify your session or settings. Writes are paused. Reconnect and refresh.' })
    }
  } finally { if (checking === sequence) checking = null }
}
function broadcast() { try { localStorage.setItem('retailshop.session-change', String(Date.now()) + ':' + Math.random()) } catch { /* focus checks remain active */ } }
export async function signIn(username: string, password: string) {
  if (state.busy || state.logoutUnconfirmed) throw new Error('Confirm logout before signing in again.')
  ++request; checking = null; publish({ busy: true, error: null }); identity(null)
  try {
    const { data } = await retailApi.auth.login(username, password)
    identity(data.employee)
    broadcast()
    try { const { data: settings } = await retailApi.settings.get(); publish({ settings, loading: false }) }
    catch { identity(null); publish({ error: 'Signed in, but settings could not be loaded. Retry session verification.' }) }
  } finally { publish({ busy: false, loading: false }) }
}
export async function signOut() {
  if (state.busy) return
  ++request; checking = null; publish({ busy: true, error: null })
  try { await retailApi.auth.logout(); identity(null); try { sessionStorage.removeItem('retailshop.logout-unconfirmed') } catch { /* browser storage unavailable */ } publish({ logoutUnconfirmed: false }); broadcast() }
  catch (error) { identity(null); try { sessionStorage.setItem('retailshop.logout-unconfirmed', '1') } catch { /* state remains locked until reload */ } publish({ logoutUnconfirmed: true, error: 'Logout could not be confirmed. Reconnect and verify your session before leaving this device.' }); throw error }
  finally { publish({ busy: false, loading: false }) }
}
export async function saveEmployee(input: EmployeeInput, id?: number, password = '') {
  return id === undefined ? (await retailApi.employees.create({ ...input, password })).data : (await retailApi.employees.update(id, input)).data
}
export async function toggleEmployeeStatus(employee: Employee) { return (await retailApi.employees.update(employee.id, { isActive: !employee.isActive })).data }
export async function saveBusinessSettings(input: BusinessSettings) { const { data } = await retailApi.settings.update(input); publish({ settings: data }); return data }
export function startSessionMonitoring() {
  void refreshSession()
  const check = () => { if (document.visibilityState === 'visible') void refreshSession() }
  const change = (e: StorageEvent) => { if (e.key === 'retailshop.session-change') { if (!state.busy && !state.logoutUnconfirmed) { ++request; checking = null; identity(null); publish({ loading: true }); void refreshSession() } } }
  const denied = () => { void refreshSession() }
  window.addEventListener('focus', check); document.addEventListener('visibilitychange', check); window.addEventListener('storage', change); window.addEventListener('retailshop:auth-denied', denied)
  const interval = window.setInterval(check, 30_000)
  return () => { ++request; checking = null; clearInterval(interval); window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', check); window.removeEventListener('storage', change); window.removeEventListener('retailshop:auth-denied', denied) }
}
