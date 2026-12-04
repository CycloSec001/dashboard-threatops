import api from './client'
import { normalizeEvent } from './alertsSignalsApi'
import { bucketEventTimes } from '../adapters/timeSeries'

const ranges = { 'Last 24 Hours': '24h', 'Last 7 Days': '7d', 'Last 30 Days': '30d', 'Last 90 Days': '90d' }

export async function fetchThreatHuntingData(timeFilter) {
  const [events, indicators] = await Promise.all([
    api.getEvents({ timeRange: ranges[timeFilter] || '24h', limit: 50 }),
    api.getThreatIntel('indicators', { limit: 50 }),
  ])
  return {
    kpis: {},
    activityTrend: bucketEventTimes(events?.data || [], timeFilter),
    topIocs: (indicators?.data || []).map(indicator => ({
      ioc: indicator.value || indicator.indicator || 'Not provided',
      type: indicator.indicator_type || indicator.type || 'Not provided',
      incidents: indicator.incident_count ?? indicator.match_count ?? 'Not provided',
      raw: indicator,
    })),
    recentQueries: [],
    recentSuspicious: (events?.data || []).map(raw => {
      const event = normalizeEvent(raw) || {}
      const payload = raw && typeof raw === 'object' ? raw : {}
      const actor = payload.event?.actor || payload.actor
      const target = payload.event?.target || payload.target
      const entity = target || actor
      return {
        id: event.id,
        timestamp: event.time,
        entity: typeof entity === 'string' ? entity : entity?.name || entity?.value || entity?.id || 'Not provided',
        entityType: typeof entity === 'object' ? entity.type || entity.kind || 'Not provided' : 'Not provided',
        severity: event.severity,
        source: event.source,
        query: event.name,
        incident: event.incident,
        raw: payload,
      }
    }),
    unsupported: 'Hunting aggregate metrics and query history are not exposed by the backend API.',
    _lastUpdated: new Date().toISOString(),
  }
}
