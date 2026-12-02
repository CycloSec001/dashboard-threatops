import { useCallback, useEffect, useState } from 'react'
import api from '../api/client'
import { requestState } from '../adapters/responseAdapter'
import CapabilityState from './CapabilityState'

const STATUSES = ['new', 'triaged', 'investigating', 'contained', 'remediated', 'closed']

function formatTime(value) {
  if (!value) return 'Not provided'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
}

function getReferenceId(reference) {
  if (typeof reference === 'string') return reference
  if (!reference || typeof reference !== 'object') return null
  return reference.evidence_id || reference.finding_id || reference.event_id || reference.id || null
}

function StateMessage({ error }) {
  return error ? <CapabilityState state={error} /> : null
}

export default function IncidentDetailsModal({
  incidentId,
  tenantId,
  canUpdateStatus,
  onClose,
  onUpdated,
}) {
  const [detailState, setDetailState] = useState('LOADING')
  const [incident, setIncident] = useState(null)
  const [events, setEvents] = useState([])
  const [timeline, setTimeline] = useState([])
  const [eventsError, setEventsError] = useState(null)
  const [timelineError, setTimelineError] = useState(null)
  const [statusError, setStatusError] = useState(null)
  const [savingStatus, setSavingStatus] = useState(false)
  const [downloadingEvidence, setDownloadingEvidence] = useState(null)
  const [evidenceError, setEvidenceError] = useState(null)

  const load = useCallback(async () => {
    setDetailState('LOADING')
    setStatusError(null)
    const [detailResult, eventsResult, timelineResult] = await Promise.allSettled([
      api.getIncidentById(incidentId),
      api.getIncidentEvents(incidentId),
      api.getIncidentTimeline(incidentId),
    ])

    if (detailResult.status === 'rejected') {
      setIncident(null)
      setDetailState(requestState(detailResult.reason))
      return
    }

    const response = detailResult.value
    const record = response?.data
    if (!record || !response.tenant_id || record.tenant_id !== response.tenant_id) {
      setIncident(null)
      setDetailState('ERROR')
      return
    }
    if (tenantId && response.tenant_id !== tenantId) {
      setIncident(null)
      setDetailState('PERMISSION_DENIED')
      return
    }

    setIncident(record)
    setDetailState('SUCCESS')

    if (
      eventsResult.status === 'fulfilled'
      && Array.isArray(eventsResult.value?.data)
      && eventsResult.value.tenant_id === response.tenant_id
      && eventsResult.value.data.every(event => event && (!event.transport?.tenant_id || event.transport.tenant_id === response.tenant_id))
    ) {
      setEvents(eventsResult.value.data)
      setEventsError(null)
    } else {
      setEvents([])
      setEventsError(eventsResult.status === 'rejected'
        ? requestState(eventsResult.reason)
        : eventsResult.value?.tenant_id !== response.tenant_id ? 'PERMISSION_DENIED' : 'ERROR')
    }

    if (timelineResult.status === 'fulfilled' && Array.isArray(timelineResult.value?.data) && timelineResult.value.tenant_id === response.tenant_id) {
      setTimeline(timelineResult.value.data)
      setTimelineError(null)
    } else {
      setTimeline([])
      setTimelineError(timelineResult.status === 'rejected'
        ? requestState(timelineResult.reason)
        : timelineResult.value?.tenant_id !== response.tenant_id ? 'PERMISSION_DENIED' : 'ERROR')
    }
  }, [incidentId, tenantId])

  useEffect(() => { load() }, [load])

  async function updateStatus(status) {
    setSavingStatus(true)
    setStatusError(null)
    try {
      const response = await api.updateIncidentStatus(incidentId, status)
      if (!response?.data || response.tenant_id !== tenantId || response.data.tenant_id !== tenantId) {
        setStatusError('ERROR')
        return
      }
      await load()
      onUpdated?.()
    } catch (error) {
      setStatusError(requestState(error))
    } finally {
      setSavingStatus(false)
    }
  }

  async function downloadEvidence(evidenceId) {
    setDownloadingEvidence(evidenceId)
    setEvidenceError(null)
    try {
      const response = await api.getEvidenceDownload(evidenceId, incidentId)
      const url = response?.evidence?.download_url || response?.data?.download_url
      if (!url) {
        setEvidenceError('SERVICE_UNAVAILABLE')
        return
      }
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (error) {
      setEvidenceError(requestState(error))
    } finally {
      setDownloadingEvidence(null)
    }
  }

  const findingRefs = Array.isArray(incident?.finding_refs) ? incident.finding_refs : []
  const eventRefs = Array.isArray(incident?.event_refs) ? incident.event_refs : []
  const evidenceRefs = Array.isArray(incident?.evidence_refs) ? incident.evidence_refs : []
  const rule = incident?.correlation_rule || incident?.detection_rule || {}

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onMouseDown={event => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section role="dialog" aria-modal="true" aria-labelledby="incident-details-title" className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0b1119] shadow-2xl">
        <header className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div>
            <h2 id="incident-details-title" className="text-sm font-semibold text-white">Incident details</h2>
            <p className="mt-1 font-mono text-xs text-cyan-300">{incidentId}</p>
          </div>
          <div className="flex items-center gap-3">
            {incident && canUpdateStatus && (
              <label className="flex items-center gap-2 text-xs text-slate-400">
                Status
                <select
                  aria-label="Incident status"
                  value={incident.status || 'new'}
                  disabled={savingStatus || detailState !== 'SUCCESS'}
                  onChange={event => updateStatus(event.target.value)}
                  className="rounded border border-white/10 bg-[#101923] px-2 py-1 text-xs text-white disabled:opacity-50"
                >
                  {STATUSES.map(status => <option key={status} value={status}>{status}</option>)}
                </select>
              </label>
            )}
            <button type="button" onClick={onClose} className="rounded border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:text-white">Close</button>
          </div>
        </header>

        <div className="overflow-y-auto p-5">
          {detailState === 'LOADING' && <p className="py-10 text-center text-xs text-slate-400">Loading incident details...</p>}
          {detailState !== 'LOADING' && detailState !== 'SUCCESS' && <CapabilityState state={detailState} onRetry={load} />}
          {statusError && <div className="mb-4"><StateMessage error={statusError} /></div>}

          {incident && detailState === 'SUCCESS' && (
            <div className="space-y-5">
              <section className="grid gap-3 rounded-lg border border-white/[0.08] p-4 md:grid-cols-3">
                <div><p className="text-[10px] uppercase text-slate-500">Severity</p><p className="mt-1 text-sm text-white">{incident.severity || 'Not provided'}</p></div>
                <div><p className="text-[10px] uppercase text-slate-500">Status</p><p className="mt-1 text-sm text-white">{incident.status || 'Not provided'}</p></div>
                <div><p className="text-[10px] uppercase text-slate-500">Detection rule</p><p className="mt-1 text-sm text-white">{rule.name || rule.id || incident.rule_id || 'Not provided'}</p></div>
                <div><p className="text-[10px] uppercase text-slate-500">Tenant</p><p className="mt-1 break-all font-mono text-xs text-slate-300">{incident.tenant_id}</p></div>
                <div><p className="text-[10px] uppercase text-slate-500">Created</p><p className="mt-1 text-xs text-slate-300">{formatTime(incident.created_at || incident.timestamp)}</p></div>
                <div><p className="text-[10px] uppercase text-slate-500">Updated</p><p className="mt-1 text-xs text-slate-300">{formatTime(incident.updated_at)}</p></div>
                <div><p className="text-[10px] uppercase text-slate-500">Finding references</p><p className="mt-1 text-sm text-white">{findingRefs.length}</p></div>
                <div><p className="text-[10px] uppercase text-slate-500">Event references</p><p className="mt-1 text-sm text-white">{eventRefs.length}</p></div>
                <div><p className="text-[10px] uppercase text-slate-500">Correlation ID</p><p className="mt-1 break-all font-mono text-xs text-slate-300">{incident.correlation_id || incident.trace?.correlation_id || incident.trace?.trace_id || 'Not provided'}</p></div>
              </section>

              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-300">Related findings</h3>
                {findingRefs.length ? <ul className="space-y-1 text-xs text-slate-300">{findingRefs.map((ref, index) => <li key={getReferenceId(ref) || index} className="font-mono">{getReferenceId(ref) || 'Finding reference'}</li>)}</ul> : <p className="text-xs text-slate-500">No finding references recorded.</p>}
              </section>

              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-300">Related events ({events.length})</h3>
                <StateMessage error={eventsError} />
                {!eventsError && (events.length ? (
                  <ul className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.08]">
                    {events.map((event, index) => (
                      <li key={event.event_id || event.id || index} className="grid gap-1 px-3 py-2 text-xs md:grid-cols-3">
                        <span className="break-all font-mono text-cyan-300">{event.event_id || event.id || 'Event ID not provided'}</span>
                        <span className="text-slate-300">{event.event?.type || event.event_type || event.type || 'Type not provided'}</span>
                        <span className="text-slate-400">{formatTime(event.event?.occurred_at || event.timestamp || event.occurred_at)}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-xs text-slate-500">No related events were returned.</p>)}
              </section>

              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-300">Incident timeline ({timeline.length})</h3>
                <StateMessage error={timelineError} />
                {!timelineError && (timeline.length ? (
                  <ol className="space-y-2 border-l border-cyan-500/30 pl-4">
                    {timeline.map((item, index) => (
                      <li key={item.id || item.event_id || `${item.timestamp || item.created_at || index}`} className="text-xs">
                        <p className="text-slate-200">{item.description || item.action || item.status || item.type || 'Incident activity'}</p>
                        <p className="mt-1 text-slate-500">{formatTime(item.timestamp || item.created_at || item.occurred_at)}</p>
                      </li>
                    ))}
                  </ol>
                ) : <p className="text-xs text-slate-500">No timeline entries were returned.</p>)}
              </section>

              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-300">Evidence references</h3>
                <StateMessage error={evidenceError} />
                {evidenceRefs.length ? (
                  <ul className="space-y-2">
                    {evidenceRefs.map((ref, index) => {
                      const evidenceId = getReferenceId(ref)
                      return <li key={evidenceId || index} className="flex items-center justify-between gap-3 text-xs">
                        <span className="break-all font-mono text-slate-300">{evidenceId || 'Evidence reference'}</span>
                        {evidenceId && <button type="button" disabled={downloadingEvidence === evidenceId} onClick={() => downloadEvidence(evidenceId)} className="rounded border border-cyan-500/30 px-2 py-1 text-cyan-300 disabled:opacity-50">{downloadingEvidence === evidenceId ? 'Requesting...' : 'Download evidence'}</button>}
                      </li>
                    })}
                  </ul>
                ) : <p className="text-xs text-slate-500">No evidence references recorded. AWS S3 retrieval remains unverified.</p>}
              </section>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
