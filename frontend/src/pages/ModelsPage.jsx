import { useEffect, useState } from 'react'
import { Brain, CheckCircle2, Cpu, Database, Loader2 } from 'lucide-react'
import api from '../api'
import { ModalityBadge } from '../components/Badges'
import { ScannerMachineIllustration } from '../components/MedicalArtwork'

export default function ModelsPage() {
  const [models, setModels] = useState([])
  const [health, setHealth] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.get('/models'), api.get('/health')])
      .then(([mRes, hRes]) => {
        setModels(mRes.data)
        setHealth(hRes.data)
      })
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="empty-state">
        <Loader2 size={26} className="spin" style={{ color: 'var(--brand)' }} />
      </div>
    )
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <Brain size={24} color="#0284c7" />
            Imaging Machines &amp; AI Models
          </h1>
          <p className="page-subtitle">
            Supported Chest X-Ray &amp; Brain MRI deep learning architectures, XAI engines, and
            live workstation diagnostics.
          </p>
        </div>
        <ScannerMachineIllustration width={150} height={95} />
      </div>

      <div className="grid-3" style={{ marginBottom: 20 }}>
        <div className="card card-sky">
          <div className="card-title" style={{ marginBottom: 6 }}>
            <Cpu size={17} color="#0284c7" /> Compute Engine
          </div>
          <div className="mono" style={{ fontSize: 22, fontWeight: 700, color: '#0c3559' }}>
            {(health?.device || 'cpu').toUpperCase()}
          </div>
          <div style={{ fontSize: 12.2, color: 'var(--text-muted)', marginTop: 4 }}>
            PyTorch CPU active — auto-enables CUDA GPU if available.
          </div>
        </div>

        <div className="card card-sky">
          <div className="card-title" style={{ marginBottom: 6 }}>
            <Database size={17} color="#0284c7" /> Active Database
          </div>
          <div className="mono" style={{ fontSize: 22, fontWeight: 700, color: '#0c3559' }}>
            {(health?.database_backend || 'sqlite').toUpperCase()}
          </div>
          <div style={{ fontSize: 12.2, color: 'var(--text-muted)', marginTop: 4 }}>
            MySQL 8.0 ready via <span className="mono">backend/.env</span>.
          </div>
        </div>

        <div className="card card-sky">
          <div className="card-title" style={{ marginBottom: 6 }}>
            <CheckCircle2 size={17} color="#0284c7" /> Live Modules
          </div>
          <div className="cap-strip" style={{ marginTop: 6 }}>
            {Object.entries(health?.capabilities || {}).map(([key, enabled]) => (
              <span key={key} className="cap-pill">
                <span className={`dot ${enabled ? 'dot-on' : 'dot-off'}`} />
                {key.replace(/_/g, ' ')}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="grid-2">
        {models.map((m) => (
          <div key={m.id} className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, color: '#0c3559', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Brain size={17} color="#0284c7" /> {m.name}
                </h3>
                <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                  {m.id} • {m.framework}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <ModalityBadge modality={m.modality} />
                <span className={m.is_clinical_cxr ? 'badge badge-ok' : 'badge badge-moderate'}>
                  {m.is_clinical_cxr ? 'Clinical' : 'Transfer'}
                </span>
              </div>
            </div>

            <p style={{ fontSize: 13.3, color: 'var(--text-secondary)', lineHeight: 1.5, margin: '0 0 12px' }}>
              {m.description}
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, paddingTop: 12, borderTop: '1px solid var(--border)', fontSize: 12.2 }}>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Input Tensor</div>
                <strong className="mono">{m.in_channels}×{m.input_size}×{m.input_size}</strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Classes</div>
                <strong className="mono">{m.findings_count} findings</strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>XAI Maps</div>
                <strong>Grad-CAM++ / Layer</strong>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
