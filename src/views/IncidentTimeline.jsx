import { useCallback, useEffect, useState } from 'react'
import PageShell from '../components/PageShell'
import CapabilityState from '../components/CapabilityState'
import IncidentDetailsModal from '../components/IncidentDetailsModal'
import { useThreatOps } from '../components/ClientShell'
import api from '../api/client'
import { requestState } from '../adapters/responseAdapter'

export default function IncidentTimeline({ selectedTime }) {
  const { currentUser } = useThreatOps()
  const [state, setState] = useState('LOADING')
  const [incidents, setIncidents] = useState([])
  const [selectedIncidentId, setSelectedIncidentId] = useState(null)
  const timeRange = selectedTime === 'Last 7 Days' ? '7d' : selectedTime === 'Last 30 Days' ? '30d' : selectedTime === 'Last 90 Days' ? '90d' : '24h'

  const load = useCallback(async () => {
    setState('LOADING')
    try {
      const response = await api.getIncidents({ timeRange, limit: 100 })
      if (!Array.isArray(response?.data) || !response.tenant_id || response.tenant_id !== currentUser?.tenant_id || response.data.some(incident => incident.tenant_id !== response.tenant_id)) {
        const error = new Error('The incidents response tenant did not match the authenticated session.')
        error.status = 403
        throw error
      }
      setIncidents(response.data)
      setState(response.data.length ? 'SUCCESS' : 'EMPTY')
    } catch (error) {
      setState(requestState(error))
    }
  }, [currentUser?.tenant_id, timeRange])

  useEffect(() => { load() }, [load])

  return (
    <PageShell
      section="Command Center"
      title="Incident Timeline"
      subtitle="Choose a persisted incident to inspect its backend timeline."
      selectedTime={selectedTime}
      onRefresh={load}
    >
      {state === 'LOADING' && <p className="py-12 text-center text-xs text-slate-400">Loading incidents...</p>}
      {state !== 'LOADING' && state !== 'SUCCESS' && state !== 'EMPTY' && <CapabilityState state={state} onRetry={load} />}
      {state === 'EMPTY' && <CapabilityState state="EMPTY" />}
      {state === 'SUCCESS' && (
        <div className="overflow-x-auto rounded-lg border border-white/[0.08]">
          <table className="w-full text-left">
            <thead className="border-b border-white/[0.08] text-[10px] uppercase tracking-wider text-slate-500">
              <tr>{['Incident', 'Detection rule', 'Severity', 'Status', 'Created', 'Updated'].map(label => <th key={label} className="px-3 py-2">{label}</th>)}</tr>
            </thead>
            <tbody>
              {incidents.map(incident => (
                <tr key={incident.incident_id} onClick={() => setSelectedIncidentId(incident.incident_id)} className="cursor-pointer border-b border-white/[0.06] text-xs hover:bg-white/[0.03]">
                  <td className="px-3 py-3 font-mono text-cyan-300">{incident.incident_id}</td>
                  <td className="px-3 py-3 text-slate-200">{incident.correlation_rule?.name || incident.correlation_rule?.id || 'Not provided'}</td>
                  <td className="px-3 py-3 text-slate-300">{incident.severity || 'Not provided'}</td>
                  <td className="px-3 py-3 text-slate-400">{incident.status || 'Not provided'}</td>
                  <td className="px-3 py-3 text-slate-400">{incident.created_at || 'Not provided'}</td>
                  <td className="px-3 py-3 text-slate-400">{incident.updated_at || 'Not provided'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selectedIncidentId && <IncidentDetailsModal
        incidentId={selectedIncidentId}
        tenantId={currentUser?.tenant_id}
        canUpdateStatus={currentUser?.permissions?.includes('incidents:write') || currentUser?.permissions?.includes('incidents:update')}
        onClose={() => setSelectedIncidentId(null)}
        onUpdated={load}
      />}
    </PageShell>
  )
}
