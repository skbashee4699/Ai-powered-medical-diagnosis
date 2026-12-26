import { useEffect, useState } from 'react'
import { Loader2, Plus, Trash2, Users } from 'lucide-react'
import api from '../api'

export default function PatientsPage() {
  const [patients, setPatients] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    mrn: '',
    full_name: '',
    age: '',
    sex: 'Male',
    blood_group: 'O+',
    clinical_notes: '',
  })

  const loadPatients = () => {
    setLoading(true)
    api
      .get('/patients')
      .then((res) => setPatients(res.data))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadPatients()
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    try {
      await api.post('/patients', {
        mrn: form.mrn,
        full_name: form.full_name,
        age: form.age ? Number(form.age) : null,
        sex: form.sex || null,
        blood_group: form.blood_group || null,
        clinical_notes: form.clinical_notes || null,
      })
      setShowModal(false)
      setForm({ mrn: '', full_name: '', age: '', sex: 'Male', blood_group: 'O+', clinical_notes: '' })
      loadPatients()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to register patient.')
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this patient record and all associated scans?')) return
    await api.delete(`/patients/${id}`)
    loadPatients()
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <Users size={24} color="#0284c7" />
            Patient Records Registry
          </h1>
          <p className="page-subtitle">
            Maintain patient demographics, blood groups, clinical history, and linked imaging scans.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          <Plus size={16} /> Register Patient
        </button>
      </div>

      <div className="card">
        {loading ? (
          <div className="empty-state">
            <Loader2 size={24} className="spin" style={{ color: 'var(--brand)' }} />
          </div>
        ) : patients.length > 0 ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>MRN</th>
                  <th>Patient Name</th>
                  <th>Age / Sex</th>
                  <th>Blood Group</th>
                  <th>Scans</th>
                  <th>Clinical Notes</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {patients.map((p) => (
                  <tr key={p.id}>
                    <td className="mono" style={{ fontWeight: 600, color: '#0369a1' }}>{p.mrn}</td>
                    <td style={{ fontWeight: 600 }}>{p.full_name}</td>
                    <td>{p.age ?? '—'} yrs / {p.sex || '—'}</td>
                    <td>
                      {p.blood_group ? (
                        <span className="badge badge-sky mono">{p.blood_group}</span>
                      ) : '—'}
                    </td>
                    <td>
                      <span className="badge badge-brand mono">{p.study_count}</span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', maxWidth: 320 }}>
                      {p.clinical_notes || '—'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="btn btn-danger btn-sm" onClick={() => handleDelete(p.id)} title="Delete patient">
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <Users size={30} style={{ color: '#7dd3fc', marginBottom: 8 }} />
            <p style={{ margin: '0 0 12px' }}>No patients registered yet.</p>
            <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>
              Add First Patient
            </button>
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 14px', fontSize: 18, color: '#0c3559' }}>Register New Patient</h3>
            {error && <div className="alert alert-error" style={{ marginBottom: 12 }}>{error}</div>}
            <form onSubmit={handleSubmit}>
              <div className="field">
                <label>MRN (Medical Record Number)</label>
                <input className="input mono" required placeholder="MRN-10001" value={form.mrn} onChange={(e) => setForm({ ...form, mrn: e.target.value })} />
              </div>
              <div className="field">
                <label>Patient Full Name</label>
                <input className="input" required placeholder="Ananya Rao" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
              </div>
              <div className="grid-3" style={{ gap: 10 }}>
                <div className="field">
                  <label>Age</label>
                  <input className="input" type="number" min="0" max="130" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} />
                </div>
                <div className="field">
                  <label>Sex</label>
                  <select className="select" value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value })}>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="field">
                  <label>Blood</label>
                  <select className="select" value={form.blood_group} onChange={(e) => setForm({ ...form, blood_group: e.target.value })}>
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label>Clinical Notes</label>
                <textarea className="textarea" placeholder="Symptoms, presenting complaints, medications..." value={form.clinical_notes} onChange={(e) => setForm({ ...form, clinical_notes: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Patient</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
