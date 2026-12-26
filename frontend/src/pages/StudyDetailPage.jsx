import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardPlus,
  Download,
  FileCode2,
  GitCompare,
  Loader2,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import api, { downloadFhirBundle, downloadPdfReport } from '../api'
import {
  FormatBadge,
  ModalityBadge,
  QualityBadge,
  ReviewBadge,
  RiskBadge,
  TriageBadge,
} from '../components/Badges'

export default function StudyDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [study, setStudy] = useState(null)
  const [priors, setPriors] = useState([])
  const [selectedPriorId, setSelectedPriorId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState('blend')
  const [blendOpacity, setBlendOpacity] = useState(0.55)
  const [reviewStatus, setReviewStatus] = useState('pending')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState('')
  const [downloadingPdf, setDownloadingPdf] = useState(false)
  const [downloadingFhir, setDownloadingFhir] = useState(false)

  useEffect(() => {
    setLoading(true)
    Promise.all([api.get(`/studies/${id}`), api.get(`/studies/${id}/priors`)])
      .then(([sRes, pRes]) => {
        setStudy(sRes.data)
        setReviewStatus(sRes.data.review_status)
        setNotes(sRes.data.clinician_notes || '')
        setPriors(pRes.data || [])
        if (pRes.data?.length > 0) setSelectedPriorId(pRes.data[0].study.id)
      })
      .finally(() => setLoading(false))
  }, [id])

  const handleSaveReview = async () => {
    setSaving(true)
    setSaveMsg('')
    try {
      const res = await api.patch(`/studies/${id}/review`, {
        review_status: reviewStatus,
        clinician_notes: notes,
      })
      setStudy(res.data)
      setSaveMsg('Doctor review saved & PDF report refreshed.')
    } finally {
      setSaving(false)
    }
  }

  const handleDownloadPdf = async () => {
    if (!study) return
    setDownloadingPdf(true)
    try {
      await downloadPdfReport(study.id, study.study_uid)
    } finally {
      setDownloadingPdf(false)
    }
  }

  const handleDownloadFhir = async () => {
    if (!study) return
    setDownloadingFhir(true)
    try {
      await downloadFhirBundle(study.id, study.study_uid)
    } finally {
      setDownloadingFhir(false)
    }
  }

  const handleDelete = async () => {
    if (!window.confirm('Delete this study and its generated heatmaps/report permanently?')) return
    await api.delete(`/studies/${id}`)
    navigate('/studies')
  }

  if (loading) {
    return (
      <div className="empty-state">
        <Loader2 size={28} className="spin" style={{ color: 'var(--brand)' }} />
        <p>Loading diagnostic report &amp; heatmaps…</p>
      </div>
    )
  }

  if (!study) {
    return (
      <div className="card empty-state">
        <p>Study not found.</p>
        <Link to="/studies" className="btn btn-secondary">Back to History</Link>
      </div>
    )
  }

  const probData = Object.entries(study.probabilities || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, score]) => ({ name, score }))

  const activePrior = priors.find((p) => p.study.id === selectedPriorId) || null
  const dicomEntries = Object.entries(study.dicom_metadata || {})
  const prepEntries = Object.entries(study.preprocessing_info || {})
  const qaWarnings = study.quality_metrics?.warnings || []

  return (
    <div>
      <div className="page-header">
        <div>
          <Link
            to="/studies"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              color: 'var(--brand)',
              fontWeight: 600,
              textDecoration: 'none',
              marginBottom: 8,
            }}
          >
            <ArrowLeft size={14} /> Back to Reports &amp; History
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h1 className="page-title mono" style={{ fontSize: 22, margin: 0 }}>
              {study.study_uid}
            </h1>
            <TriageBadge priority={study.triage_priority} isEmergent={study.is_emergent} />
            <ModalityBadge modality={study.modality} />
            <FormatBadge format={study.file_format} />
            <RiskBadge level={study.risk_level} />
            <QualityBadge label={study.image_quality_label} score={study.image_quality_score} />
            <ReviewBadge status={study.review_status} />
          </div>
          <p className="page-subtitle" style={{ marginTop: 6 }}>
            {study.patient_name ? (
              <>
                Patient: <strong>{study.patient_name}</strong> ({study.patient_mrn}) •{' '}
              </>
            ) : null}
            Model: <strong>{study.model_name}</strong> • XAI:{' '}
            <strong className="mono">{study.cam_method.toUpperCase()}</strong> • Latency:{' '}
            <span className="mono">{study.inference_time_ms.toFixed(0)} ms</span>
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={handleDownloadPdf} disabled={downloadingPdf}>
            {downloadingPdf ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
            PDF Report
          </button>
          <button className="btn btn-secondary" onClick={handleDownloadFhir} disabled={downloadingFhir}>
            {downloadingFhir ? <Loader2 size={15} className="spin" /> : <FileCode2 size={15} />}
            FHIR R4 JSON
          </button>
          <button className="btn btn-danger" onClick={handleDelete} title="Delete study">
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {/* Mandatory Human Review Safety Flag */}
      {study.needs_mandatory_review && (
        <div className="alert alert-warning" style={{ marginBottom: 16 }}>
          <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Mandatory Doctor Review Flagged:</strong>{' '}
            {study.is_emergent
              ? 'Emergent finding detected — prioritize specialist verification. '
              : ''}
            Model uncertainty is <strong className="mono">±{study.uncertainty_score.toFixed(1)}%</strong>
            {qaWarnings.length > 0 ? ` • Image QA notes: ${qaWarnings.join(', ')}` : ''}.
          </div>
        </div>
      )}

      {/* Primary Finding Card */}
      <div
        className="card card-sky"
        style={{
          marginBottom: 20,
          borderLeft: `4px solid ${
            study.risk_level === 'High'
              ? '#dc2626'
              : study.risk_level === 'Moderate'
              ? '#d97706'
              : '#0284c7'
          }`,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginBottom: 8 }}>
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#0369a1', textTransform: 'uppercase' }}>
              Primary AI Finding (Target: {study.target_finding})
            </div>
            <div style={{ fontSize: 25, fontWeight: 700, color: '#0c3559' }}>
              {study.primary_prediction}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 22, alignItems: 'center' }}>
            <div style={{ textAlign: 'right' }}>
              <div className="mono" style={{ fontSize: 28, fontWeight: 700, color: '#0284c7' }}>
                {study.confidence_score.toFixed(1)}%
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Probability</div>
            </div>
            <div style={{ textAlign: 'right', paddingLeft: 18, borderLeft: '1px solid var(--border)' }}>
              <div className="mono" style={{ fontSize: 22, fontWeight: 700, color: '#3b5f80' }}>
                ±{study.uncertainty_score.toFixed(1)}%
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>TTA Uncertainty</div>
            </div>
          </div>
        </div>
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          {study.clinical_summary}
        </p>
      </div>

      {/* Viewer + Right Column */}
      <div className="grid-viewer" style={{ marginBottom: 20 }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <h3 className="card-title" style={{ margin: 0 }}>
              {study.cam_method.toUpperCase()} Explainability Viewer
            </h3>
            <div className="viewer-tabs">
              {[
                { key: 'original', label: 'Original' },
                { key: 'blend', label: 'Interactive Blend' },
                { key: 'overlay', label: 'ROI Overlay' },
                { key: 'heatmap', label: 'Heatmap' },
              ].map((t) => (
                <button
                  key={t.key}
                  className={`tab-btn ${viewMode === t.key ? 'active' : ''}`}
                  onClick={() => setViewMode(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="viewer-stage">
            {viewMode === 'original' && <img src={study.image_url} alt="Original scan" />}
            {viewMode === 'overlay' && <img src={study.overlay_url || study.image_url} alt="XAI overlay" />}
            {viewMode === 'heatmap' && <img src={study.heatmap_url || study.image_url} alt="XAI heatmap" />}
            {viewMode === 'blend' && (
              <>
                <img src={study.image_url} alt="Base scan" />
                {study.heatmap_url && (
                  <img
                    src={study.heatmap_url}
                    alt="Heatmap overlay"
                    style={{
                      position: 'absolute',
                      inset: 6,
                      width: 'calc(100% - 12px)',
                      height: 'calc(100% - 12px)',
                      opacity: blendOpacity,
                      mixBlendMode: 'screen',
                    }}
                  />
                )}
              </>
            )}
          </div>

          {viewMode === 'blend' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12, fontSize: 13 }}>
              <span style={{ fontWeight: 600, color: '#0c3559' }}>Heatmap Opacity</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={blendOpacity}
                onChange={(e) => setBlendOpacity(parseFloat(e.target.value))}
                style={{ flex: 1, accentColor: '#0284c7' }}
              />
              <span className="mono" style={{ width: 42, textAlign: 'right', color: '#0369a1' }}>
                {Math.round(blendOpacity * 100)}%
              </span>
            </div>
          )}

          {study.roi_boxes?.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#0369a1', marginBottom: 6 }}>
                HIGH-ATTENTION ROI REGIONS ({study.roi_boxes.length})
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {study.roi_boxes.map((box, idx) => (
                  <span key={idx} className="badge badge-sky mono">
                    ROI #{idx + 1} • peak {(box.peak_activation * 100).toFixed(0)}% • mean{' '}
                    {(box.mean_activation * 100).toFixed(0)}%
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gap: 18 }}>
          <div className="card">
            <h3 className="card-title">Pathology Probability Breakdown (%)</h3>
            <div style={{ width: '100%', height: 300 }}>
              <ResponsiveContainer>
                <BarChart data={probData} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e0f2fe" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64829e' }} />
                  <YAxis type="category" dataKey="name" width={122} tick={{ fontSize: 11.4, fill: '#0c3559' }} />
                  <Tooltip formatter={(val) => [`${val}%`, 'Probability']} />
                  <Bar dataKey="score" radius={[0, 6, 6, 0]}>
                    {probData.map((item) => (
                      <Cell
                        key={item.name}
                        fill={item.score >= 68 ? '#dc2626' : item.score >= 42 ? '#d97706' : '#0284c7'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card card-sky">
            <h3 className="card-title">
              <ClipboardPlus size={17} color="#0284c7" /> Doctor Review &amp; Sign-Off
            </h3>
            {saveMsg && (
              <div className="alert alert-success" style={{ marginBottom: 12 }}>
                <CheckCircle2 size={15} /> {saveMsg}
              </div>
            )}
            <div className="field">
              <label>Review Decision</label>
              <select className="select" value={reviewStatus} onChange={(e) => setReviewStatus(e.target.value)}>
                <option value="pending">Pending Review</option>
                <option value="confirmed">Confirmed Findings</option>
                <option value="flagged">Flagged for Follow-up / Escalation</option>
              </select>
            </div>
            <div className="field">
              <label>Attending Doctor Notes (embedded in PDF &amp; FHIR)</label>
              <textarea
                className="textarea"
                placeholder="Clinical correlation, comparison with prior studies, medication or follow-up CT recommendations..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <button className="btn btn-primary" style={{ width: '100%' }} onClick={handleSaveReview} disabled={saving}>
              {saving ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
              Save Review &amp; Refresh PDF
            </button>
          </div>
        </div>
      </div>

      {/* Longitudinal Prior-Study Comparison */}
      {priors.length > 0 && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <h3 className="card-title" style={{ margin: 0 }}>
              <GitCompare size={17} color="#0284c7" /> Longitudinal Prior-Study Comparison
            </h3>
            <select
              className="select"
              style={{ width: 280 }}
              value={selectedPriorId || ''}
              onChange={(e) => setSelectedPriorId(Number(e.target.value))}
            >
              {priors.map((p) => (
                <option key={p.study.id} value={p.study.id}>
                  {p.study.study_uid} — {new Date(p.study.created_at).toLocaleDateString()} ({p.study.primary_prediction})
                </option>
              ))}
            </select>
          </div>

          {activePrior && (
            <div className="grid-3" style={{ alignItems: 'start' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#64829e', marginBottom: 6 }}>
                  PRIOR ({new Date(activePrior.study.created_at).toLocaleDateString()})
                </div>
                <img
                  src={activePrior.study.overlay_url || activePrior.study.image_url}
                  alt="Prior scan"
                  style={{ width: '100%', maxHeight: 240, objectFit: 'contain', borderRadius: 10, border: '2px solid #bae6fd', background: '#0f172a' }}
                />
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#0284c7', marginBottom: 6 }}>
                  CURRENT ({new Date(study.created_at).toLocaleDateString()})
                </div>
                <img
                  src={study.overlay_url || study.image_url}
                  alt="Current scan"
                  style={{ width: '100%', maxHeight: 240, objectFit: 'contain', borderRadius: 10, border: '2px solid #0284c7', background: '#0f172a' }}
                />
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Finding</th>
                      <th>Delta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(activePrior.deltas || {}).map(([name, diff]) => (
                      <tr key={name}>
                        <td style={{ fontWeight: 600 }}>{name}</td>
                        <td className={`mono ${diff > 2 ? 'delta-pos' : diff < -2 ? 'delta-neg' : 'delta-flat'}`}>
                          {diff > 0 ? `+${diff}%` : `${diff}%`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* QA, Preprocessing & DICOM Metadata */}
      <div className="grid-2">
        <div className="card">
          <h3 className="card-title">Image Quality &amp; Preprocessing Pipeline</h3>
          {qaWarnings.length > 0 && (
            <div className="alert alert-warning" style={{ marginBottom: 12 }}>
              <AlertTriangle size={15} /> {qaWarnings.join(' • ')}
            </div>
          )}
          <div className="table-wrap">
            <table className="data-table">
              <tbody>
                <tr>
                  <td style={{ fontWeight: 600, color: '#3b5f80', width: '44%' }}>Sharpness (Laplacian)</td>
                  <td className="mono">{study.quality_metrics?.sharpness_laplacian ?? '—'}</td>
                </tr>
                <tr>
                  <td style={{ fontWeight: 600, color: '#3b5f80' }}>Brightness / Contrast</td>
                  <td className="mono">
                    {study.quality_metrics?.brightness_mean ?? '—'} / {study.quality_metrics?.contrast_std ?? '—'}
                  </td>
                </tr>
                {prepEntries.map(([k, v]) => (
                  <tr key={k}>
                    <td style={{ fontWeight: 600, color: '#3b5f80' }}>
                      {k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                    </td>
                    <td className="mono" style={{ fontSize: 12.2 }}>{String(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h3 className="card-title">DICOM Header Metadata</h3>
          {dicomEntries.length > 0 ? (
            <div className="table-wrap">
              <table className="data-table">
                <tbody>
                  {dicomEntries.map(([k, v]) => (
                    <tr key={k}>
                      <td style={{ fontWeight: 600, color: '#3b5f80', width: '44%' }}>
                        {k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      </td>
                      <td className="mono" style={{ fontSize: 12.2 }}>{String(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state" style={{ padding: '26px 12px' }}>
              Standard {study.file_format} image — upload a <span className="mono">.dcm</span> DICOM
              scan to view modality, window/level, and slice metadata tags.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
