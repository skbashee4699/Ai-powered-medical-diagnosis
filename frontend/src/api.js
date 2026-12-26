import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 180000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('medvision_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !window.location.pathname.startsWith('/login')) {
      localStorage.removeItem('medvision_token')
      localStorage.removeItem('medvision_user')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export async function downloadPdfReport(studyId, studyUid) {
  const res = await api.get(`/studies/${studyId}/report`, { responseType: 'blob' })
  const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', `${studyUid}_diagnostic_report.pdf`)
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

export async function downloadFhirBundle(studyId, studyUid) {
  const res = await api.get(`/studies/${studyId}/fhir`, { responseType: 'blob' })
  const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', `${studyUid}_fhir_r4.json`)
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

export default api
