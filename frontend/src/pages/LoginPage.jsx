import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ClipboardPlus,
  HeartPulse,
  Loader2,
  Microscope,
  Pill,
  ScanLine,
  ShieldCheck,
  Stethoscope,
  Syringe,
} from 'lucide-react'
import { useAuth } from '../AuthContext'
import { EcgPulseLine, ScannerMachineIllustration, SyringeIllustration } from '../components/MedicalArtwork'

export default function LoginPage() {
  const { login, register } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({
    email: '',
    password: '',
    full_name: '',
    role: 'radiologist',
    department: 'Thoracic Radiology',
  })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      if (mode === 'login') {
        await login(form.email, form.password)
      } else {
        await register(form)
      }
      navigate('/')
    } catch (err) {
      setError(err.response?.data?.detail || 'Authentication failed. Check your credentials.')
    } finally {
      setSubmitting(false)
    }
  }

  const fillDemo = (email, password) => {
    setMode('login')
    setError('')
    setForm((prev) => ({ ...prev, email, password }))
  }

  return (
    <div className="auth-page">
      <div className="auth-hero">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="brand-icon" style={{ width: 46, height: 46 }}>
              <Stethoscope size={24} />
            </div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', color: '#0c3559' }}>
                MedVision AI
              </div>
              <div style={{ fontSize: 12.5, color: '#0284c7', fontWeight: 600 }}>
                Hospital Radiology &amp; Diagnostic Portal
              </div>
            </div>
          </div>
          <EcgPulseLine width={120} height={24} />
        </div>

        <div style={{ maxWidth: 500, margin: '18px 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 18 }}>
            <ScannerMachineIllustration width={210} height={140} />
            <SyringeIllustration size={66} />
          </div>

          <h1 style={{ fontSize: 34, lineHeight: 1.16, letterSpacing: '-0.03em', margin: '0 0 12px', color: '#0c3559' }}>
            Modern Medical Imaging Built for Doctors.
          </h1>
          <p style={{ color: '#3b5f80', fontSize: 14.5, lineHeight: 1.6, margin: '0 0 24px' }}>
            Bright, distraction-free hospital workstation uniting X-Ray &amp; MRI scanning,
            multi-model AI diagnostics, Grad-CAM++ visual heatmaps, uncertainty safety flags,
            patient records, and instant PDF &amp; HL7 FHIR reports.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {[
              { icon: ScanLine, title: 'X-Ray & MRI Scanning', desc: 'DICOM, PNG & JPG with CLAHE' },
              { icon: Microscope, title: 'Grad-CAM++ / LayerCAM', desc: 'Highlighted lesion heatmaps' },
              { icon: HeartPulse, title: 'Emergency Triage', desc: 'STAT worklist & uncertainty QA' },
              { icon: ClipboardPlus, title: 'PDF & FHIR R4 Reports', desc: 'Doctor sign-off & audit trail' },
            ].map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'flex-start',
                  background: '#ffffff',
                  border: '1px solid #d4e8fb',
                  borderRadius: 12,
                  padding: 12,
                  boxShadow: '0 2px 8px rgba(2,132,199,0.06)',
                }}
              >
                <div className="mini-icon-tile" style={{ flexShrink: 0 }}>
                  <Icon size={16} />
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0c3559' }}>{title}</div>
                  <div style={{ fontSize: 11.5, color: '#64829e' }}>{desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 12, color: '#64829e' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Syringe size={13} color="#0284c7" /> Clinical Safety
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Pill size={13} color="#0284c7" /> Decision Support
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <ShieldCheck size={13} color="#0284c7" /> JWT Role Security
          </span>
        </div>
      </div>

      <div className="auth-panel">
        <div className="auth-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <div className="mini-icon-tile">
              <Stethoscope size={18} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', color: '#0c3559' }}>
                {mode === 'login' ? 'Doctor Sign In' : 'Register Clinician'}
              </h2>
              <div style={{ fontSize: 12.5, color: '#64829e' }}>
                {mode === 'login'
                  ? 'Access scans, patient charts, and PDF reports'
                  : 'Create a verified physician or researcher account'}
              </div>
            </div>
          </div>

          {error && (
            <div className="alert alert-error" style={{ marginBottom: 14 }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {mode === 'register' && (
              <>
                <div className="field">
                  <label>Doctor / Clinician Full Name</label>
                  <input
                    className="input"
                    required
                    placeholder="Dr. Priya Sharma"
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  />
                </div>
                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="field">
                    <label>Role</label>
                    <select
                      className="select"
                      value={form.role}
                      onChange={(e) => setForm({ ...form, role: e.target.value })}
                    >
                      <option value="radiologist">Radiologist</option>
                      <option value="physician">Physician</option>
                      <option value="researcher">ML Researcher</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Department</label>
                    <input
                      className="input"
                      placeholder="Radiology"
                      value={form.department}
                      onChange={(e) => setForm({ ...form, department: e.target.value })}
                    />
                  </div>
                </div>
              </>
            )}

            <div className="field">
              <label>Hospital Email</label>
              <input
                className="input"
                type="email"
                required
                placeholder="doctor@medvision.ai"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Password</label>
              <input
                className="input"
                type="password"
                required
                minLength={6}
                placeholder="Minimum 6 characters"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', padding: '11px 16px', marginTop: 4 }}
              disabled={submitting}
            >
              {submitting && <Loader2 size={16} className="spin" />}
              {mode === 'login' ? 'Enter Medical Portal' : 'Create Clinician Account'}
            </button>
          </form>

          <div className="demo-creds-box">
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Quick Demo Access (Click to Fill)</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fillDemo('doctor@medvision.ai', 'Doctor@12345')}
              >
                <Stethoscope size={13} /> Doctor Login
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fillDemo('admin@medvision.ai', 'Admin@12345')}
              >
                <ShieldCheck size={13} /> Admin Login
              </button>
            </div>
          </div>

          <div style={{ textAlign: 'center', marginTop: 18, fontSize: 13, color: 'var(--text-secondary)' }}>
            {mode === 'login' ? 'New doctor or researcher? ' : 'Already have an account? '}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login')
                setError('')
              }}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--brand)',
                fontWeight: 700,
                cursor: 'pointer',
                padding: 0,
              }}
            >
              {mode === 'login' ? 'Register here' : 'Sign in'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
