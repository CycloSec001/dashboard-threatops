import test from 'node:test'
import assert from 'node:assert/strict'

const storage = {
  removed: [],
  setItem() { throw new Error('Authentication must not be persisted.') },
  removeItem(key) { this.removed.push(key) },
}
globalThis.window = { location: { origin: 'https://dashboard.example.test' } }
globalThis.localStorage = storage

const { api, apiClient, getAuthState, getRealtimeWebSocketUrl, login } = await import('./client.js')

test('keeps authenticated tokens in memory and scopes requests to the session', async () => {
  let request
  globalThis.fetch = async (url, options) => {
    request = { url, options }
    if (url.endsWith('/auth/login')) {
      return Response.json({
        access_token: 'synthetic-access-token',
        refresh_token: 'synthetic-refresh-token',
        user: { tenant_id: 'tenant-test' },
      })
    }
    return Response.json({ tenant_id: 'tenant-test', data: [] })
  }

  await login('analyst@example.test', 'synthetic-password')
  assert.equal(getAuthState().user.tenant_id, 'tenant-test')
  assert.equal(storage.removed.includes('cyclosec_access_token'), true)
  await api.getIncidents({ limit: 10 })

  assert.equal(request.url, '/api/v1/incidents?limit=10')
  assert.equal(request.options.headers.Authorization, 'Bearer synthetic-access-token')
  assert.equal(request.url.includes('tenant_id='), false)
})

test('preserves HTTP failure status while hiding backend error details', async () => {
  globalThis.fetch = async () => new Response(
    JSON.stringify({ detail: 'internal host, stack trace, or presigned URL' }),
    { status: 403, headers: { 'Content-Type': 'application/json' } }
  )

  await assert.rejects(apiClient('/api/v1/incidents/test'), error => {
    assert.equal(error.status, 403)
    assert.equal(error.message, 'You are not authorized to access this resource.')
    assert.equal(error.message.includes('internal host'), false)
    return true
  })
})

test('targets the persisted incident status endpoint', async () => {
  let request
  globalThis.fetch = async (url, options) => {
    request = { url, options }
    return Response.json({ tenant_id: 'tenant-test', data: { status: 'triaged' } })
  }

  await api.updateIncidentStatus('incident/test', 'triaged')
  assert.equal(request.url, '/api/v1/incidents/incident%2Ftest/status')
  assert.equal(request.options.method, 'PATCH')
  assert.deepEqual(JSON.parse(request.options.body), { status: 'triaged' })
})

test('preserves the KPI category filter and resolves the same-origin realtime endpoint', async () => {
  let requestUrl
  globalThis.fetch = async url => {
    requestUrl = url
    return Response.json({ data: [] })
  }

  await api.getKpiMetrics({ timeRange: '7d', category: 'detection' })

  assert.equal(requestUrl, '/api/v1/kpis/metrics?time_range=7d&category=detection')
  assert.equal(getRealtimeWebSocketUrl(), 'wss://dashboard.example.test/api/v1/realtime')
})
