import test from 'node:test'
import assert from 'node:assert/strict'

class Storage {
  map = new Map()
  get length() { return this.map.size }
  key(i) { return [...this.map.keys()][i] ?? null }
  getItem(k) { return this.map.get(k) ?? null }
  setItem(k, v) { this.map.set(k, String(v)) }
  removeItem(k) { this.map.delete(k) }
  clear() { this.map.clear() }
}
globalThis.sessionStorage = new Storage()
globalThis.localStorage = new Storage()
globalThis.window = new EventTarget()
const employees = { owner: { id: 1, name: 'Owner', username: 'owner', role: 'owner', isActive: true }, cashier: { id: 2, name: 'Cashier', username: 'cashier', role: 'cashier', isActive: true } }
const settings = { businessName: 'Test Shop', phone: '', address: '', receiptFooter: '' }
let loggedIn = null
let failure = null
let writes = []
let recorded = new Map()
let logoutFails = false
function json(data, status = 200) { return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } }) }
globalThis.fetch = async (url, options) => {
  const { pathname, searchParams } = new URL(url, 'http://localhost')
  const body = options.body ? JSON.parse(options.body) : null
  if (pathname === '/api/auth/csrf/') return json({ csrfToken: 'test-token' })
  if (pathname === '/api/auth/login/') { loggedIn = employees[body.username]; return json({ employee: loggedIn, csrfToken: 'test-token' }) }
  if (pathname === '/api/auth/me/') return loggedIn ? json({ employee: loggedIn }) : json({ detail: 'Authentication required' }, 401)
  if (pathname === '/api/auth/logout/') { if (logoutFails) throw new Error('disconnected'); loggedIn = null; return json({ detail: 'Signed out' }) }
  if (!loggedIn || options.headers.get('X-RetailShop-Employee') !== String(loggedIn.id) || options.headers.get('X-RetailShop-Role') !== loggedIn.role) return json({ detail: 'Employee session changed' }, 403)
  if (pathname === '/api/settings/') return json(settings)
  if (pathname === '/api/integration/recovery/') { const found = recorded.get(searchParams.get('key')); return json(found ? { found: true, id: found.id } : { found: false }) }
  if (options.method !== 'GET') {
    writes.push({ pathname, body, employeeId: loggedIn.id })
    if (failure === 'reject') { failure = null; return json({ detail: 'Rejected' }, 400) }
    if (failure === 'not-committed') { failure = null; throw new Error('network down before commit') }
    const key = body.idempotencyKey
    if (key && recorded.has(key)) return json(recorded.get(key))
    const record = { id: recorded.size + 1, ...body }
    if (key) recorded.set(key, record)
    if (failure === 'committed') { failure = null; throw new Error('response lost after commit') }
    return json(record, 201)
  }
  return json([])
}
const access = await import('../.integration-test-build/services/accessService.js')
const service = await import('../.integration-test-build/services/productService.js')
const recovery = await import('../.integration-test-build/services/writeService.js')
const { collectPages, isUncertain } = await import('../.integration-test-build/api/integration.js')
const { createApiClient, setExpectedEmployee } = await import('../.integration-test-build/api/client.js')
const checkout = { items: [{ productId: 1, quantity: 2, expectedUnitPrice: 16000 }], paymentMethod: 'cash', amountReceived: 40000, paymentReference: '' }
function page(results, count, next) { return { status: 200, data: { count, results, next, previous: null } } }

