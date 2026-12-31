# HomeOps Documentation

## Architecture Overview

HomeOps is an AI Household Management system built with:
- **Frontend**: React (Vite) + Tailwind CSS + React Router
- **Application Backend**: Node.js + Express.js (ES Modules) + direct `mysql2` connection pool
- **AI Service**: Python + FastAPI + Uvicorn
- **Infrastructure**: MySQL, Redis, Qdrant orchestrated via Docker Compose

## Phase Progress
- [x] **Phase 1: Minimal Project Setup** – Verified monorepo structure, runtime foundations, and zero feature bleed.
- [x] **Phase 2: MySQL Database Connection** – Direct `mysql2/promise` connection pool configured, connection test verified, graceful failure handling, zero ORM, zero tables or schemas.
- [x] **Phase 3: Authentication, Authorization & Database Foundation** – Complete database architecture documented (`docs/database-architecture.md`), core tables created, secure bcrypt password hashing, JWT with refresh token rotation and reuse detection, household-level authorization middleware (IDOR protection), React frontend auth flow (register, login, household switcher, protected routes), and automated test suite with 16 passing tests.
- [x] **Phase 4: Core Household Management** – Multi-household workspaces, atomic creator-as-owner assignment, `households`, `household_members`, and `household_invitations` with `BIGINT UNSIGNED AUTO_INCREMENT` IDs, member role management (owner/admin/member), secure invitation generation with token hashes, invitation preview & acceptance flow, household settings update & cascade deletion, full modern SaaS React frontend with onboarding, switcher, tabs & modals, and 20 automated integration tests.
