import { useCallback, useEffect, useState } from 'react'
import PageShell from '../components/PageShell'
import CapabilityState from '../components/CapabilityState'
import api from '../api/client'
import { normalizeIncidents } from '../adapters/incidentAdapter'
import { pageFromResponse, requestState } from '../adapters/responseAdapter'
import IncidentDetailsModal from '../components/IncidentDetailsModal'
import { useThreatOps } from '../components/ClientShell'

export default function Incidents({ selectedTime = 'Last 24 Hours' }) {
  const { currentUser } = useThreatOps()
  const [state, setState] = useState('LOADING')
  const [incidents, setIncidents] = useState([])
  const [count, setCount] = useState(0)
  const [tenantId, setTenantId] = useState(null)
  const [selectedIncidentId, setSelectedIncidentId] = useState(null)
  const load = useCallback(async () => {
    setState('LOADING')
    try {
      const ranges = { 'Last 24 Hours': '24h', 'Last 7 Days': '7d', 'Last 30 Days': '30d', 'Last 90 Days': '90d' }
      const response = await api.getIncidents({ timeRange: ranges[selectedTime] || '24h', limit: 100 })
      if (!response.tenant_id || response.tenant_id !== currentUser?.tenant_id) {
        const error = new Error('The incidents response tenant did not match the authenticated session.')
        error.status = 403
        throw error
      }
      if (!Array.isArray(response.data) || response.data.some(record => record.tenant_id !== response.tenant_id)) {
        const error = new Error('The incidents response contained invalid or cross-tenant records.')
        error.status = 403
        throw error
      }
      const page = pageFromResponse(response)
      const normalized = normalizeIncidents({ data: page.items })
      setIncidents(normalized)
      setTenantId(response.tenant_id)
      setCount(page.count)
      setState(page.items.length ? 'SUCCESS' : 'EMPTY')
    } catch (error) {
      setState(requestState(error))
    }
  }, [selectedTime, currentUser?.tenant_id])

  useEffect(() => { load() }, [load])

  return (
    <PageShell section="ThreatOps" title="Incidents" subtitle="Tenant-scoped incidents from the CycloSec backend." selectedTime={selectedTime} onRefresh={load}>
      {tenantId && <p className="text-[10px] text-slate-500">Authenticated tenant: <span className="font-mono">{tenantId}</span></p>}
      {state === 'LOADING' && <div className="py-12 text-center text-xs text-slate-400">Loading incidents...</div>}
      {state !== 'LOADING' && state !== 'SUCCESS' && state !== 'EMPTY' && <CapabilityState state={state} onRetry={load} />}
      {state === 'EMPTY' && <CapabilityState state="EMPTY" />}
      {(state === 'SUCCESS' || state === 'EMPTY') && incidents.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-white/[0.08]">
          <div className="border-b border-white/[0.08] px-3 py-2 text-xs text-slate-400">{count} incident records available</div>
          <table className="w-full text-left">
            <thead className="border-b border-white/[0.08] text-[10px] uppercase tracking-wider text-slate-500">
              <tr>{['Incident', 'Detection rule', 'Category', 'Severity', 'Status', 'Findings', 'Events', 'Updated'].map(label => <th key={label} className="px-3 py-2">{label}</th>)}</tr>
            </thead>
            <tbody>{incidents.map(incident => (
              <tr key={incident.id} className="cursor-pointer border-b border-white/[0.06] text-xs hover:bg-white/[0.03]" onClick={() => setSelectedIncidentId(incident.id)}>
                <td className="px-3 py-3 font-mono text-cyan-300">{incident.id}</td>
                <td className="px-3 py-3 text-slate-200">{incident.attackLabel}</td>
                <td className="px-3 py-3 text-slate-400">{incident.attackCategory}</td>
                <td className="px-3 py-3 text-slate-300">{incident.severity}</td>
                <td className="px-3 py-3 text-slate-400">{incident.status || 'Not provided'}</td>
                <td className="px-3 py-3 text-slate-400">{incident.findingCount}</td>
                <td className="px-3 py-3 text-slate-400">{incident.eventCount}</td>
                <td className="px-3 py-3 text-slate-400">{incident.updatedAt || incident.timestamp || 'Not provided'}</td>
              </tr>
            ))}</tbody>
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
