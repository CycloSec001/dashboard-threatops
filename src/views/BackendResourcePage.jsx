'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import PageShell from '../components/PageShell'
import CapabilityState from '../components/CapabilityState'
import DetailsModal from '../components/DetailsModal'
import api from '../api/client'
import { requestState } from '../adapters/responseAdapter'
import { bucketEventTimes } from '../adapters/timeSeries'

const TIME_RANGES = {
  'Last 24 Hours': '24h',
  'Last 7 Days': '7d',
  'Last 30 Days': '30d',
  'Last 90 Days': '90d',
}

const CONFIG = {
  entity_explorer: {
    title: 'Entity Explorer',
    section: 'Investigation',
    description: 'Entities extracted from tenant event telemetry.',
    timeAware: true,
    load: timeRange => api.getEvents({ timeRange, limit: 100 }),
  },
  users_identity: {
    title: 'Users & Identity',
    section: 'Context & Intelligence',
    description: 'Identity-domain events from the tenant event stream.',
    timeAware: true,
    load: timeRange => api.getEvents({ timeRange, eventDomain: 'identity', limit: 100 }),
  },
  ueba: {
    title: 'User Behavior Analytics',
    section: 'Context & Intelligence',
    description: 'Identity and user activity from the tenant event stream.',
    timeAware: true,
    load: timeRange => api.getEvents({ timeRange, eventDomain: 'identity', limit: 100 }),
  },
  assets: {
    title: 'Assets',
    section: 'Context & Intelligence',
    description: 'Endpoint assets supplied by the backend inventory contract.',
    load: () => api.getDomainRecords('endpoint/assets', { limit: 100 }),
  },
  endpoint_context: {
    title: 'Endpoint Context',
    section: 'Context & Intelligence',
    description: 'Endpoint assets normalized from tenant telemetry.',
    load: () => api.getDomainRecords('endpoint/assets', { limit: 100 }),
  },
  network_visibility: {
    title: 'Network Visibility',
    section: 'Context & Intelligence',
    description: 'Network observations normalized from tenant telemetry.',
    load: () => api.getDomainRecords('network/observations', { limit: 100 }),
  },
  cloud_saas: {
    title: 'Cloud & SaaS Context',
    section: 'Context & Intelligence',
    description: 'Cloud resources supplied by configured tenant connectors.',
    load: () => api.getDomainRecords('cloud/resources', { limit: 100 }),
  },
  asset_risk: {
    title: 'Asset Inventory & Risk',
    section: 'Risk & Posture',
    description: 'Endpoint inventory records and risk fields returned by the backend.',
    load: () => api.getDomainRecords('endpoint/assets', { limit: 100 }),
  },
  vulnerabilities: {
    title: 'Vulnerabilities',
    section: 'Risk & Posture',
    description: 'Authoritative vulnerability findings from configured scanners.',
    load: () => api.getDomainRecords('vulnerabilities', { limit: 100 }),
  },
  cloud_dashboard: {
    title: 'Cloud Dashboard',
    section: 'Context & Intelligence',
    description: 'Cloud resources normalized from configured tenant connectors.',
    load: () => api.getDomainRecords('cloud/resources', { limit: 100 }),
  },
  endpoint_dashboard: {
    title: 'Endpoint Dashboard',
    section: 'Context & Intelligence',
    description: 'Endpoint assets normalized from tenant telemetry.',
    load: () => api.getDomainRecords('endpoint/assets', { limit: 100 }),
  },
  network_dashboard: {
    title: 'Network Dashboard',
    section: 'Context & Intelligence',
    description: 'Network observations normalized from tenant telemetry.',
    load: () => api.getDomainRecords('network/observations', { limit: 100 }),
  },
  dark_web_intelligence: {
    title: 'Dark Web Intelligence',
    section: 'Context & Intelligence',
    description: 'Provider-backed observations. Empty results are preserved until a source is configured.',
    load: () => api.getDomainRecords('dark-web/observations', { limit: 100 }),
  },
  security_posture: {
    title: 'Security Posture',
    section: 'Risk & Posture',
    description: 'Security posture derived from tenant domain records.',
    load: () => api.getSecurityPosture(),
  },
  control_effectiveness: {
    title: 'Control Effectiveness',
    section: 'Risk & Posture',
    description: 'Tenant control assessments and evidence-backed results.',
    load: () => api.getDomainRecords('controls/assessments', { limit: 100 }),
  },
  compliance: {
    title: 'Compliance',
    section: 'Risk & Posture',
    description: 'Framework and control assessments supplied by the backend.',
    load: () => api.getDomainRecords('compliance/assessments', { limit: 100 }),
  },
  risk_overview: {
    title: 'Risk Overview',
    section: 'Risk & Posture',
    description: 'Tenant security posture data from the backend.',
    load: () => api.getSecurityPosture(),
  },
  risk_posture_governance: {
    title: 'Risk Posture Governance',
    section: 'Risk & Posture',
    description: 'Control assessments supplied by the tenant backend.',
    load: () => api.getDomainRecords('controls/assessments', { limit: 100 }),
  },
  incident_audit: {
    title: 'Incident Audit',
    section: 'Decision Logs',
    description: 'Tenant audit records. Incident-specific audit filtering is not exposed by this API.',
    load: () => api.getAuditLogs({ limit: 100 }),
  },
  policy_exceptions: {
    title: 'Policy Exceptions',
    section: 'Governance & Trust',
    description: 'Tenant policies. Exception records are not exposed as a separate backend resource.',
    load: () => api.getPolicies(),
  },
  rules_policies: {
    title: 'Rules & Policies',
    section: 'Governance & Trust',
    description: 'Policies registered for the authenticated tenant.',
    load: () => api.getPolicies(),
  },
  ai_decisions: {
    title: 'AI Decisions',
    section: 'Governance & Trust',
    description: 'Decision records returned by the backend.',
    load: () => api.getDecisions({ limit: 100 }),
  },
  approvals: {
    title: 'Approvals',
    section: 'Decision Logs',
    description: 'Decision records returned by the backend.',
    load: () => api.getDecisions({ limit: 100 }),
  },
  autonomous_actions: {
    title: 'Autonomous Actions',
    section: 'Command Center',
    description: 'Action execution records returned by the backend.',
    load: () => api.getActionExecutions({ limit: 100 }),
  },
  action_history: {
    title: 'Action History',
    section: 'Decision Logs',
    description: 'Action execution records returned by the backend.',
    load: () => api.getActionExecutions({ limit: 100 }),
  },
  rollbacks: {
    title: 'Rollbacks',
    section: 'Decision Logs',
    description: 'Rollback-specific action executions returned by the backend.',
    load: () => api.getActionExecutions({ limit: 100 }),
    selectRecords: records => records.filter(record => record && (
      [record.action, record.action_type, record.execution_type, record.operation, record.status, record.type, record.name]
        .some(value => /rollback/i.test(String(value || '')))
    )),
  },
  playbooks: {
    title: 'Playbooks',
    section: 'Governance & Trust',
    description: 'SOAR playbooks returned by the backend.',
    load: () => api.getPlaybooks(),
  },
  detection_analytics: {
    title: 'Detection Analytics',
    section: 'Analytics',
    description: 'Detection-domain events from the tenant event stream.',
    timeAware: true,
    load: timeRange => api.getEvents({ timeRange, eventDomain: 'detection', limit: 100 }),
  },
  mitre_attack: {
    title: 'ATT&CK Metrics',
    section: 'Context & Intelligence',
    description: 'Tenant KPI metrics registered by the backend; ATT&CK technique mappings are not exposed by this API.',
    timeAware: true,
    load: timeRange => api.getKpiMetrics({ timeRange }),
  },
  engines_confidence: {
    title: 'Engine Confidence Metrics',
    section: 'Governance & Trust',
    description: 'Tenant KPI metrics registered by the backend; no engine-specific endpoint is exposed.',
    timeAware: true,
    load: timeRange => api.getKpiMetrics({ timeRange }),
  },
  data_freshness: {
    title: 'Data Freshness Metrics',
    section: 'Governance & Trust',
    description: 'Tenant KPI metrics; source freshness is shown only when provided in returned records.',
    timeAware: true,
    load: timeRange => api.getKpiMetrics({ timeRange }),
  },
  custom_dashboard: {
    title: 'Custom Dashboard',
    section: 'Analytics',
    description: 'Custom dashboard definitions validated by the backend KPI registry.',
    load: () => api.getDomainRecords('dashboards/custom', { limit: 100 }),
  },
  dashboard_management: {
    title: 'Dashboard Registry',
    section: 'Analytics',
    description: 'Custom dashboard definitions returned by the backend.',
    load: () => api.getDomainRecords('dashboards/custom', { limit: 100 }),
  },
  kpi_management: {
    title: 'KPI Registry',
    section: 'Analytics',
    description: 'KPI definitions registered by the backend.',
    load: () => api.getKpiDefinitions(),
  },
  automation_safety: {
    title: 'Automation Safety',
    section: 'Governance & Trust',
    description: 'Action execution records returned by the backend.',
    load: () => api.getActionExecutions({ limit: 100 }),
  },
}