test('pagination includes all matching pages', async () => {
  const result = await collectPages(async n => n === 1 ? page([{ id: 1 }], 2, '/page2') : page([{ id: 2 }], 2, null))
  assert.deepEqual(result, [{ id: 1 }, { id: 2 }])
})
test('pagination rejects duplicated, incomplete or changing histories', async () => {
  await assert.rejects(collectPages(async n => n === 1 ? page([{ id: 1 }], 2, '/page2') : page([{ id: 1 }], 2, null)), /History changed/)
  await assert.rejects(collectPages(async () => page([{ id: 1 }], 2, null)), /Incomplete/)
  await assert.rejects(collectPages(async n => n === 1 ? page([{ id: 1 }], 2, '/page2') : page([{ id: 2 }], 3, null)), /History changed/)
})
test('API sends session identity and blocks a write if session changes during CSRF', async () => {
  setExpectedEmployee(1, 'owner')
  const client = createApiClient(async (_url, opts) => { assert.equal(opts.headers.get('X-RetailShop-Employee'), '1'); assert.equal(opts.headers.get('X-RetailShop-Role'), 'owner'); return json({ ok: true }) })
  await client.get('/api/products/')
  let calls = 0
  const changed = createApiClient(async () => { calls++; setExpectedEmployee(2, 'cashier'); return json({ csrfToken: 'abc' }) })
  await assert.rejects(changed.post('/api/sales/checkout/', {}), /session changed/)
  assert.equal(calls, 1)
  setExpectedEmployee(null)
})
test('real session state comes from Django, not legacy local storage', async () => {
  localStorage.setItem('retailshop.access.v1', '{"employees":[{"role":"owner"}]}')
  await access.refreshSession(); assert.equal(access.getAccessSnapshot().employee, null)
  await access.signIn('owner', 'example-password'); assert.equal(access.getAccessSnapshot().employee.role, 'owner')
  assert.equal(access.getAccessSnapshot().settings.businessName, 'Test Shop')
  assert.equal(localStorage.getItem('retailshop.access.v1'), '{"employees":[{"role":"owner"}]}')
})
test('successful checkout clears recovery marker and sends no client cost', async () => {
  const result = await service.completeSale(checkout)
  assert.equal(result.id, 1); assert.equal(recovery.getPending(1).length, 0)
  const sent = writes.at(-1).body
  assert.ok(sent.idempotencyKey); assert.equal('costTotal' in sent, false); assert.equal('unitCost' in sent.items[0], false)
})
test('known validation failure clears marker; uncertain failure retains only opaque metadata', async () => {
  failure = 'reject'; await assert.rejects(service.completeSale(checkout), /Rejected/); assert.equal(recovery.getPending(1).length, 0)
  failure = 'committed'; await assert.rejects(service.completeSale(checkout), /uncertain/)
  const p = recovery.getPending(1)[0]; assert.equal(p.kind, 'sale'); assert.equal(p.key, writes.at(-1).body.idempotencyKey)
  assert.equal('amountReceived' in p, false); assert.equal('items' in p, false)
  await assert.rejects(service.completeSale(checkout), /Resolve the pending/)
  await recovery.resolvePending(p, false); assert.equal(recovery.getPending(1).length, 0)
})
test('retry after lost response uses exactly the original payload and UUID', async () => {
  failure = 'committed'; await assert.rejects(service.completeSale(checkout), /uncertain/)
  const first = structuredClone(writes.at(-1).body); const p = recovery.getPending(1)[0]; const count = recorded.size
  await recovery.resolvePending(p, true); assert.deepEqual(writes.at(-1).body, first); assert.equal(recorded.size, count); assert.equal(recovery.getPending(1).length, 0)
})
test('missing committed record cannot be treated as failure; original retry is available', async () => {
  failure = 'not-committed'; await assert.rejects(service.completeSale(checkout), /uncertain/)
  const p = recovery.getPending(1)[0]
  await assert.rejects(recovery.resolvePending(p, false), /does not prove/); assert.equal(recovery.getPending(1).length, 1)
  const first = structuredClone(writes.at(-1).body)
  await recovery.resolvePending(p, true); assert.deepEqual(writes.at(-1).body, first)
})
test('purchase, supplier payment and expense use their own retry keys', async () => {
  await service.receivePurchase({supplierId: 1, invoiceReference: 'INV1', items:[{productId:1,quantity:3,unitCost:100}],amountPaid:100})
  await service.recordPurchasePayment(1, 200)
  await service.saveExpense({category:'Transport',description:'Test expense',amount:300,expenseDate:'2026-12-05'})
  const last = writes.slice(-3)
  assert.deepEqual(last.map(w=>w.pathname), ['/api/purchases/','/api/purchases/1/payments/','/api/expenses/'])
  assert.equal(new Set(last.map(w=>w.body.idempotencyKey)).size,3)
})
test('non-idempotent stock adjustment never offers automatic replay', async () => {
  failure = 'committed'; await assert.rejects(service.adjustStock({productId:1,type:'restock',quantity:1,notes:'Test'}), /uncertain/)
  const p = recovery.getPending(1)[0]; assert.equal(p.kind, 'manual'); assert.equal(recovery.canRetry(p), false)
  await assert.rejects(recovery.resolvePending(p), /manually/); recovery.clearAfterReview(p)
})
test('pending metadata is scoped to employee; logout clears original request from memory', async () => {
  failure = 'committed'; await assert.rejects(service.completeSale(checkout), /uncertain/)
  const p = recovery.getPending(1)[0]; assert.equal(recovery.canRetry(p), true)
  await access.signOut(); assert.equal(access.getAccessSnapshot().employee, null)
  await access.signIn('cashier','example-password'); assert.equal(recovery.getPending(2).length, 0); assert.equal(recovery.canRetry(p), false)
  await assert.rejects(recovery.resolvePending(p), /Session changed/)
  await access.signOut(); await access.signIn('owner','example-password'); await recovery.resolvePending(p); assert.equal(recovery.getPending(1).length, 0)
})
test('uncertain logout locks sign-in until logout succeeds', async () => {
  logoutFails = true; await assert.rejects(access.signOut()); assert.equal(access.getAccessSnapshot().logoutUnconfirmed, true); assert.equal(sessionStorage.getItem('retailshop.logout-unconfirmed'), '1')
  await assert.rejects(access.signIn('owner','example-password'), /Confirm logout/)
  logoutFails = false; await access.signOut(); assert.equal(access.getAccessSnapshot().logoutUnconfirmed, false); assert.equal(sessionStorage.getItem('retailshop.logout-unconfirmed'), null)
})
test('network, invalid responses and server errors are treated as uncertain, not definite rejection', () => {
  assert.equal(isUncertain({kind:'network',status:null}), true)
  assert.equal(isUncertain({kind:'protocol',status:200}), true)
  assert.equal(isUncertain({kind:'http',status:500}), true)
  assert.equal(isUncertain({kind:'http',status:400}), false)
})

test('session monitoring can restart before the first authentication check resolves', async () => {
  globalThis.document = new EventTarget()
  Object.defineProperty(document, 'visibilityState', { value: 'visible' })
  window.setInterval = setInterval
  window.clearInterval = clearInterval
  loggedIn = employees.owner
  const cleanupFirst = access.startSessionMonitoring()
  cleanupFirst()
  const cleanupSecond = access.startSessionMonitoring()
  for (let i = 0; i < 20 && access.getAccessSnapshot().employee?.id !== 1; i++) await new Promise(resolve => setTimeout(resolve, 5))
  assert.equal(access.getAccessSnapshot().employee?.id, 1)
  for (let i = 0; i < 20 && access.getAccessSnapshot().loading; i++) await new Promise(resolve => setTimeout(resolve, 5))
  assert.equal(access.getAccessSnapshot().loading, false)
  cleanupSecond()
})
