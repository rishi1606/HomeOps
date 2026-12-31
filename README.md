# HomeOps – Production AI Household Management

HomeOps is a modular, production-oriented application for managing household inventory, appliances, bills, documents, maintenance schedules, repairs, tasks, and intelligent AI assistance.

This repository represents **Phase 1: Minimal Project Setup**, establishing the verified runtime foundations, service connections, and container infrastructure without premature feature implementation.

---

## 1. Technology Stack

| Layer | Technologies | Notes |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite 6, Tailwind CSS, React Router | JavaScript only (`.jsx`/`.js`), zero TypeScript |
| **Backend** | Node.js (v24), Express.js (v4), ES Modules | Direct MySQL connection pool with `mysql2` (no ORM, no Prisma) |
| **AI Service** | Python (3.14), FastAPI, Uvicorn | Standalone microservice with dedicated virtual environment |
| **Infrastructure** | MySQL 8.0, Redis 7 (Alpine), Qdrant Vector DB | Docker Compose configuration with persistent volumes |

---

## 2. Monorepo Folder Structure

```text
homeops/
├── frontend/                     # React + Vite client
│   ├── src/
│   │   ├── App.jsx               # Verified HomeOps welcome page
│   │   ├── main.jsx              # Application bootstrap & router
│   │   └── index.css             # Tailwind CSS directives
│   ├── index.html                # Vite HTML entry point
│   ├── package.json              # Frontend scripts & dependencies
│   ├── vite.config.js            # Vite configuration
│   ├── tailwind.config.js        # Tailwind CSS configuration
│   ├── postcss.config.js         # PostCSS configuration
│   └── .env.example              # Frontend environment template
│
├── backend/                      # Node.js Express REST API
│   ├── src/
│   │   ├── config/
│   │   │   └── database.js       # Reusable direct mysql2 connection pool
│   │   ├── app.js                # Express app setup, CORS, JSON, & health endpoint
│   │   └── server.js             # HTTP server entry point
│   ├── package.json              # Backend dependencies & scripts
│   └── .env.example              # Backend environment template
│
├── ai-service/                   # FastAPI Python microservice
│   ├── .venv/                    # Python virtual environment (gitignored)
│   ├── main.py                   # FastAPI application & health endpoint
│   ├── requirements.txt          # Python dependencies
│   └── .env.example              # AI service environment template
│
├── infrastructure/               # Local container and environment guides
│   └── README.md
│
├── docs/                         # Architecture documentation & phase notes
│   └── README.md
│
├── .gitignore                    # Root gitignore (venv, node_modules, .env, etc.)
├── README.md                     # Monorepo documentation and guide
└── docker-compose.yml            # Local MySQL, Redis, and Qdrant services
```

---

## 3. Prerequisites

Before running the project locally, ensure you have installed:
- **Node.js**: v20+ or v24+ (`node -v`, `npm -v`)
- **Python**: 3.10+ or 3.14+ (`python --version`)
- **Docker & Docker Compose**: Docker Desktop with Compose support (`docker-compose --version`)
- **Git** (`git --version`)

---

## 4. Environment Variables Configuration

Copy each `.env.example` file to `.env` in its respective directory:

### Frontend (`frontend/.env`)
```bash
# In frontend/
cp .env.example .env
```
Default values:
```env
VITE_API_BASE_URL=http://localhost:5000/api
```

### Backend (`backend/.env`)
```bash
# In backend/
cp .env.example .env
```
Default values:
```env
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173

# MySQL Direct Pool Configuration
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=homeops_user
MYSQL_PASSWORD=homeops_password
MYSQL_DATABASE=homeops_db

AI_SERVICE_URL=http://localhost:8000
```

### AI Service (`ai-service/.env`)
```bash
# In ai-service/
cp .env.example .env
```
Default values:
```env
AI_SERVICE_PORT=8000
NODE_BACKEND_URL=http://localhost:5000
ENVIRONMENT=development
```

---

## 5. Installation Instructions

Run the following commands to install dependencies across the monorepo:

### 1. Install Backend Dependencies
```powershell
cd d:\HomeOps\backend
npm install
```

### 2. Install Frontend Dependencies
```powershell
cd d:\HomeOps\frontend
npm install
```

### 3. Setup AI Service Virtual Environment & Dependencies
```powershell
cd d:\HomeOps\ai-service
python -m venv .venv

# On Windows PowerShell:
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

---

## 6. How to Run Each Service

Open separate terminal windows or tabs for each service:

### A. Start Infrastructure (MySQL, Redis, Qdrant)
Run from the root directory (`d:\HomeOps`):
```powershell
docker-compose up -d
```
To check container status:
```powershell
docker-compose ps
```

### B. Start Application Backend (Express)
```powershell
cd d:\HomeOps\backend
npm run dev
# Or npm start
```
- Server starts on `http://localhost:5000`
- Health check: `http://localhost:5000/api/health`

### C. Start AI Service (FastAPI)
```powershell
cd d:\HomeOps\ai-service
.\.venv\Scripts\uvicorn.exe main:app --port 8000 --reload
```
- Service runs on `http://localhost:8000`
- Health check: `http://localhost:8000/health`
- Interactive OpenAPI docs: `http://localhost:8000/docs`

### D. Start Frontend (React + Vite)
```powershell
cd d:\HomeOps\frontend
npm run dev
```
- Frontend application runs on `http://localhost:5173`

---

## 7. Setup Verification Status

All Phase 1 requirements have been verified:
- [x] **Frontend**: React + Vite + Tailwind CSS + React Router builds and compiles cleanly (`npm run build`).
- [x] **Backend**: Express starts with non-blocking direct `mysql2` connection pool; `GET /api/health` returns status `ok`.
- [x] **AI Service**: FastAPI starts via Uvicorn; `GET /health` returns status `ok`.
- [x] **Docker Compose**: `docker-compose.yml` validated via `docker-compose config`.
- [x] **Strict Phase 1 Compliance**: Zero ORM/Prisma, zero premature tables/schemas, zero placeholder feature routes, no AWS requirements.
