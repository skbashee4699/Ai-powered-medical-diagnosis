import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Download, FileCode2, FolderClock, Loader2, ScanLine, Search } from 'lucide-react'
import api, { downloadFhirBundle, downloadPdfReport } from '../api'
import {
  FormatBadge,
  ModalityBadge,
  ReviewBadge,
  RiskBadge,
  TriageBadge,
} from '../components/Badges'

export default function HistoryPage() {
  const [searchParams] = useSearchParams()
  const [studies, setStudies] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [riskFilter, setRiskFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [modalityFilter, setModalityFilter] = useState('')
  const [sortBy, setSortBy] = useState(searchParams.get('sort') || 'recent')

  const loadStudies = () => {
    setLoading(true)
    const params = { sort: sortBy }
    if (search.trim()) params.search = search.trim()
    if (riskFilter) params.risk_level = riskFilter
    if (statusFilter) params.review_status = statusFilter
    if (modalityFilter) params.modality = modalityFilter

    api
      .get('/studies', { params })
      .then((res) => setStudies(res.data))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadStudies()
  }, [riskFilter, statusFilter, modalityFilter, sortBy])

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <FolderClock size={24} color="#0284c7" />
            Reports &amp; Scan History
          </h1>
          <p className="page-subtitle">
            Search past scans, switch to Emergency Triage Queue, and download PDF or FHIR R4 reports.
          </p>
        </div>
        <Link to="/diagnose" className="btn btn-primary">
          <ScanLine size={16} /> Analyze New Scan
        </Link>
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            loadStudies()
          }}
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}
        >
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 11,
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#64829e',
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: 34 }}
              placeholder="Search UID, patient, MRN, or condition…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="select" style={{ width: 155 }} value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="recent">Sort: Most Recent</option>
            <option value="triage">Sort: Triage Priority</option>
          </select>
          <select className="select" style={{ width: 145 }} value={modalityFilter} onChange={(e) => setModalityFilter(e.target.value)}>
            <option value="">All Modalities</option>
            <option value="chest_xray">Chest X-Ray</option>
            <option value="brain_mri">Brain MRI</option>
          </select>
          <select className="select" style={{ width: 145 }} value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)}>
            <option value="">All Risks</option>
            <option value="High">High Risk</option>
            <option value="Moderate">Moderate Risk</option>
            <option value="Low">Low Risk</option>
          </select>
          <select className="select" style={{ width: 155 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="flagged">Flagged</option>
          </select>
          <button type="submit" className="btn btn-secondary">Search</button>
        </form>
      </div>

      <div className="card">
        {loading ? (
          <div className="empty-state">
            <Loader2 size={24} className="spin" style={{ color: 'var(--brand)' }} />
          </div>
        ) : studies.length > 0 ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Priority</th>
                  <th>Preview</th>
                  <th>Study UID</th>
                  <th>Patient</th>
                  <th>Modality</th>
                  <th>Format</th>
                  <th>Finding</th>
                  <th>Risk</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {studies.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <TriageBadge priority={s.triage_priority} isEmergent={s.is_emergent} />
                    </td>
                    <td>
                      <img src={s.overlay_url || s.image_url} alt="" className="thumb" />
                    </td>
                    <td className="mono" style={{ fontSize: 12.2, fontWeight: 600 }}>{s.study_uid}</td>
                    <td>
                      {s.patient_name ? (
                        <>
                          <div style={{ fontWeight: 600 }}>{s.patient_name}</div>
                          <div className="mono" style={{ fontSize: 11, color: '#64829e' }}>{s.patient_mrn}</div>
                        </>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>Unassigned</span>
                      )}
                    </td>
                    <td><ModalityBadge modality={s.modality} /></td>
                    <td><FormatBadge format={s.file_format} /></td>
                    <td>
                      <strong>{s.primary_prediction}</strong>
                      <div className="mono" style={{ fontSize: 11.2, color: '#0369a1' }}>
                        {s.confidence_score.toFixed(1)}% (±{s.uncertainty_score.toFixed(1)}%)
                      </div>
                    </td>
                    <td><RiskBadge level={s.risk_level} /></td>
                    <td><ReviewBadge status={s.review_status} /></td>
                    <td>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <Link to={`/studies/${s.id}`} className="btn btn-secondary btn-sm">Inspect</Link>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => downloadPdfReport(s.id, s.study_uid)}
                          title="Download PDF"
                        >
                          <Download size={13} />
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => downloadFhirBundle(s.id, s.study_uid)}
                          title="Export FHIR R4 JSON"
                        >
                          <FileCode2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">No studies match the selected filters.</div>
        )}
      </div>
    </div>
  )
}
