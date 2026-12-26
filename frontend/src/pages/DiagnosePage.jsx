import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity,
  Brain,
  CheckCircle2,
  FileImage,
  FileUp,
  Info,
  Loader2,
  Plus,
  ScanLine,
  Sparkles,
  Stethoscope,
} from 'lucide-react'
import api from '../api'
import { ScannerMachineIllustration } from '../components/MedicalArtwork'

export default function DiagnosePage() {
  const navigate = useNavigate()
  const fileInputRef = useRef(null)

  const [models, setModels] = useState([])
  const [patients, setPatients] = useState([])
  const [file, setFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [dragging, setDragging] = useState(false)

  const [modality, setModality] = useState('chest_xray')
  const [modelId, setModelId] = useState('densenet121_cxr')
  const [camMethod, setCamMethod] = useState('gradcam++')
  const [targetFinding, setTargetFinding] = useState('auto')
  const [patientId, setPatientId] = useState('')
  const [applyClahe, setApplyClahe] = useState(true)
  const [enableUncertainty, setEnableUncertainty] = useState(true)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [showPatientModal, setShowPatientModal] = useState(false)
  const [newPatient, setNewPatient] = useState({
    mrn: '',
    full_name: '',
    age: '',
    sex: 'Male',
    blood_group: 'O+',
  })

  useEffect(() => {
    Promise.all([api.get('/models'), api.get('/patients'), api.get('/settings/public')]).then(
      ([mRes, pRes, sRes]) => {
        setModels(mRes.data)
        setPatients(pRes.data)
        if (sRes.data) {
          setCamMethod(sRes.data.default_cam_method || 'gradcam++')
          setApplyClahe(Boolean(sRes.data.enable_clahe_default))
          setEnableUncertainty(Boolean(sRes.data.enable_uncertainty_tta))
          if (sRes.data.default_model_id) setModelId(sRes.data.default_model_id)
        }
      }
    )
  }, [])

  const modalityModels = models.filter((m) => m.modality === modality)

  const handleModalitySwitch = (nextModality) => {
    setModality(nextModality)
    setTargetFinding('auto')
    const first = models.find((m) => m.modality === nextModality)
    if (first) setModelId(first.id)
  }

  const selectFile = (chosen) => {
    if (!chosen) return
    setError('')
    setFile(chosen)
    const lower = chosen.name.toLowerCase()
    setPreviewUrl(lower.endsWith('.dcm') || lower.endsWith('.dicom') ? null : URL.createObjectURL(chosen))
  }

  const handleCreatePatient = async (e) => {
    e.preventDefault()
    try {
      const res = await api.post('/patients', {
        mrn: newPatient.mrn,
        full_name: newPatient.full_name,
        age: newPatient.age ? Number(newPatient.age) : null,
        sex: newPatient.sex || null,
        blood_group: newPatient.blood_group || null,
      })
      setPatients((prev) => [res.data, ...prev])
      setPatientId(String(res.data.id))
      setShowPatientModal(false)
      setNewPatient({ mrn: '', full_name: '', age: '', sex: 'Male', blood_group: 'O+' })
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not register patient.')
    }
  }

  const handleAnalyze = async (e) => {
    e.preventDefault()
    if (!file) {
      setError('Please upload a Chest X-Ray or Brain MRI scan first.')
      return
    }
    setError('')
    setSubmitting(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('modality', modality)
      fd.append('model_id', modelId)
      fd.append('cam_method', camMethod)
      fd.append('target_finding', targetFinding)
      fd.append('apply_clahe', String(applyClahe))
      fd.append('enable_uncertainty', String(enableUncertainty))
      if (patientId) fd.append('patient_id', patientId)

      const res = await api.post('/diagnose', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      navigate(`/studies/${res.data.id}`)
    } catch (err) {
      setError(err.response?.data?.detail || 'Analysis failed. Please check the uploaded file.')
    } finally {
      setSubmitting(false)
    }
  }

  const selectedModel = models.find((m) => m.id === modelId)
  const findingOptions = ['auto', ...(selectedModel?.findings || [])]

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <ScanLine size={24} color="#0284c7" />
            Medical Scan &amp; AI Diagnosis
          </h1>
          <p className="page-subtitle">
            Upload a Chest X-Ray or Brain MRI (JPG, PNG, TIFF, or DICOM) for deep learning
            screening, Grad-CAM++ localization, and uncertainty QA.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <form onSubmit={handleAnalyze} className="grid-diagnose">
        {/* Left column */}
        <div className="card card-sky">
          <h3 className="card-title">
            <FileUp size={18} color="#0284c7" />
            1. Choose Modality &amp; Upload Scan
          </h3>

          <div className="modality-grid">
            <button
              type="button"
              className={`modality-card ${modality === 'chest_xray' ? 'active' : ''}`}
              onClick={() => handleModalitySwitch('chest_xray')}
            >
              <div className="mini-icon-tile">
                <Activity size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 13.8, color: '#0c3559' }}>Chest X-Ray</div>
                <div style={{ fontSize: 11.5, color: '#64829e' }}>18 clinical lung findings</div>
              </div>
            </button>

            <button
              type="button"
              className={`modality-card ${modality === 'brain_mri' ? 'active' : ''}`}
              onClick={() => handleModalitySwitch('brain_mri')}
            >
              <div className="mini-icon-tile">
                <Brain size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 13.8, color: '#0c3559' }}>Brain MRI</div>
                <div style={{ fontSize: 11.5, color: '#64829e' }}>Multi-slice neuro screening</div>
              </div>
            </button>
          </div>

          <div
            className={`dropzone ${dragging ? 'dragging' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              if (e.dataTransfer.files?.[0]) selectFile(e.dataTransfer.files[0])
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".dcm,.dicom,.png,.jpg,.jpeg,.bmp,.tif,.tiff"
              style={{ display: 'none' }}
              onChange={(e) => selectFile(e.target.files?.[0])}
            />
            {file ? (
              <div>
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Scan preview"
                    style={{
                      maxHeight: 260,
                      maxWidth: '100%',
                      borderRadius: 10,
                      border: '2px solid #bae6fd',
                      background: '#0f172a',
                      marginBottom: 12,
                    }}
                  />
                ) : (
                  <div className="mini-icon-tile" style={{ width: 68, height: 68, marginBottom: 12 }}>
                    <FileImage size={32} />
                  </div>
                )}
                <div style={{ fontWeight: 700, fontSize: 14.5, color: '#0c3559' }}>{file.name}</div>
                <div className="mono" style={{ fontSize: 12, color: '#64829e', marginTop: 4 }}>
                  {(file.size / 1024).toFixed(1)} KB{' '}
                  {!previewUrl ? '• DICOM metadata & slices parsed automatically' : ''}
                </div>
                <div style={{ fontSize: 12.5, color: '#0284c7', marginTop: 8, fontWeight: 600 }}>
                  Click to replace image
                </div>
              </div>
            ) : (
              <div>
                <ScannerMachineIllustration width={165} height={112} />
                <div style={{ fontWeight: 700, fontSize: 15, color: '#0c3559', marginTop: 8 }}>
                  Drop {modality === 'brain_mri' ? 'Brain MRI' : 'Chest X-Ray'} file or click to browse
                </div>
                <div style={{ fontSize: 12.8, color: '#64829e', marginTop: 4 }}>
                  Supports <strong>DICOM (.dcm, .dicom)</strong>, PNG, JPG, BMP, TIFF (max 25 MB)
                </div>
              </div>
            )}
          </div>

          <div className="alert alert-info" style={{ marginTop: 14 }}>
            <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Built-in Image Quality QA:</strong> Every uploaded scan is checked for motion
              blur, over/under-exposure, dynamic contrast, and spatial resolution before AI scoring.
            </div>
          </div>
        </div>

        {/* Right column */}
        <div className="card">
          <h3 className="card-title">
            <Stethoscope size={18} color="#0284c7" />
            2. Diagnostic Protocol &amp; Patient
          </h3>

          <div className="field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ margin: 0 }}>Assign Patient Chart (Optional)</label>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowPatientModal(true)}
              >
                <Plus size={13} /> New Patient
              </button>
            </div>
            <select
              className="select"
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
            >
              <option value="">Anonymous / Walk-in Study</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} ({p.mrn})
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Deep Learning Model</label>
            <select className="select" value={modelId} onChange={(e) => setModelId(e.target.value)}>
              {modalityModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {m.is_clinical_cxr ? '— Clinical Pretrained' : '— Transfer / Ready to Train'}
                </option>
              ))}
            </select>
            {selectedModel && (
              <div
                style={{
                  marginTop: 6,
                  padding: '9px 11px',
                  borderRadius: 9,
                  background: selectedModel.is_clinical_cxr ? '#f0f9ff' : '#fffbeb',
                  border: `1px solid ${selectedModel.is_clinical_cxr ? '#bae6fd' : '#fde68a'}`,
                  fontSize: 12.1,
                  color: selectedModel.is_clinical_cxr ? '#0c4a6e' : '#92400e',
                  lineHeight: 1.45,
                }}
              >
                <strong>{selectedModel.architecture}</strong> • {selectedModel.framework}
                <br />
                {selectedModel.description}
              </div>
            )}
          </div>

          <div className="grid-2" style={{ gap: 10 }}>
            <div className="field">
              <label>Explainability Heatmap</label>
              <select className="select" value={camMethod} onChange={(e) => setCamMethod(e.target.value)}>
                <option value="gradcam++">Grad-CAM++ (Sharpest)</option>
                <option value="layercam">LayerCAM (Fine Detail)</option>
                <option value="gradcam">Grad-CAM (Classic)</option>
              </select>
            </div>
            <div className="field">
              <label>Target Finding</label>
              <select
                className="select"
                value={targetFinding}
                onChange={(e) => setTargetFinding(e.target.value)}
              >
                {findingOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === 'auto' ? 'Auto (Top Finding)' : opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gap: 8, marginBottom: 18 }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border)',
                cursor: 'pointer',
                fontSize: 12.8,
              }}
            >
              <input
                type="checkbox"
                checked={applyClahe}
                onChange={(e) => setApplyClahe(e.target.checked)}
              />
              <span>
                <strong>OpenCV CLAHE Enhancement</strong>
                <span style={{ display: 'block', fontSize: 11.4, color: 'var(--text-muted)' }}>
                  Normalizes contrast across lung fields / MRI tissue slices
                </span>
              </span>
            </label>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border)',
                cursor: 'pointer',
                fontSize: 12.8,
              }}
            >
              <input
                type="checkbox"
                checked={enableUncertainty}
                onChange={(e) => setEnableUncertainty(e.target.checked)}
              />
              <span>
                <strong>Uncertainty Quantification (TTA)</strong>
                <span style={{ display: 'block', fontSize: 11.4, color: 'var(--text-muted)' }}>
                  Multi-pass variance check to flag borderline cases for review
                </span>
              </span>
            </label>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', padding: '12px 16px', fontSize: 14.5 }}
            disabled={submitting || !file}
          >
            {submitting ? (
              <>
                <Loader2 size={17} className="spin" />
                Scanning &amp; Computing {camMethod.toUpperCase()}…
              </>
            ) : (
              <>
                <Sparkles size={17} />
                Run Diagnosis &amp; Generate Report
              </>
            )}
          </button>

          <div style={{ marginTop: 14, display: 'grid', gap: 6, fontSize: 12, color: '#3b5f80' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={13} color="#0284c7" /> Prior-study comparison automatically linked by patient
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={13} color="#0284c7" /> Emergency STAT triage detection for critical findings
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={13} color="#0284c7" /> Downloadable PDF report &amp; HL7 FHIR R4 JSON export
            </div>
          </div>
        </div>
      </form>

      {showPatientModal && (
        <div className="modal-backdrop" onClick={() => setShowPatientModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 14px', fontSize: 17, color: '#0c3559' }}>Quick Register Patient</h3>
            <form onSubmit={handleCreatePatient}>
              <div className="field">
                <label>MRN (Medical Record Number)</label>
                <input
                  className="input mono"
                  required
                  placeholder="MRN-10042"
                  value={newPatient.mrn}
                  onChange={(e) => setNewPatient({ ...newPatient, mrn: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Patient Full Name</label>
                <input
                  className="input"
                  required
                  placeholder="Rohan Verma"
                  value={newPatient.full_name}
                  onChange={(e) => setNewPatient({ ...newPatient, full_name: e.target.value })}
                />
              </div>
              <div className="grid-3" style={{ gap: 10 }}>
                <div className="field">
                  <label>Age</label>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    max="130"
                    value={newPatient.age}
                    onChange={(e) => setNewPatient({ ...newPatient, age: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Sex</label>
                  <select
                    className="select"
                    value={newPatient.sex}
                    onChange={(e) => setNewPatient({ ...newPatient, sex: e.target.value })}
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="field">
                  <label>Blood</label>
                  <select
                    className="select"
                    value={newPatient.blood_group}
                    onChange={(e) => setNewPatient({ ...newPatient, blood_group: e.target.value })}
                  >
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowPatientModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save &amp; Select
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
