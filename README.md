# MedVision AI — AI-Powered Chest X-Ray Medical Diagnosis System

Full-stack explainable medical imaging platform combining **PyTorch**, **MONAI**, **TorchXRayVision**, **Grad-CAM**, **OpenCV**, **DICOM (`pydicom`)**, **FastAPI**, **JWT Authentication**, **MySQL 8.0**, **ReportLab PDF Reports**, and a **React.js (Vite)** workstation UI.

## Tech Stack

| Component | Technology |
| --- | --- |
| Language | Python 3.13 & JavaScript (ES2022) |
| Deep Learning | PyTorch (CPU), `torchvision`, `timm`, `torchxrayvision` |
| CNN Architectures | **DenseNet121** (Clinical CXR), **ResNet50**, **EfficientNet-B0**, **MONAI DenseNet121** |
| Medical Imaging | `pydicom` (DICOM VOI LUT, MONOCHROME1 inversion, metadata tags), OpenCV (bilateral denoising, CLAHE), MONAI transforms |
| Explainable AI | Hook-based **Grad-CAM** heatmaps, interactive blend viewer & OpenCV ROI contour localization |
| Backend API | **FastAPI** + Uvicorn + Pydantic v2 + SQLAlchemy 2 |
| Frontend | **React 18** + Vite + React Router + Recharts + Lucide Icons |
| Database | **MySQL 8.0** (PyMySQL + cryptography) with optional automatic SQLite dev fallback |
| Authentication | **JWT** (`PyJWT`) + `bcrypt` password hashing |
| Report Generation | **ReportLab** printable diagnostic PDF reports |

## Project Structure

```text
C:\AI powered medical diagnosis system\
├── backend\
│   ├── .env                 # Local config (update MySQL password here)
│   ├── .env.example
│   ├── requirements.txt
│   ├── scripts\
│   │   └── init_mysql.sql   # Creates the `medvision_ai` MySQL database
│   ├── storage\             # Uploaded scans, Grad-CAM maps, PDF reports
│   └── app\
│       ├── main.py          # FastAPI entrypoint & /api/health
│       ├── config.py        # Settings & paths
│       ├── database.py      # MySQL engine (with dev SQLite fallback)
│       ├── models.py        # User, Patient, DiagnosisStudy ORM tables
│       ├── schemas.py       # Pydantic schemas
│       ├── auth.py          # bcrypt + JWT auth dependency
│       ├── services\
│       │   ├── dicom_service.py  # DICOM parsing + OpenCV CLAHE pipeline
│       │   ├── ml_service.py     # Multi-model registry + Grad-CAM engine
│       │   └── pdf_service.py    # Clinical PDF report generator
│       └── routers\
│           ├── auth_routes.py
│           ├── patient_routes.py
│           └── diagnosis_routes.py
├── frontend\
│   ├── package.json
│   ├── vite.config.js       # Proxies /api and /storage to :8000
│   └── src\
│       ├── api.js
│       ├── AuthContext.jsx
│       ├── components\      # Layout, Badges
│       └── pages\           # Login, Dashboard, Diagnose, StudyDetail, History, Patients, Models
└── start.ps1                # Launches both backend & frontend servers
```

## Quick Start

### 1. (Optional) Connect Your Local MySQL 8.0 Database
Run `backend/scripts/init_mysql.sql` in **MySQL Workbench** (or via CLI), then update `DATABASE_URL` inside `backend/.env`:
```env
DATABASE_URL=mysql+pymysql://root:YOUR_MYSQL_PASSWORD@127.0.0.1:3306/medvision_ai
```
*(If MySQL credentials aren't configured yet, `USE_SQLITE_FALLBACK=true` lets the app run smoothly with a local SQLite database until you're ready.)*

### 2. Start Backend & Frontend
From PowerShell inside this folder:

**Backend (FastAPI on `http://127.0.0.1:8000`, Swagger UI at `/docs`):**
```powershell
cd backend
.\.venv\Scripts\uvicorn app.main:app --reload --port 8000
```

**Frontend (React + Vite on `http://localhost:5173`):**
```powershell
cd frontend
npm run dev
```

Or run `.\start.ps1` to launch both in separate terminal windows.

> **Disclaimer:** MedVision AI is built for educational, research, and clinical decision-support evaluation only. It is not a medical device and must not replace review by a licensed radiologist or physician.
