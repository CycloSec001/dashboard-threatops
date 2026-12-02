import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeIncident, normalizeIncidents } from './incidentAdapter.js'

test('normalizes persisted incident fields without requiring a legacy alert object', () => {
  const incident = normalizeIncident({
    incident_id: 'incident-1',
    tenant_id: 'tenant-1',
    severity: 'high',
    status: 'triaged',
    created_at: '2026-12-01T14:00:00Z',
    updated_at: '2026-12-01T14:30:00Z',
    correlation_rule: { id: 'CDE-RULE-1', name: 'Synthetic correlation' },
    finding_refs: [{ finding_id: 'finding-1' }],
    event_refs: [{ event_id: 'event-1' }],
    trace: { correlation_id: 'trace-1' },
  })

  assert.equal(incident.id, 'incident-1')
  assert.equal(incident.tenantId, 'tenant-1')
  assert.equal(incident.severity, 'high')
  assert.equal(incident.status, 'triaged')
  assert.equal(incident.ruleId, 'CDE-RULE-1')
  assert.equal(incident.findingCount, 1)
  assert.equal(incident.eventCount, 1)
  assert.equal(incident.correlationId, 'trace-1')
  assert.equal(incident.isPartial, false)
})

test('rejects a successful response with a malformed incidents envelope', () => {
  assert.throws(
    () => normalizeIncidents({ data: null }),
    /invalid incidents response/
  )
})
