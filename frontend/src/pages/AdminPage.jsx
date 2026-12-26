import { useEffect, useState } from 'react'
import {
  ClipboardList,
  Database,
  Loader2,
  Save,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react'
import api from '../api'

export default function AdminPage() {
  const [tab, setTab] = useState('users')
  const [overview, setOverview] = useState(null)
  const [users, setUsers] = useState([])
  const [settings, setSettings] = useState(null)
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const loadAll = () => {
    setLoading(true)
    Promise.all([
      api.get('/admin/overview'),
      api.get('/admin/users'),
      api.get('/admin/settings'),
      api.get('/admin/audit-logs?limit=100'),
    ])
      .then(([oRes, uRes, sRes, lRes]) => {
        setOverview(oRes.data)
        setUsers(uRes.data)
        setSettings(sRes.data)
        setLogs(lRes.data)
      })
      .catch((err) => setError(err.response?.data?.detail || 'Admin access required.'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadAll()
  }, [])

  const handleUserChange = async (userId, patch) => {
    setMsg('')
    setError('')
    try {
      const res = await api.patch(`/admin/users/${userId}`, patch)
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.data : u)))
      setMsg(`Updated account ${res.data.email}`)
      const lRes = await api.get('/admin/audit-logs?limit=100')
      setLogs(lRes.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not update user.')
    }
  }

  const handleSaveSettings = async (e) => {
    e.preventDefault()
    setSaving(true)
    setMsg('')
    setError('')
    try {
      const res = await api.patch('/admin/settings', {
        hospital_name: settings.hospital_name,
        high_risk_threshold: Number(settings.high_risk_threshold),
        moderate_risk_threshold: Number(settings.moderate_risk_threshold),
        uncertainty_review_threshold: Number(settings.uncertainty_review_threshold),
        default_model_id: settings.default_model_id,
        default_cam_method: settings.default_cam_method,
        enable_clahe_default: settings.enable_clahe_default,
        enable_uncertainty_tta: settings.enable_uncertainty_tta,
      })
      setSettings(res.data)
      setMsg('Hospital system settings saved & logged to audit trail.')
      const lRes = await api.get('/admin/audit-logs?limit=100')
      setLogs(lRes.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save settings.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="empty-state">
        <Loader2 size={28} className="spin" style={{ color: 'var(--brand)' }} />
      </div>
    )
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <ShieldCheck size={25} color="#0284c7" />
            Hospital Admin Console
          </h1>
          <p className="page-subtitle">
            Manage doctor/staff accounts, clinical risk thresholds, default AI models, and the
            immutable security audit log.
          </p>
        </div>
      </div>

      {msg && <div className="alert alert-success" style={{ marginBottom: 14 }}>{msg}</div>}
      {error && <div className="alert alert-error" style={{ marginBottom: 14 }}>{error}</div>}

      {/* Overview KPIs */}
      <div className="grid-4" style={{ marginBottom: 18 }}>
        <div className="card stat-card card-sky">
          <div className="stat-top">
            <span className="stat-label">Clinician Accounts</span>
            <div className="stat-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}>
              <Users size={18} />
            </div>
          </div>
          <div className="stat-value">{overview?.total_users ?? 0}</div>
          <div className="stat-meta">{overview?.active_users ?? 0} active • {overview?.admin_count ?? 0} admin</div>
        </div>

        <div className="card stat-card card-sky">
          <div className="stat-top">
            <span className="stat-label">Total Studies</span>
            <div className="stat-icon" style={{ background: '#e0f2fe', color: '#0369a1' }}>
              <ClipboardList size={18} />
            </div>
          </div>
          <div className="stat-value">{overview?.total_studies ?? 0}</div>
          <div className="stat-meta">{overview?.emergent_studies ?? 0} STAT emergent flagged</div>
        </div>

        <div className="card stat-card card-sky">
          <div className="stat-top">
            <span className="stat-label">Audit Events</span>
            <div className="stat-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}>
              <ShieldCheck size={18} />
            </div>
          </div>
          <div className="stat-value">{overview?.audit_events_count ?? 0}</div>
          <div className="stat-meta">Full login, view, export &amp; edit trail</div>
        </div>

        <div className="card stat-card card-sky">
          <div className="stat-top">
            <span className="stat-label">Database &amp; Compute</span>
            <div className="stat-icon" style={{ background: '#e0f2fe', color: '#0ea5e9' }}>
              <Database size={18} />
            </div>
          </div>
          <div className="stat-value mono" style={{ fontSize: 22 }}>
            {(overview?.db_backend || 'sqlite').toUpperCase()}
          </div>
          <div className="stat-meta">Device: {(overview?.device || 'cpu').toUpperCase()}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="viewer-tabs" style={{ marginBottom: 16 }}>
        <button className={`tab-btn ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>
          <Users size={13} style={{ verticalAlign: -2, marginRight: 5 }} /> User &amp; Role Management
        </button>
        <button className={`tab-btn ${tab === 'settings' ? 'active' : ''}`} onClick={() => setTab('settings')}>
          <Settings size={13} style={{ verticalAlign: -2, marginRight: 5 }} /> Clinical Thresholds &amp; Model Config
        </button>
        <button className={`tab-btn ${tab === 'audit' ? 'active' : ''}`} onClick={() => setTab('audit')}>
          <ClipboardList size={13} style={{ verticalAlign: -2, marginRight: 5 }} /> Security Audit Log
        </button>
      </div>

      {tab === 'users' && (
        <div className="card">
          <h3 className="card-title">Doctor &amp; Staff Accounts</h3>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Department</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 600 }}>{u.full_name}</td>
                    <td className="mono" style={{ fontSize: 12.2 }}>{u.email}</td>
                    <td>{u.department || '—'}</td>
                    <td>
                      <select
                        className="select"
                        style={{ width: 145, padding: '5px 8px' }}
                        value={u.role}
                        onChange={(e) => handleUserChange(u.id, { role: e.target.value })}
                      >
                        <option value="admin">Admin</option>
                        <option value="radiologist">Radiologist</option>
                        <option value="physician">Physician</option>
                        <option value="researcher">Researcher</option>
                      </select>
                    </td>
                    <td>
                      <span className={u.is_active ? 'badge badge-ok' : 'badge badge-high'}>
                        {u.is_active ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td>
                      <button
                        className={`btn btn-sm ${u.is_active ? 'btn-danger' : 'btn-secondary'}`}
                        onClick={() => handleUserChange(u.id, { is_active: !u.is_active })}
                      >
                        {u.is_active ? 'Deactivate' : 'Reactivate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'settings' && settings && (
        <form onSubmit={handleSaveSettings} className="card">
          <h3 className="card-title">System Settings &amp; Risk Thresholds</h3>
          <div className="grid-2">
            <div className="field">
              <label>Hospital / Clinic Name (shown on PDF &amp; FHIR)</label>
              <input
                className="input"
                value={settings.hospital_name}
                onChange={(e) => setSettings({ ...settings, hospital_name: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Default Explainability Method</label>
              <select
                className="select"
                value={settings.default_cam_method}
                onChange={(e) => setSettings({ ...settings, default_cam_method: e.target.value })}
              >
                <option value="gradcam++">Grad-CAM++</option>
                <option value="layercam">LayerCAM</option>
                <option value="gradcam">Grad-CAM</option>
              </select>
            </div>
            <div className="field">
              <label>High-Risk Threshold (%)</label>
              <input
                className="input mono"
                type="number"
                min="30"
                max="99"
                step="1"
                value={settings.high_risk_threshold}
                onChange={(e) => setSettings({ ...settings, high_risk_threshold: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Moderate-Risk Threshold (%)</label>
              <input
                className="input mono"
                type="number"
                min="10"
                max="90"
                step="1"
                value={settings.moderate_risk_threshold}
                onChange={(e) => setSettings({ ...settings, moderate_risk_threshold: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Uncertainty Mandatory-Review Threshold (±%)</label>
              <input
                className="input mono"
                type="number"
                min="1"
                max="50"
                step="0.5"
                value={settings.uncertainty_review_threshold}
                onChange={(e) =>
                  setSettings({ ...settings, uncertainty_review_threshold: e.target.value })
                }
              />
            </div>
            <div className="field">
              <label>Default AI Model</label>
              <select
                className="select"
                value={settings.default_model_id}
                onChange={(e) => setSettings({ ...settings, default_model_id: e.target.value })}
              >
                <option value="densenet121_cxr">DenseNet121 (Clinical CXR)</option>
                <option value="resnet50_cxr">ResNet50 (Clinical CXR)</option>
                <option value="efficientnet_b0">EfficientNet-B0 (CXR Transfer)</option>
                <option value="monai_densenet121">MONAI DenseNet121</option>
                <option value="brain_mri_resnet50">Brain MRI ResNet50</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 18, margin: '8px 0 18px', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={settings.enable_clahe_default}
                onChange={(e) => setSettings({ ...settings, enable_clahe_default: e.target.checked })}
              />
              Enable OpenCV CLAHE by default
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={settings.enable_uncertainty_tta}
                onChange={(e) => setSettings({ ...settings, enable_uncertainty_tta: e.target.checked })}
              />
              Enable TTA Uncertainty Quantification by default
            </label>
          </div>

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
            Save System Configuration
          </button>
        </form>
      )}

      {tab === 'audit' && (
        <div className="card">
          <h3 className="card-title">Immutable Security &amp; Clinical Audit Trail</h3>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Actor</th>
                  <th>Role</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="mono" style={{ fontSize: 11.8, whiteSpace: 'nowrap' }}>
                      {new Date(entry.created_at).toLocaleString()}
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>{entry.actor_email}</td>
                    <td>
                      <span className="badge badge-sky">{entry.actor_role}</span>
                    </td>
                    <td>
                      <span className="badge badge-brand mono">{entry.action}</span>
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {entry.target_type}:{entry.target_id || '—'}
                    </td>
                    <td style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {entry.details || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
