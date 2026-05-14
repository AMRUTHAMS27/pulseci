# ⚡ PulseCI — Distributed CI/CD Engine

A simulated Jenkins-like CI/CD system with priority scheduling, multi-language workers, 3 GitHub repos, and a real-time React dashboard.

---

## 🗂 Project Structure

```
pulseci/
├── backend/                  # Node.js Express — Jenkins Master
│   ├── src/
│   │   ├── index.ts          # Server entrypoint
│   │   ├── routes/
│   │   │   ├── webhooks.ts   # POST /webhook/:projectId
│   │   │   ├── pipelines.ts  # GET /api/pipelines
│   │   │   ├── workers.ts    # GET /api/workers
│   │   │   ├── projects.ts   # GET/POST /api/projects
│   │   │   └── auth.ts       # POST /api/auth/login
│   │   ├── services/
│   │   │   ├── priorityCalculator.ts  # 5-criteria priority engine
│   │   │   ├── scheduler.ts           # Priority queue + anti-starvation
│   │   │   └── jobRunner.ts           # Worker pipeline executor
│   │   └── scripts/
│   │       ├── seed.ts               # Seeds DB with projects + workers
│   │       └── trafficSimulator.ts   # Fires 9 pushes across 3 repos
│   └── prisma/schema.prisma  # SQLite DB schema
│
├── frontend/                 # React + TypeScript dashboard
│   └── src/
│       ├── pages/
│       │   ├── Login.tsx       # Canvas animation + JWT auth
│       │   ├── Dashboard.tsx   # Live pipeline list + worker panel
│       │   └── PipelineDetail.tsx  # Per-stage logs + status
│       └── contexts/AuthContext.tsx
│
├── repos/                    # 3 simulated GitHub repos
│   ├── webapp/               # Node.js app (main + feature/dark-mode)
│   ├── api-service/          # Python Flask (develop + release/v2.1.0)
│   └── ml-pipeline/          # Java Maven (main + feature/transformer-v2)
│
└── docker-compose.yml        # One-command full stack
```

---

## 🚀 Quick Start

### 1. Install & Setup Backend
```bash
cd backend
npm install
npx prisma db push       # Creates SQLite DB
npm run seed             # Seeds projects, workers, admin user
```

### 2. Start Backend (Terminal 1)
```bash
npm run dev
# Server: http://localhost:5000
# Scheduler polls every 2 seconds
```

### 3. Start Frontend (Terminal 2)
```bash
cd frontend
npm install
npm run dev
# Dashboard: http://localhost:5173
# Login: admin@pulseci.dev / admin123
```

### 4. Start Ngrok Tunnel (Terminal 3)
```bash
ngrok http 5000
# Copy the https URL — use it for GitHub webhook registration
```

### 5. Fire Simulated Traffic (Terminal 4)
```bash
cd backend
npm run simulate:traffic
# Fires 9 pushes across 3 repos × 3 branches
# Watch the dashboard — hotfix and security pushes jump the queue!
```

---

## 🧠 Priority Scheduling — How It Works

Priority is **not random**. Every git push gets a deterministic score from 5 criteria:

| Criterion | Rule | Points |
|-----------|------|--------|
| **Branch type** | `hotfix/*` | +50 |
| | `main` / `master` | +30 |
| | `release/*` | +25 |
| | `develop` / `dev` | +10 |
| | `feature/*` | +5 |
| **Commit keyword** | `critical`, `security`, `urgent`, `CVE` | +20 |
| | `fix`, `patch`, `bugfix` | +10 |
| | `docs`, `readme`, `lint` | -5 |
| **Project type** | API / backend service | +10 |
| | ML / data pipeline | +8 |
| | Frontend / webapp | +5 |
| **Time of day** | Off-hours commit (before 8am or after 6pm) | +5 |
| **Anti-starvation** | +1 per 30 seconds waiting (max +20) | dynamic |

### Priority Labels
| Label | Score | Example |
|-------|-------|---------|
| **CRITICAL** | 60+ | hotfix/login-crash + "critical fix" |
| **HIGH** | 40–59 | main branch push |
| **MEDIUM** | 20–39 | release branch or bugfix commit |
| **LOW** | <20 | feature branch, docs only |

### Example: Commit Storm with Hotfix
```
Queue (before scheduling):
  1. webapp:feature/dark-mode         → score 10  (LOW)
  2. api-service:develop              → score 20  (MEDIUM)
  3. ml-pipeline:feature/transformer  → score 13  (LOW)

New push arrives:
  4. webapp:hotfix/login-crash        → score 75  (CRITICAL)

After re-sort:
  1. webapp:hotfix/login-crash        ← jumps to front ✓
  2. api-service:develop
  3. ml-pipeline:feature/transformer
  4. webapp:feature/dark-mode
```

---

## ⚙️ Worker Assignment Logic

4 workers, each with a language preference:

| Worker | Language | Assigned To |
|--------|----------|-------------|
| Worker-Node-1 | node | webapp pipelines |
| Worker-Python-1 | python | api-service pipelines |
| Worker-Java-1 | java | ml-pipeline pipelines |
| Worker-General | any | overflow / any language |

Workers match pipelines by language first. If no language-matched worker is idle, `Worker-General` picks up the job. This prevents Python jobs from stalling just because `Worker-Python-1` is busy.

---

## 🗃 3 Repos × 2+ Branches = 6 Push Scenarios

