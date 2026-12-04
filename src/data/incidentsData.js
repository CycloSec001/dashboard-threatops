import api from '../api/client'

const ranges = { 'Last 24 Hours': '24h', 'Last 7 Days': '7d', 'Last 30 Days': '30d', 'Last 90 Days': '90d' }

function timestampMilliseconds(value) {
  if (typeof value === 'number') return value < 1e12 ? value * 1000 : value
  return value ? new Date(value).getTime() : Number.NaN
}

export async function fetchActiveIncidentsData(timeFilter, expectedTenantId) {
  const response = await api.getIncidents({ timeRange: ranges[timeFilter] || '24h', limit: 50 })
  if (!Array.isArray(response?.data) || !response.tenant_id) {
    throw new Error('The backend returned an invalid incidents response.')
  }
  if (expectedTenantId && response.tenant_id !== expectedTenantId) {
    const error = new Error('The incidents response tenant did not match the authenticated session.')
    error.status = 403
    throw error
  }
  const records = response.data
  if (records.some(incident => incident.tenant_id !== response.tenant_id)) {
    const error = new Error('The incidents response contained data for another tenant.')
    error.status = 403
    throw error
  }
  const counts = records.reduce((summary, incident) => {
    const rawSev = incident.severity || incident.alert?.type || incident.alert?.severity
    const rawStatus = incident.status
    if (rawSev && summary.severity[String(rawSev).toUpperCase()] !== undefined) summary.severity[String(rawSev).toUpperCase()] += 1
    if (rawStatus && summary.status[String(rawStatus).toUpperCase()] !== undefined) summary.status[String(rawStatus).toUpperCase()] += 1
    if (!incident.assignee && !incident.owner) summary.unassigned += 1
    return summary
  }, {
    severity: { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 },
    status: { NEW: 0, TRIAGED: 0, INVESTIGATING: 0, CONTAINED: 0, REMEDIATED: 0, ESCALATED: 0, CLOSED: 0 },
    unassigned: 0,
  })

  let slaAtRiskCount = 0
  const ageBuckets = [
    { category: '<1h', count: 0 },
    { category: '1-6h', count: 0 },
    { category: '6–24h', count: 0 },
    { category: '>24h', count: 0 },
  ]
  const slaCounts = new Map()
  const responseDurations = []

  const incidentsTable = records.map(incident => {
    const rawSev = String(incident.severity || incident.alert?.type || incident.alert?.severity || '').toLowerCase()
    const severity = rawSev === 'critical' ? 'Critical'
      : rawSev === 'high' ? 'High'
      : rawSev === 'medium' ? 'Medium'
      : rawSev === 'low' ? 'Low'
      : rawSev.charAt(0).toUpperCase() + rawSev.slice(1)

    const rawStatus = String(incident.status || '').toLowerCase()
    const status = rawStatus === 'new' ? 'New'
      : rawStatus === 'triaged' ? 'Triaged'
      : rawStatus === 'investigating' ? 'Investigating'
      : rawStatus === 'contained' ? 'Contained'
      : rawStatus === 'remediated' ? 'Remediated'
      : rawStatus === 'escalated' ? 'Escalated'
      : rawStatus === 'closed' ? 'Closed'
      : rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1)

    const title = incident.title || incident.attack_label || incident.description || null
    
    let asset = incident.asset_id || incident.affected_asset
    if (!asset && Array.isArray(incident.entities) && incident.entities.length > 0) {
      asset = incident.entities[0]?.value || incident.entities[0]
    }
    asset = asset || null

    const source = incident.source || incident.detection_source || incident.correlation_rule?.name || incident.rule_id || incident.attack_category || null
    const assignee = incident.assignee || incident.owner || null
    const findingCount = Array.isArray(incident.finding_refs) ? incident.finding_refs.length : 0
    const eventCount = Array.isArray(incident.event_refs) ? incident.event_refs.length : Array.isArray(incident.events) ? incident.events.length : 0

    const rawCreatedTime = incident.created_at || incident.timestamp
    const createdAtMs = timestampMilliseconds(rawCreatedTime)
    const createdTime = Number.isFinite(createdAtMs) ? new Date(createdAtMs).toISOString() : rawCreatedTime
    const ageHours = Number.isFinite(createdAtMs) ? Math.max(0, (Date.now() - createdAtMs) / 3600000) : null
    if (ageHours !== null) {
      const ageBucket = ageHours < 1 ? 0 : ageHours < 6 ? 1 : ageHours < 24 ? 2 : 3
      ageBuckets[ageBucket].count += 1
    }

    const responseAt = incident.first_response_at || incident.acknowledged_at
    const responseAtMs = timestampMilliseconds(responseAt)
    if (Number.isFinite(createdAtMs) && Number.isFinite(responseAtMs) && responseAtMs >= createdAtMs) {
      responseDurations.push((responseAtMs - createdAtMs) / 60000)
    }
    const age = ageHours != null && !isNaN(ageHours) ? `${ageHours}h` : null

    const sla = incident.sla_status || null
    if (sla) {
      const normalizedSla = String(sla)
      slaCounts.set(normalizedSla, (slaCounts.get(normalizedSla) || 0) + 1)
      if (['breached', 'at risk'].includes(normalizedSla.toLowerCase())) slaAtRiskCount += 1
    }

    const lastActivity = incident.updated_at ? new Date(incident.updated_at).toLocaleString() : (createdTime ? new Date(createdTime).toLocaleString() : null)

    return {
      tenantId: response.tenant_id,
      id: incident.incident_id || incident.id || 'N/A',
      severity,
      title,
      asset,
      source,
      assignee,
      status,
      age,
      sla,
      lastActivity,
      findingCount,
      eventCount,
      raw: incident,
    }
  })

  const severity = Object.entries(counts.severity).map(([name, value]) => ({
    name: name.charAt(0) + name.slice(1).toLowerCase(),
    value,
    fill: name === 'CRITICAL' ? '#f43f5e' : name === 'HIGH' ? '#fb923c' : name === 'MEDIUM' ? '#facc15' : '#34d399',
  }))
  const status = Object.entries(counts.status).map(([name, value]) => ({
    name: name.charAt(0) + name.slice(1).toLowerCase(),
    value,
    fill: '#38bdf8',
  }))

  return {
    kpis: {
      activeIncidents: { value: records.length },
      critical: { value: counts.severity.CRITICAL },
      high: { value: counts.severity.HIGH },
      unassigned: { value: counts.unassigned },
      slaAtRisk: { value: slaAtRiskCount },
      avgResponseTime: {
        value: responseDurations.length
          ? `${Math.round(responseDurations.reduce((total, duration) => total + duration, 0) / responseDurations.length)} min`
          : null,
      },
    },
    incidentSeverity: severity,
    incidentStatus: status,
    incidentAge: ageBuckets.some(bucket => bucket.count) ? ageBuckets : [],
    slaCompliance: [...slaCounts].map(([name, value]) => ({
      name,
      value,
      fill: ['breached', 'at risk'].includes(name.toLowerCase()) ? '#f97316' : '#34d399',
    })),
    incidentsTable,
    _lastUpdated: new Date().toISOString(),
  }
}
