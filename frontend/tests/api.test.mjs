import test from 'node:test'
import assert from 'node:assert/strict'
import { ApiError, apiPath, createApiClient, newRequestKey } from '../.api-test-build/client.js'
import { createRetailApi } from '../.api-test-build/retail.js'

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
function mockFetch(...responses) {
  const calls = []
  const fetcher = async (path, options) => {
    calls.push({ path, options })
    const response = responses.shift()
    if (response instanceof Error) throw response
    assert.ok(response, 'Unexpected network request')
    return response
  }
  return { calls, client: createApiClient(fetcher) }
}

test('GET uses same-origin credentials, JSON and no caching', async () => {
  const { calls, client } = mockFetch(json({ status: 'ok' }))
  const result = await client.get('/api/health/')
  assert.deepEqual(result, { status: 200, data: { status: 'ok' } })
  const { path, options } = calls[0]
  assert.equal(path, '/api/health/')
  assert.equal(options.method, 'GET')
  assert.equal(options.credentials, 'same-origin')
  assert.equal(options.mode, 'same-origin')
  assert.equal(options.cache, 'no-store')
  assert.equal(options.redirect, 'error')
  assert.equal(options.headers.get('Accept'), 'application/json')
  assert.equal(options.headers.get('X-CSRFToken'), null)
  assert.equal(options.body, undefined)
})

test('query parameters preserve zero and encode special characters', () => {
  const path = apiPath('/api/products/', { search: 'milk & bread', page: 0, missing: undefined, blank: '' })
  const url = new URL(path, 'https://example.test')
  assert.equal(url.searchParams.get('search'), 'milk & bread')
  assert.equal(url.searchParams.get('page'), '0')
  assert.equal(url.searchParams.has('missing'), false)
  assert.equal(url.searchParams.has('blank'), false)
})

test('external URLs, traversal and missing trailing slash are rejected', () => {
  for (const path of ['https://example.test/api/x/', '//example.test/api/x/', '/api/../admin/', '/api/products', '/api/x/#foo']) {
    assert.throws(() => apiPath(path), ApiError)
  }
})

test('login fetches token before sending credentials and next write uses fresh token', async () => {
  const { calls, client } = mockFetch(json({ csrfToken: 'before-login' }), json({ employee: { id: 1 }, csrfToken: 'rotated' }), json({ csrfToken: 'fresh' }), json({ detail: 'Signed out' }))
  const api = createRetailApi(client)
  await api.auth.login('owner', 'test-password-not-real')
  await api.auth.logout()
  assert.deepEqual(calls.map(call => call.path), ['/api/auth/csrf/', '/api/auth/login/', '/api/auth/csrf/', '/api/auth/logout/'])
  assert.equal(calls[1].options.headers.get('X-CSRFToken'), 'before-login')
  assert.deepEqual(JSON.parse(calls[1].options.body), { username: 'owner', password: 'test-password-not-real' })
  assert.equal(calls[3].options.headers.get('X-CSRFToken'), 'fresh')
})

test('PATCH includes CSRF and exact JSON body', async () => {
  const { calls, client } = mockFetch(json({ csrfToken: 'token' }), json({ id: 3 }))
  await createRetailApi(client).products.update(3, { sellingPrice: 16000 })
  assert.equal(calls[1].path, '/api/products/3/')
  assert.equal(calls[1].options.method, 'PATCH')
  assert.equal(calls[1].options.headers.get('Content-Type'), 'application/json')
  assert.equal(calls[1].options.headers.get('X-CSRFToken'), 'token')
  assert.deepEqual(JSON.parse(calls[1].options.body), { sellingPrice: 16000 })
})

test('missing token stops write', async () => {
  const { calls, client } = mockFetch(json({}))
  await assert.rejects(client.post('/api/expenses/', {}), error => error instanceof ApiError && error.kind === 'protocol')
  assert.equal(calls.length, 1)
})

test('HTTP 401 remains distinguishable from HTTP 403', async () => {
  const { client } = mockFetch(json({ detail: 'Authentication required.' }, 401), json({ detail: 'Owner access is required.' }, 403))
  await assert.rejects(client.get('/api/auth/me/'), error => error.status === 401 && error.kind === 'http')
  await assert.rejects(client.get('/api/reports/financial/'), error => error.status === 403 && error.kind === 'http')
})

