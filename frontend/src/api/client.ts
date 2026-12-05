export type ApiMethod = 'GET' | 'POST' | 'PATCH'
export type ApiErrorKind = 'network' | 'http' | 'protocol'
export type QueryValue = string | number | boolean | undefined
export type Query = Record<string, QueryValue>

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number | null
  readonly data: unknown

  constructor(kind: ApiErrorKind, message: string, status: number | null = null, data: unknown = null) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
    this.data = data
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function errorMessage(data: unknown, status: number): string {
  if (isRecord(data)) {
    if (typeof data.detail === 'string') return data.detail
    const messages: string[] = []
    for (const [field, value] of Object.entries(data)) {
      if (typeof value === 'string') messages.push(`${field}: ${value}`)
      else if (Array.isArray(value) && value.every(item => typeof item === 'string')) {
        messages.push(`${field}: ${value.join(' ')}`)
      }
    }
    if (messages.length) return messages.join(' · ')
  }
  if (status === 401) return 'Authentication required. Sign in again.'
  if (status === 403) return 'Access denied or security token rejected. Check your session.'
  if (status === 409) return 'The request conflicts with an existing record. Review before retrying.'
  if (status >= 500) return 'The server could not complete the request. Check its status before retrying.'
  return `Request failed (HTTP ${status}).`
}

export function apiPath(path: string, query?: Query): string {
  const base = 'https://retailshop.invalid'
  const url = new URL(path, base)
  if (!path.startsWith('/api/') || url.origin !== base || !url.pathname.startsWith('/api/') || url.hash || !url.pathname.endsWith('/')) {
    throw new ApiError('protocol', 'Invalid API path. Use a relative /api/ URL with a trailing slash.')
  }
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
    }
  }
  return `${url.pathname}${url.search}`
}

export interface ApiResult<T> {
  status: number
  data: T
}

export interface ApiClient {
  get<T>(path: string, query?: Query): Promise<ApiResult<T>>
  post<T>(path: string, body: unknown): Promise<ApiResult<T>>
  patch<T>(path: string, body: unknown): Promise<ApiResult<T>>
}

let expectedEmployee: number | null = null
let expectedRole: string | undefined
export function setExpectedEmployee(id: number | null, role?: string) { expectedEmployee = id; expectedRole = role }

export function createApiClient(fetcher: typeof fetch = globalThis.fetch.bind(globalThis)): ApiClient {
  async function send<T>(path: string, method: ApiMethod, body?: unknown, csrfToken?: string): Promise<ApiResult<T>> {
    const headers = new Headers({ Accept: 'application/json' })
    if (expectedEmployee !== null && !['/api/auth/me/', '/api/auth/login/', '/api/auth/csrf/', '/api/health/'].includes(path)) {
      headers.set('X-RetailShop-Employee', String(expectedEmployee))
      if (expectedRole) headers.set('X-RetailShop-Role', expectedRole)
    }
    if (method !== 'GET') {
      headers.set('Content-Type', 'application/json')
      if (csrfToken) headers.set('X-CSRFToken', csrfToken)
    }
    const url = apiPath(path)
    const encoded = method === 'GET' ? undefined : JSON.stringify(body)
    let response: Response
    try {
      response = await fetcher(url, {
        method,
        headers,
        credentials: 'same-origin',
        mode: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(20_000),
        ...(encoded === undefined ? {} : { body: encoded }),
      })
    } catch {
      throw new ApiError('network', 'Cannot reach the server or the request timed out. A submitted write may already have completed.')
    }

    let data: unknown = null
    const contentType = response.headers.get('content-type') ?? ''
    const json = contentType.toLowerCase().includes('application/json') || contentType.toLowerCase().includes('+json')
    if (json) {
      try {
        data = await response.json()
      } catch {
        if (response.ok) throw new ApiError('protocol', 'The server returned invalid JSON. A submitted write may already have completed.', response.status)
      }
    }
    if (!response.ok) {
      if ((response.status === 401 || response.status === 403) && expectedEmployee !== null && typeof window !== 'undefined' && !path.startsWith('/api/auth/me/')) window.dispatchEvent(new Event('retailshop:auth-denied'))
      throw new ApiError('http', errorMessage(data, response.status), response.status, data)
    }
    if (!json || data === null) throw new ApiError('protocol', 'Expected a JSON API response. Check the API proxy before retrying.', response.status)
    // T describes the expected API contract; it is not runtime schema validation.
    return { status: response.status, data: data as T }
  }

  async function write<T>(path: string, method: 'POST' | 'PATCH', body: unknown): Promise<ApiResult<T>> {
    // Validate the destination before making any request.
    const url = apiPath(path)
    const employeeAtStart = expectedEmployee
    const roleAtStart = expectedRole
    // Fetch a fresh masked token for every write: login can rotate the cookie,
    // and another tab may have changed the session since the previous request.
    const { data } = await send<unknown>('/api/auth/csrf/', 'GET')
    if (!isRecord(data) || typeof data.csrfToken !== 'string' || !data.csrfToken) {
      throw new ApiError('protocol', 'The CSRF endpoint did not return a token.')
    }
    if (employeeAtStart !== expectedEmployee || roleAtStart !== expectedRole) throw new ApiError('http', 'Employee session changed before submission.', 403)
    // Deliberately no automatic retry, including for 403 or timeouts.
    return send<T>(url, method, body, data.csrfToken)
  }

  return {
    get: <T>(path: string, query?: Query) => send<T>(apiPath(path, query), 'GET'),
    post: <T>(path: string, body: unknown) => write<T>(path, 'POST', body),
    patch: <T>(path: string, body: unknown) => write<T>(path, 'PATCH', body),
  }
}

export const apiClient = createApiClient()

export function newRequestKey(): string {
  // randomUUID is restricted to secure contexts. getRandomValues also works
  // on modern browsers during local HTTP development. Never use Math.random.
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