| Repo | Branch | Language | Priority Label | Notes |
|------|--------|----------|----------------|-------|
| webapp | `main` | Node.js | HIGH (35) | Full deploy |
| webapp | `feature/dark-mode` | Node.js | LOW (10) | No deploy |
| webapp | `hotfix/login-crash` | Node.js | CRITICAL (75) | Jumps queue |
| api-service | `develop` | Python | MEDIUM (20) | No deploy |
| api-service | `release/v2.1.0` | Python | HIGH (43) | Staging deploy |
| api-service | `feature/rate-limiting` | Python | LOW (13) | No deploy |
| ml-pipeline | `main` | Java | CRITICAL (63) | Security keyword |
| ml-pipeline | `develop` | Java | SKIP | [skip ci] in message |
| ml-pipeline | `feature/transformer-v2` | Java | LOW (13) | No deploy |

---

## 📡 Webhook Registration on GitHub

> **Sir's Question 3: Where is the webhook registered on GitHub?**

1. Go to your GitHub repository (e.g., `github.com/yourname/pulseci-webapp`)
2. Click **Settings** → **Webhooks** → **Add webhook**
3. Fill in:
   - **Payload URL:** `https://abc123.ngrok.io/webhook/<projectId>`
     *(Get the projectId from seed output or `GET /api/projects`)*
   - **Content type:** `application/json`
   - **Which events:** Select **"Just the push event"**
   - **Active:** ✓ checked
4. Click **Add webhook**

GitHub will send a `POST` request to your Ngrok URL every time anyone pushes to that repo. Ngrok forwards it to your local Express server at `localhost:5000`.

---

## 🔀 How Ngrok Works

> **Sir's Question 4: How does Ngrok work?**

```
Developer pushes code
        │
        ▼
   GitHub detects push
        │
        ▼
GitHub sends POST to https://abc123.ngrok.io/webhook/...
        │
        ▼ (HTTPS tunnel — encrypted)
   Ngrok cloud servers
        │
        ▼ (forwarded over secure tunnel)
   Ngrok agent on your laptop  (localhost)
        │
        ▼
   Express server on localhost:5000
        │
        ▼
   PulseCI processes webhook → queues pipeline
```

Ngrok creates a **secure reverse tunnel** between its cloud servers and your local machine. You run `ngrok http 5000` and it gives you a public HTTPS URL that GitHub can reach — even though your laptop has no public IP. No firewall changes, no port forwarding needed.

---

## ☁️ Cloud Deployment

> **Sir's Question 1: How would you deploy PulseCI on the cloud?**

### Option A — AWS EC2 (Simple)
```
EC2 t3.medium (Ubuntu 22.04)
├── Node.js backend on :5000 (pm2 managed)
├── React build served via Nginx on :80/:443
├── SQLite (upgrade to RDS PostgreSQL for production)
└── GitHub Webhook URL = EC2 public IP (no Ngrok needed)
```

### Option B — AWS with Docker (Recommended)
```
ECR (Docker images)
    │
ECS Fargate (backend container)     ← auto-scaling
    │
RDS PostgreSQL                      ← managed DB
    │
CloudFront + S3 (frontend static)   ← CDN
    │
ALB (Application Load Balancer)     ← routes /api → ECS, / → S3
    │
Route 53 (DNS: ci.yourcompany.com)
```

### Key Cloud Steps
1. Push Docker images to AWS ECR
2. Create ECS Task Definition with backend image + env vars
3. Create ECS Service with ALB
4. Replace SQLite with RDS PostgreSQL (change DATABASE_URL)
5. Point GitHub webhooks to ALB DNS name
6. Set up Auto Scaling on ECS based on CPU / queue depth

---

## 💥 Failure Scenarios

> **Sir's Question 2: Under what circumstances would PulseCI fail?**

| Failure | Cause | Impact | Fix |
|---------|-------|--------|-----|
| **Orphaned pipelines** | Node.js crashes mid-run | Pipelines stuck in `running` | Seed script resets them on restart |
| **DB lock contention** | 15+ webhooks hit simultaneously | Prisma timeout errors | Connection pooling + retry logic |
| **Worker starvation** | All workers busy, hotfix arrives | Hotfix waits even with score 75 | Anti-starvation boost (already implemented) |
| **Ngrok tunnel expiry** | Free Ngrok session times out | GitHub webhooks fail silently | Use paid Ngrok or EC2 public IP |
| **Scheduler drift** | `setInterval` not guaranteed exact | 2s poll becomes 3–4s under load | Use a real message queue (Redis/BullMQ) |
| **SQLite concurrency** | Not designed for concurrent writes | Data corruption under high load | Upgrade to PostgreSQL |
| **Memory leak** | Long-running Node process | Server OOM after hours | PM2 with memory restart limit |
| **No retry on failure** | Build fails due to transient error | Pipeline marked failed forever | Add retry count + backoff logic |

---

## 🔌 API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/webhook/:projectId` | Receive GitHub push, queue pipeline |
| GET | `/api/pipelines` | List all pipelines (latest 50) |
| GET | `/api/pipelines/:id` | Single pipeline with job logs |
| GET | `/api/pipelines/stats/summary` | Count by status |
| GET | `/api/workers` | All workers + current assignments |
| GET | `/api/projects` | All registered projects |
| POST | `/api/projects` | Register new project |
| POST | `/api/auth/login` | Get JWT token |
| GET | `/health` | Server health check |

---

## 🛠 Tech Stack

| Layer | Technology | Why |
|-------|------------|-----|
| Backend | Node.js + Express + TypeScript | Non-blocking I/O, perfect for event-driven CI |
| Database | SQLite via Prisma ORM | Zero-config for local dev; swap to Postgres for prod |
| Frontend | React + TypeScript + Vite | Fast dev server, component reuse |
| Auth | JWT (jsonwebtoken) | Stateless, easy to extend |
| Tunnel | Ngrok | Public URL for local webhook testing |
| Container | Docker + docker-compose | One-command reproducible environment |
