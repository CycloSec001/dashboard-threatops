function first(...values) {
  return values.find(value => value !== undefined && value !== null && value !== '')
}

export function normalizeIncident(record = {}) {
  const alert = record.alert || {}
  const correlationRule = record.correlation_rule || record.detection_rule || {}
  const events = Array.isArray(record.events) ? record.events : []
  const entities = Array.isArray(record.entities) ? record.entities : []
  const findingRefs = Array.isArray(record.finding_refs) ? record.finding_refs : (Array.isArray(record.findings) ? record.findings : [])
  const eventRefs = Array.isArray(record.event_refs) ? record.event_refs : events
  return {
    id: first(record.incident_id, record.id, 'unknown-incident'),
    tenantId: record.tenant_id || null,
    attackLabel: first(record.attack_label, correlationRule.name, alert.type, 'Unclassified incident'),
    attackCategory: first(record.attack_category, correlationRule.type, 'Unclassified'),
    ruleId: first(correlationRule.id, record.rule_id, record.detection_rule_id, 'Not provided'),
    confidence: alert.confidence ?? null,
    description: first(alert.description, record.description, 'No description provided'),
    severity: first(record.severity, alert.severity, 'Unknown'),
    events, entities,
    findingCount: findingRefs.length,
    eventCount: eventRefs.length,
    correlationId: first(record.correlation_id, record.trace?.correlation_id, record.trace?.trace_id, 'Not provided'),
    timestamp: first(record.created_at, record.timestamp, null),
    updatedAt: record.updated_at || null,
    status: record.status || null,
    isPartial: !first(record.incident_id, record.id) || !record.tenant_id,
    raw: record,
  }
}

export function normalizeIncidents(response) {
  if (!Array.isArray(response?.data)) {
    throw new Error('The backend returned an invalid incidents response.')
  }
  return response.data.map(normalizeIncident)
}
