import { AlertTriangle, CheckCircle2, Clock, FileImage, Siren, ShieldAlert } from 'lucide-react'

export function RiskBadge({ level }) {
  const map = {
    High: { cls: 'badge badge-high', icon: <AlertTriangle size={12} /> },
    Moderate: { cls: 'badge badge-moderate', icon: <Clock size={12} /> },
    Low: { cls: 'badge badge-low', icon: <CheckCircle2 size={12} /> },
  }
  const cfg = map[level] || { cls: 'badge badge-neutral', icon: null }
  return (
    <span className={cfg.cls}>
      {cfg.icon}
      {level} Risk
    </span>
  )
}

export function TriageBadge({ priority, isEmergent }) {
  if (isEmergent || priority === 3) {
    return (
      <span className="badge badge-stat">
        <Siren size={11} /> STAT
      </span>
    )
  }
  if (priority === 2) {
    return <span className="badge badge-moderate">Urgent</span>
  }
  return <span className="badge badge-low">Routine</span>
}

export function ReviewBadge({ status }) {
  const map = {
    confirmed: 'badge badge-ok',
    flagged: 'badge badge-high',
    pending: 'badge badge-moderate',
  }
  const labels = {
    confirmed: 'Confirmed',
    flagged: 'Flagged',
    pending: 'Pending Review',
  }
  return <span className={map[status] || 'badge badge-neutral'}>{labels[status] || status}</span>
}

export function FormatBadge({ format }) {
  const isDicom = format === 'DICOM'
  return (
    <span className={isDicom ? 'badge badge-sky mono' : 'badge badge-neutral mono'}>
      <FileImage size={11} />
      {format}
    </span>
  )
}

export function ModalityBadge({ modality }) {
  return modality === 'brain_mri' ? (
    <span className="badge badge-brand">Brain MRI</span>
  ) : (
    <span className="badge badge-sky">Chest X-Ray</span>
  )
}

export function QualityBadge({ label, score }) {
  const cls =
    label === 'Good'
      ? 'badge badge-ok'
      : label === 'Fair'
      ? 'badge badge-moderate'
      : 'badge badge-high'
  return (
    <span className={cls}>
      {label === 'Low Quality' && <ShieldAlert size={11} />}
      QA: {label} ({Math.round(score || 0)})
    </span>
  )
}