test('validation errors preserve field details', async () => {
  const errorBody = { amount: ['Enter a positive amount.'] }
  const { client } = mockFetch(json({ csrfToken: 'token' }), json(errorBody, 400))
  await assert.rejects(client.post('/api/expenses/', {}), error => error.status === 400 && error.message.includes('amount:') && error.data.amount[0] === errorBody.amount[0])
})

test('409 conflict is not retried', async () => {
  const { calls, client } = mockFetch(json({ csrfToken: 'token' }), json({ detail: 'Price changed.' }, 409))
  await assert.rejects(client.post('/api/sales/checkout/', {}), error => error.status === 409)
  assert.equal(calls.length, 2)
})

test('403 HTML response is safe to display and is not retried', async () => {
  const { calls, client } = mockFetch(json({ csrfToken: 'token' }), new Response('<html>Internal diagnostic content</html>', { status: 403, headers: { 'Content-Type': 'text/html' } }))
  await assert.rejects(client.post('/api/sales/checkout/', {}), error => error.status === 403 && !error.message.includes('Internal diagnostic'))
  assert.equal(calls.length, 2)
})

test('HTML or malformed success response is rejected instead of treated as data', async () => {
  const { client } = mockFetch(new Response('<html>Vite index page</html>', { headers: { 'Content-Type': 'text/html' } }), new Response('{invalid', { headers: { 'Content-Type': 'application/json' } }))
  for (let i = 0; i < 2; i++) await assert.rejects(client.get('/api/health/'), error => error.kind === 'protocol')
})

test('network failure after write is not automatically retried', async () => {
  const { calls, client } = mockFetch(json({ csrfToken: 'token' }), new TypeError('network failure'))
  await assert.rejects(client.post('/api/sales/checkout/', { idempotencyKey: 'original' }), error => error.kind === 'network')
  assert.equal(calls.length, 2)
})

test('checkout retry preserves user-supplied key and reports original versus replay status', async () => {
  const { calls, client } = mockFetch(json({ csrfToken: 'one' }), json({ id: 5 }, 201), json({ csrfToken: 'two' }), json({ id: 5 }, 200))
  const api = createRetailApi(client)
  const input = { idempotencyKey: newRequestKey(), items: [{ productId: 1, quantity: 2, expectedUnitPrice: 16000 }], paymentMethod: 'cash', amountReceived: 32000 }
  assert.equal((await api.sales.checkout(input)).status, 201)
  assert.equal((await api.sales.checkout(input)).status, 200)
  assert.deepEqual(JSON.parse(calls[1].options.body), JSON.parse(calls[3].options.body))
})

