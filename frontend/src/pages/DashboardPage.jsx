import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  Brain,
  ClipboardPlus,
  Database,
  HeartPulse,
  Loader2,
  ScanLine,
  Siren,
  Stethoscope,
  Users,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import api from '../api'
import {
  FormatBadge,
  ModalityBadge,
  ReviewBadge,
  RiskBadge,
  TriageBadge,
} from '../components/Badges'
import { MedicalReportIllustration, ScannerMachineIllustration } from '../components/MedicalArtwork'

const PIE_COLORS = ['#0284c7', '#38bdf8', '#7dd3fc', '#0369a1', '#0ea5e9']

export default function DashboardPage() {
  const [stats, setStats] = useState(null)
  const [health, setHealth] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.get('/stats'), api.get('/health')])
      .then(([sRes, hRes]) => {
        setStats(sRes.data)
        setHealth(hRes.data)
      })
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="empty-state">
        <Loader2 size={28} className="spin" style={{ color: 'var(--brand)' }} />
        <p>Preparing clinical dashboard…</p>
      </div>
    )
  }

  const findingData = Object.entries(stats?.finding_distribution || {}).map(([name, count]) => ({
    name,
    count,
  }))
  const modelData = Object.entries(stats?.model_distribution || {}).map(([name, value]) => ({
    name,
    value,
  }))
  const caps = health?.capabilities || {}

  return (
    <div>
      {/* Welcome Doctor Hero with Custom Medical Scanner Illustration */}
      <section className="doctor-hero">
        <div className="doctor-hero-left">
          <div className="hero-eyebrow">
            <Stethoscope size={13} />
            {stats?.hospital_name || 'MedVision Medical Center'}
          </div>
          <h1 className="hero-title">Welcome to Your AI Radiology Workstation</h1>
          <p className="hero-desc">
            Analyze Chest X-Rays and Brain MRIs with deep learning, inspect Grad-CAM++ attention
            maps, track uncertainty warnings, and sign off printable PDF &amp; HL7 FHIR reports.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/diagnose" className="btn btn-primary">
              <ScanLine size={16} /> Start New Scan
            </Link>
            <Link to="/patients" className="btn btn-secondary">
              <Users size={16} /> Patient Registry
            </Link>
            <Link to="/studies" className="btn btn-secondary">
              <ClipboardPlus size={16} /> Reports Archive
            </Link>
          </div>
        </div>
        <div className="hero-art">
          <ScannerMachineIllustration width={205} height={135} />
        </div>
      </section>

      {/* Capability Strip */}
      <div className="cap-strip" style={{ marginBottom: 18 }}>
        <span className="cap-pill">
          <Database size={13} color="#0284c7" />
          DB: <strong className="mono">{(health?.database_backend || 'sqlite').toUpperCase()}</strong>
        </span>
        <span className="cap-pill">
          <span className={`dot ${caps.torchxrayvision ? 'dot-on' : 'dot-off'}`} />
          Clinical CXR
        </span>
        <span className="cap-pill">
          <span className={`dot ${caps.multi_modality_mri ? 'dot-on' : 'dot-off'}`} />
          Brain MRI
        </span>
        <span className="cap-pill">
          <span className={`dot ${caps.grad_cam_plus_plus ? 'dot-on' : 'dot-off'}`} />
          Grad-CAM++ / LayerCAM
        </span>
        <span className="cap-pill">
          <span className={`dot ${caps.uncertainty_tta ? 'dot-on' : 'dot-off'}`} />
          Uncertainty QA
        </span>
        <span className="cap-pill">
          <span className={`dot ${caps.fhir_r4_export ? 'dot-on' : 'dot-off'}`} />
          FHIR R4 &amp; PDF
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid-4" style={{ marginBottom: 20 }}>
        <div className="card stat-card card-sky">
          <div className="stat-top">
            <span className="stat-label">Total Medical Scans</span>
            <div className="stat-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}>
              <ScanLine size={19} />
            </div>
          </div>
          <div className="stat-value">{stats?.total_studies ?? 0}</div>
          <div className="stat-meta">
            {stats?.cxr_count ?? 0} X-Ray • {stats?.mri_count ?? 0} MRI • {stats?.dicom_count ?? 0} DICOM
          </div>
        </div>

        <div className="card stat-card card-sky">
          <div className="stat-top">
            <span className="stat-label">STAT / Emergent Alerts</span>
            <div className="stat-icon" style={{ background: '#fee2e2', color: '#dc2626', borderColor: '#fecaca' }}>
              <Siren size={19} />
            </div>
          </div>
          <div className="stat-value">{stats?.emergent_count ?? 0}</div>
          <div className="stat-meta">{stats?.mandatory_review_count ?? 0} need mandatory review</div>
        </div>

        <div className="card stat-card card-sky">
          <div className="stat-top">
            <span className="stat-label">Registered Patients</span>
            <div className="stat-icon" style={{ background: '#e0f2fe', color: '#0369a1' }}>
              <Users size={19} />
            </div>
          </div>
          <div className="stat-value">{stats?.total_patients ?? 0}</div>
          <div className="stat-meta">{stats?.confirmed_reviews ?? 0} confirmed doctor reports</div>
        </div>

        <div className="card stat-card card-sky">
          <div className="stat-top">
            <span className="stat-label">Avg Analysis Time</span>
            <div className="stat-icon" style={{ background: '#e0f2fe', color: '#0ea5e9' }}>
              <HeartPulse size={19} />
            </div>
          </div>
          <div className="stat-value">
            {stats?.avg_inference_ms ? `${Math.round(stats.avg_inference_ms)} ms` : '—'}
          </div>
          <div className="stat-meta">Includes TTA uncertainty &amp; XAI heatmap</div>
        </div>
      </div>

      {/* Emergency Worklist Triage */}
      {stats?.urgent_worklist?.length > 0 && (
        <div className="card" style={{ marginBottom: 20, borderLeft: '4px solid #0284c7' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 className="card-title" style={{ margin: 0 }}>
              <Activity size={17} color="#0284c7" /> Priority Triage Worklist (Unconfirmed)
            </h3>
            <Link to="/studies?sort=triage" className="btn btn-secondary btn-sm">
              Open Full Queue <ArrowRight size={13} />
            </Link>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Priority</th>
                  <th>Scan</th>
                  <th>Patient</th>
                  <th>Modality</th>
                  <th>Primary Finding</th>
                  <th>Uncertainty</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {stats.urgent_worklist.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <TriageBadge priority={s.triage_priority} isEmergent={s.is_emergent} />
                    </td>
                    <td>
                      <img src={s.overlay_url || s.image_url} alt="" className="thumb" />
                    </td>
                    <td>{s.patient_name || <span style={{ color: '#94a3b8' }}>Unassigned</span>}</td>
                    <td>
                      <ModalityBadge modality={s.modality} />
                    </td>
                    <td>
                      <strong>{s.primary_prediction}</strong>{' '}
                      <span className="mono" style={{ fontSize: 12, color: '#0369a1' }}>
                        {s.confidence_score.toFixed(1)}%
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      ±{s.uncertainty_score.toFixed(1)}%
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <Link to={`/studies/${s.id}`} className="btn btn-primary btn-sm">
                        Review Case
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid-2" style={{ marginBottom: 20 }}>
        <div className="card">
          <h3 className="card-title">
            <Stethoscope size={16} color="#0284c7" /> Detected Conditions Distribution
          </h3>
          {findingData.length > 0 ? (
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={findingData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e0f2fe" />
                  <XAxis dataKey="name" tick={{ fontSize: 11.5, fill: '#3b5f80' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11.5, fill: '#3b5f80' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0284c7" radius={[7, 7, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="empty-state" style={{ padding: '26px 16px' }}>
              <MedicalReportIllustration width={96} height={76} />
              <div style={{ marginTop: 6 }}>Run your first scan to populate diagnostic charts.</div>
            </div>
          )}
        </div>

        <div className="card">
          <h3 className="card-title">
            <Brain size={16} color="#0284c7" /> Imaging Model Usage
          </h3>
          {modelData.length > 0 ? (
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={modelData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {modelData.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="empty-state" style={{ padding: '48px 16px' }}>
              No AI model inferences logged yet.
            </div>
          )}
        </div>
      </div>

      {/* Recent Studies */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 className="card-title" style={{ margin: 0 }}>
            <ClipboardPlus size={16} color="#0284c7" /> Recent Diagnostic Reports
          </h3>
          <Link to="/studies" className="btn btn-secondary btn-sm">
            View All <ArrowRight size={13} />
          </Link>
        </div>

        {stats?.recent_studies?.length > 0 ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Scan</th>
                  <th>Study UID</th>
                  <th>Patient</th>
                  <th>Modality</th>
                  <th>Format</th>
                  <th>Finding</th>
                  <th>Risk</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {stats.recent_studies.map((study) => (
                  <tr key={study.id}>
                    <td>
                      <img src={study.overlay_url || study.image_url} alt="" className="thumb" />
                    </td>
                    <td className="mono" style={{ fontSize: 12.2, fontWeight: 600 }}>
                      {study.study_uid}
                    </td>
                    <td>{study.patient_name || <span style={{ color: '#94a3b8' }}>Unassigned</span>}</td>
                    <td>
                      <ModalityBadge modality={study.modality} />
                    </td>
                    <td>
                      <FormatBadge format={study.file_format} />
                    </td>
                    <td>
                      <strong>{study.primary_prediction}</strong>{' '}
                      <span className="mono" style={{ fontSize: 12, color: '#0369a1' }}>
                        {study.confidence_score.toFixed(1)}%
                      </span>
                    </td>
                    <td>
                      <RiskBadge level={study.risk_level} />
                    </td>
                    <td>
                      <ReviewBadge status={study.review_status} />
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <Link to={`/studies/${study.id}`} className="btn btn-secondary btn-sm">
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <p style={{ margin: '0 0 12px' }}>No scans analyzed yet.</p>
            <Link to="/diagnose" className="btn btn-primary btn-sm">
              <ScanLine size={14} /> Upload First X-Ray or MRI
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
