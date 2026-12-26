import { NavLink, Outlet } from 'react-router-dom'
import {
  Brain,
  ClipboardPlus,
  FolderClock,
  Hospital,
  LayoutDashboard,
  LogOut,
  Microscope,
  Pill,
  ScanLine,
  ShieldCheck,
  Stethoscope,
  Syringe,
  Users,
} from 'lucide-react'
import { useAuth } from '../AuthContext'
import { EcgPulseLine, SyringeIllustration } from './MedicalArtwork'

export default function Layout() {
  const { user, logout } = useAuth()
  const isAdmin = user?.role === 'admin'

  const initials = (user?.full_name || 'DR')
    .replace(/^Dr\.?\s*/i, '')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const navItems = [
    { to: '/', label: 'Doctor Dashboard', icon: LayoutDashboard, end: true },
    { to: '/diagnose', label: 'Scan & Diagnose', icon: ScanLine },
    { to: '/studies', label: 'Reports & History', icon: FolderClock },
    { to: '/patients', label: 'Patient Records', icon: Users },
    { to: '/models', label: 'Imaging Machines & AI', icon: Brain },
    ...(isAdmin ? [{ to: '/admin', label: 'Admin Console', icon: ShieldCheck }] : []),
  ]

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-icon">
            <Stethoscope size={22} strokeWidth={2.2} />
          </div>
          <div>
            <div className="brand-title">MedVision AI</div>
            <div className="brand-subtitle">Clinical Diagnostics</div>
          </div>
        </div>

        <div className="sidebar-section-label">Medical Workstation</div>
        <nav className="sidebar-nav">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-promo">
          <SyringeIllustration size={44} />
          <div>
            <div className="sidebar-promo-title">Care &amp; Precision</div>
            <div className="sidebar-promo-sub">
              DICOM • X-Ray • MRI • XAI Reports
            </div>
          </div>
        </div>

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="user-avatar">{initials}</div>
            <div className="user-meta">
              <div className="user-name">{user?.full_name || 'Attending Doctor'}</div>
              <div className="user-role">{user?.role || 'radiologist'}</div>
            </div>
          </div>
          <button className="logout-btn" onClick={logout}>
            <LogOut size={15} />
            Sign Out
          </button>
        </div>
      </aside>

      <main className="main-area">
        {/* Crisp White & Light-Blue Clinical Top Bar */}
        <header className="clinical-topbar">
          <div className="topbar-icons">
            <Hospital size={17} />
            <span>Hospital Imaging Portal</span>
            <EcgPulseLine width={105} height={22} />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="topbar-chip">
              <Syringe size={12} /> Clinical Safety
            </span>
            <span className="topbar-chip">
              <Microscope size={12} /> Lab &amp; XAI Ready
            </span>
            <span className="topbar-chip">
              <Pill size={12} /> Decision Support
            </span>
            <span className="topbar-chip">
              <ClipboardPlus size={12} /> FHIR R4 &amp; PDF
            </span>
          </div>
        </header>

        <Outlet />

        <footer className="disclaimer-bar">
          <Stethoscope size={16} style={{ flexShrink: 0, color: '#0284c7' }} />
          <span>
            <strong>Doctor Decision-Support Notice:</strong> MedVision AI assists physicians with
            automated X-Ray/MRI analysis, explainability maps, and structured reports. All findings
            must be verified by a licensed radiologist before treatment decisions.
          </span>
        </footer>
      </main>
    </div>
  )
}