function recordsFromResponse(response) {
  const data = response?.data
  if (Array.isArray(data)) return data
  if (!data || typeof data !== 'object') return []

  for (const key of ['records', 'items', 'metrics', 'assessments', 'policies', 'executions', 'playbooks']) {
    if (Array.isArray(data[key])) return data[key]
  }

  return Object.entries(data).map(([key, value]) => (
    value && typeof value === 'object' && !Array.isArray(value)
      ? { key, ...value }
      : { key, value }
  ))
}

function severityOf(record) {
  return String(record?.event?.severity || record?.severity || record?.risk_level || record?.severity_level || '').toLowerCase()
}

function displayValue(value) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function downloadCsv(records, columns, filename) {
  if (!records.length || !columns.length) return
  const escape = value => {
    const text = displayValue(value)
    const safeText = /^[=+\-@]/.test(text) ? `'${text}` : text
    return `"${safeText.replaceAll('"', '""')}"`
  }
  const content = [
    columns.map(escape).join(','),
    ...records.map(record => columns.map(column => escape(record[column])).join(',')),
  ].join('\n')
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${filename}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function BackendResourcePage({ page, selectedTime, resourceId }) {
  const config = CONFIG[page]
  const [records, setRecords] = useState([])
  const [state, setState] = useState('LOADING')
  const [search, setSearch] = useState('')
  const [selectedRecord, setSelectedRecord] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)

  const requestTimeRange = config.timeAware ? TIME_RANGES[selectedTime] || '24h' : undefined
  const load = useCallback(async () => {
    setState('LOADING')
    try {
      const response = await config.load(requestTimeRange)
      const responseRecords = config.selectRecords
        ? config.selectRecords(recordsFromResponse(response))
        : recordsFromResponse(response)
      const nextRecords = resourceId
        ? responseRecords.filter(record => String(record.dashboard_id || record.id || '') === resourceId)
        : responseRecords
      setRecords(nextRecords)
      setLastUpdated(new Date().toISOString())
      setState(nextRecords.length ? 'SUCCESS' : 'EMPTY')
    } catch (error) {
      setState(requestState(error))
    }
  }, [config, requestTimeRange, resourceId])

  useEffect(() => { load() }, [load])

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return records
    return records.filter(record => JSON.stringify(record).toLowerCase().includes(query))
  }, [records, search])

  const analytics = useMemo(() => {
    const severityCounts = new Map()
    const categories = new Set()
    for (const record of records) {
      const severity = severityOf(record)
      if (severity) severityCounts.set(severity, (severityCounts.get(severity) || 0) + 1)
      const category = record?.event?.category || record?.category || record?.event_domain || record?.domain
      if (category) categories.add(String(category))
    }
    return {
      severityCounts: [...severityCounts].map(([severity, count]) => ({ severity, count })),
      criticalHigh: (severityCounts.get('critical') || 0) + (severityCounts.get('high') || 0),
      categoryCount: categories.size || null,
    }
  }, [records])

  const trend = useMemo(() => bucketEventTimes(records, selectedTime), [records, selectedTime])

  const displayRecords = useMemo(() => {
    if (page !== 'entity_explorer') return filteredRecords
    const entities = new Map()
    for (const record of filteredRecords) {
      const event = record?.event || record
      for (const [role, entity] of [['actor', event?.actor], ['target', event?.target]]) {
        if (!entity) continue
        const value = typeof entity === 'string' ? entity : entity.id || entity.name || entity.value
        if (!value) continue
        const key = `${role}:${value}`
        if (!entities.has(key)) entities.set(key, { entity: value, role, type: entity.type || entity.kind || 'Not provided', source_event: event.id || record.id || 'Not provided' })
      }
    }
    return [...entities.values()]
  }, [filteredRecords, page])

  const columns = useMemo(() => {
    const keys = new Set()
    displayRecords.forEach(record => Object.keys(record || {}).forEach(key => {
      if (!['tenant_id', 'raw'].includes(key)) keys.add(key)
    }))
    return [...keys].slice(0, 10)
  }, [displayRecords])

  return (
    <PageShell
      section={config.section}
      title={config.title}
      subtitle={`${config.description}${config.timeAware ? ` — ${selectedTime}` : ''}`}
      isLoading={state === 'LOADING'}
      isError={!['LOADING', 'SUCCESS', 'EMPTY'].includes(state)}
      errorMessage={state.replaceAll('_', ' ').toLowerCase()}
      isEmpty={state === 'EMPTY'}
      lastUpdated={lastUpdated}
      onRefresh={load}
    >
      {state === 'LOADING' && <p className="py-12 text-center text-sm text-slate-400">Loading tenant records…</p>}
      {state === 'EMPTY' && <CapabilityState state="EMPTY" />}
      {state === 'SUCCESS' && (
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ['Records returned', records.length],
              ['High / critical', analytics.severityCounts.length ? analytics.criticalHigh : '—'],
              ['Observed categories', analytics.categoryCount ?? '—'],
            ].map(([label, value]) => (
              <section key={label} className="rounded-lg border border-[#263341] bg-[#101923] p-4">
                <p className="text-xs font-medium text-slate-400">{label}</p>
                <p className="mt-2 text-2xl font-semibold text-slate-100">{value}</p>
              </section>
            ))}
          </div>

          {analytics.severityCounts.length > 0 && (
            <section className="rounded-lg border border-[#263341] bg-[#101923] p-4">
              <h2 className="text-sm font-semibold text-slate-200">Severity distribution</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {analytics.severityCounts.map(({ severity, count }) => (
                  <span key={severity} className="rounded border border-[#344556] bg-[#0b1118] px-3 py-1.5 text-xs text-slate-300">
                    {severity}: <strong className="text-white">{count}</strong>
                  </span>
                ))}
              </div>
            </section>
          )}

          {trend.length > 0 && (
            <section className="rounded-lg border border-[#263341] bg-[#101923] p-4">
              <h2 className="text-sm font-semibold text-slate-200">Event volume over time</h2>
              <div className="mt-3 flex min-h-24 items-end gap-1">
                {trend.map((point, index) => {
                  const peak = Math.max(...trend.map(item => item.count), 1)
                  return (
                    <div key={`${point.t}-${index}`} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${point.t}: ${point.count}`}>
                      <div className="w-full rounded-t-sm bg-sky-500/80" style={{ height: `${Math.max(3, (point.count / peak) * 72)}px` }} />
                      {index % Math.ceil(trend.length / 8) === 0 && <span className="truncate text-[9px] text-slate-500">{point.t}</span>}
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          <section className="overflow-hidden rounded-lg border border-[#263341] bg-[#101923]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#263341] p-3">
              <label className="min-w-[220px] flex-1">
                <span className="sr-only">Filter records</span>
                <input
                  type="search"
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  placeholder="Filter backend records..."
                  className="glass-input w-full rounded-md px-3 py-2 text-sm"
                />
              </label>
              <div className="flex items-center gap-3 text-xs text-slate-400">
                <span>{displayRecords.length} records</span>
                <button
                  type="button"
                  onClick={() => downloadCsv(displayRecords, columns, page)}
                  disabled={!displayRecords.length}
                  className="rounded border border-[#344556] px-3 py-2 text-slate-200 hover:bg-white/[0.05] disabled:opacity-40"
                >
                  Export CSV
                </button>
              </div>
            </div>
            {displayRecords.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-400">
                {page === 'entity_explorer' ? 'No actor or target entities were present in these events.' : 'No records match this filter.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#263341] text-[10px] uppercase tracking-wide text-slate-500">
                    <tr>{columns.map(column => <th key={column} className="whitespace-nowrap px-3 py-2.5">{column.replaceAll('_', ' ')}</th>)}</tr>
                  </thead>
                  <tbody>
                    {displayRecords.map((record, index) => (
                      <tr
                        key={record.id || record.event_id || record.finding_id || record.key || index}
                        onClick={() => setSelectedRecord(record)}
                        onKeyDown={event => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            setSelectedRecord(record)
                          }
                        }}
                        role="button"
                        tabIndex={0}
                        className="cursor-pointer border-b border-[#263341]/60 text-slate-300 hover:bg-white/[0.03]"
                      >
                        {columns.map(column => <td key={column} className="max-w-[320px] truncate px-3 py-3" title={displayValue(record[column])}>{displayValue(record[column])}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
      <DetailsModal isOpen={Boolean(selectedRecord)} onClose={() => setSelectedRecord(null)} data={selectedRecord} />
    </PageShell>
  )
}