test('request keys are random UUID v4 strings', () => {
  const keys = Array.from({ length: 100 }, newRequestKey)
  assert.equal(new Set(keys).size, keys.length)
  for (const key of keys) assert.match(key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})

test('all API adapters map to the expected backend methods and URLs', async () => {
  const calls = []
  const client = {
    get: async (path, query) => { calls.push(['GET', apiPath(path, query)]); return { status: 200, data: {} } },
    post: async (path, body) => { calls.push(['POST', path, body]); return { status: 201, data: {} } },
    patch: async (path, body) => { calls.push(['PATCH', path, body]); return { status: 200, data: {} } },
  }
  const api = createRetailApi(client)
  const key = newRequestKey()
  const product = { name: 'Milk', sku: 'M1', barcode: '', category: 'Dairy', unit: 'Packet', buyingPrice: 5000, sellingPrice: 6500, reorderLevel: 5, openingStock: 2 }
  const cases = [
    [() => api.health(), 'GET', '/api/health/'],
    [() => api.auth.csrf(), 'GET', '/api/auth/csrf/'],
    [() => api.auth.login('owner', 'test-only'), 'POST', '/api/auth/login/'],
    [() => api.auth.me(), 'GET', '/api/auth/me/'],
    [() => api.auth.logout(), 'POST', '/api/auth/logout/'],
    [() => api.auth.changePassword('old-test', 'new-test'), 'POST', '/api/auth/change-password/'],
    [() => api.employees.list(), 'GET', '/api/employees/'],
    [() => api.employees.get(2), 'GET', '/api/employees/2/'],
    [() => api.employees.create({ name: 'Cashier', username: 'cashier', role: 'cashier', password: 'test-only' }), 'POST', '/api/employees/'],
    [() => api.employees.update(2, { isActive: false }), 'PATCH', '/api/employees/2/'],
    [() => api.employees.resetPassword(2, 'test-only'), 'POST', '/api/employees/2/reset-password/'],
    [() => api.settings.get(), 'GET', '/api/settings/'],
    [() => api.settings.update({ businessName: 'Shop' }), 'PATCH', '/api/settings/'],
    [() => api.categories.list(), 'GET', '/api/categories/'],
    [() => api.categories.create('Dairy'), 'POST', '/api/categories/'],
    [() => api.categories.rename(1, 'Food'), 'PATCH', '/api/categories/1/'],
    [() => api.products.list({ search: 'milk' }), 'GET', '/api/products/?search=milk'],
    [() => api.products.get(1), 'GET', '/api/products/1/'],
    [() => api.products.create(product), 'POST', '/api/products/'],
    [() => api.products.update(1, { sellingPrice: 7000 }), 'PATCH', '/api/products/1/'],
    [() => api.inventory.summary(), 'GET', '/api/inventory/summary/'],
    [() => api.inventory.movements({ type: 'sale', page: 2 }), 'GET', '/api/inventory/movements/?type=sale&page=2'],
    [() => api.inventory.adjust({ productId: 1, type: 'damage', quantity: 1, notes: 'test' }), 'POST', '/api/inventory/adjustments/'],
    [() => api.sales.checkout({ idempotencyKey: key, items: [{ productId: 1, quantity: 1, expectedUnitPrice: 6500 }], paymentMethod: 'cash', amountReceived: 6500 }), 'POST', '/api/sales/checkout/'],
    [() => api.sales.list({ paymentMethod: 'cash' }), 'GET', '/api/sales/?paymentMethod=cash'],
    [() => api.sales.get(1), 'GET', '/api/sales/1/'],
    [() => api.sales.receipt(1), 'GET', '/api/sales/1/receipt/'],
    [() => api.suppliers.list('Dairy'), 'GET', '/api/suppliers/?search=Dairy'],
    [() => api.suppliers.get(1), 'GET', '/api/suppliers/1/'],
    [() => api.suppliers.create({ name: 'Dairy' }), 'POST', '/api/suppliers/'],
    [() => api.suppliers.update(1, { phone: '' }), 'PATCH', '/api/suppliers/1/'],
    [() => api.purchases.list({ paymentStatus: 'outstanding' }), 'GET', '/api/purchases/?paymentStatus=outstanding'],
    [() => api.purchases.get(1), 'GET', '/api/purchases/1/'],
    [() => api.purchases.receive({ idempotencyKey: key, supplierId: 1, items: [{ productId: 1, quantity: 2, unitCost: 5000 }] }), 'POST', '/api/purchases/'],
    [() => api.purchases.pay(1, { idempotencyKey: key, amount: 100 }), 'POST', '/api/purchases/1/payments/'],
    [() => api.purchases.summary(1), 'GET', '/api/purchases/summary/?supplierId=1'],
    [() => api.expenses.list({ category: 'Rent', page: 1 }), 'GET', '/api/expenses/?category=Rent&page=1'],
    [() => api.expenses.get(1), 'GET', '/api/expenses/1/'],
    [() => api.expenses.create({ idempotencyKey: key, category: 'Rent', description: 'test', amount: 100, expenseDate: '2026-12-05' }), 'POST', '/api/expenses/'],
    [() => api.expenses.update(1, { amount: 200 }), 'PATCH', '/api/expenses/1/'],
    [() => api.reports.financial({ period: 'custom', startDate: '2026-12-01', endDate: '2026-12-05' }), 'GET', '/api/reports/financial/?period=custom&startDate=2026-12-01&endDate=2026-12-05'],
    [() => api.reports.dashboard(), 'GET', '/api/reports/dashboard/'],
  ]
  for (const [invoke, method, path] of cases) {
    await invoke()
    assert.deepEqual(calls.at(-1).slice(0, 2), [method, path])
  }
  assert.equal(calls.length, 42)
  assert.throws(() => api.products.get(-1), ApiError)
})
