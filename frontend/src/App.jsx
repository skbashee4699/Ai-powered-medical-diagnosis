import { Navigate, Route, Routes } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from './AuthContext'
import Layout from './components/Layout'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import DiagnosePage from './pages/DiagnosePage'
import HistoryPage from './pages/HistoryPage'
import StudyDetailPage from './pages/StudyDetailPage'
import PatientsPage from './pages/PatientsPage'
import ModelsPage from './pages/ModelsPage'
import AdminPage from './pages/AdminPage'

function ProtectedRoute({ children }) {
  const { token, loading } = useAuth()
  if (loading) {
    return (
      <div className="empty-state" style={{ paddingTop: '20vh' }}>
        <Loader2 size={28} className="spin" style={{ color: 'var(--brand)' }} />
      </div>
    )
  }
  return token ? children : <Navigate to="/login" replace />
}

function AdminRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return null
  return user?.role === 'admin' ? children : <Navigate to="/" replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="diagnose" element={<DiagnosePage />} />
        <Route path="studies" element={<HistoryPage />} />
        <Route path="studies/:id" element={<StudyDetailPage />} />
        <Route path="patients" element={<PatientsPage />} />
        <Route path="models" element={<ModelsPage />} />
        <Route
          path="admin"
          element={
            <AdminRoute>
              <AdminPage />
            </AdminRoute>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
