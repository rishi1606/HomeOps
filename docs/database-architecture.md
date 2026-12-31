# HomeOps Database Architecture & Schema Specification

**Database Engine**: MySQL 8.0  
**Storage Engine**: InnoDB  
**Character Set & Collation**: `utf8mb4` / `utf8mb4_unicode_ci`  
**Query Client**: Direct MySQL parameterized queries via `mysql2/promise` (No ORM)

---

## 1. Overview & Architectural Principles

1. **Strict Data Isolation**: Every household-owned entity has a mandatory foreign key reference to `household_id`. Queries must always include `household_id = ?` parameterization to prevent IDOR and cross-tenant leakage.
2. **Referential Integrity**: All foreign keys define explicit `ON DELETE CASCADE` or `ON DELETE SET NULL` constraints.
3. **Indexing Strategy**: Indexes are created on foreign keys, lookups (`email`, `token_hash`), compound uniqueness (`household_id + user_id`), and sorting fields (`created_at`, `due_date`, `status`).
4. **Soft Revocation vs Expiration**: Tokens and sessions store `expires_at` and `revoked_at` to distinguish between expired and explicitly revoked credentials.
5. **Transactional Integrity**: Multi-table operations (e.g. Household creation + Owner membership assignment, or User registration + session setup) execute within atomic MySQL transactions (`START TRANSACTION`, `COMMIT`, `ROLLBACK`).

---

## 2. Phase 3 Implemented Schemas

### A. Authentication & User Management

#### 1. `users`
Core user identity records.
```sql
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY, -- UUID v4
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  email_verified_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_email (email),
  INDEX idx_users_is_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

#### 2. `user_sessions`
Active refresh token sessions supporting refresh token rotation and revocation.
```sql
CREATE TABLE IF NOT EXISTS user_sessions (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  refresh_token_hash VARCHAR(64) NOT NULL UNIQUE, -- SHA-256 hash of refresh token
  ip_address VARCHAR(45) NULL,
  user_agent VARCHAR(500) NULL,
  expires_at TIMESTAMP NOT NULL,
  revoked_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_sessions_user (user_id),
  INDEX idx_user_sessions_hash (refresh_token_hash),
  INDEX idx_user_sessions_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

#### 3. `password_reset_tokens`
Time-limited single-use tokens for password recovery.
```sql
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  token_hash VARCHAR(64) NOT NULL UNIQUE, -- SHA-256
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_pwd_reset_user (user_id),
  INDEX idx_pwd_reset_token (token_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

#### 4. `email_verification_tokens`
Time-limited single-use tokens for email address verification.
```sql
CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  token_hash VARCHAR(64) NOT NULL UNIQUE, -- SHA-256
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_email_verify_user (user_id),
  INDEX idx_email_verify_token (token_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

---

### B. Household Management & Access Control

#### 5. `households`
Top-level multi-tenant context for domestic assets and users.
```sql
CREATE TABLE IF NOT EXISTS households (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  address VARCHAR(255) NULL,
  timezone VARCHAR(50) NOT NULL DEFAULT 'UTC',
  created_by VARCHAR(36) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_households_created_by (created_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

#### 6. `household_members`
User membership and role assignment within a specific household context.
Roles: `OWNER`, `ADMIN`, `MEMBER`.
```sql
CREATE TABLE IF NOT EXISTS household_members (
  id VARCHAR(36) PRIMARY KEY,
  household_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  role ENUM('OWNER', 'ADMIN', 'MEMBER') NOT NULL DEFAULT 'MEMBER',
  joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_household_user (household_id, user_id),
  INDEX idx_members_household (household_id),
  INDEX idx_members_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

#### 7. `household_invitations`
Invitations sent to prospective members.
```sql
CREATE TABLE IF NOT EXISTS household_invitations (
  id VARCHAR(36) PRIMARY KEY,
  household_id VARCHAR(36) NOT NULL,
  invited_email VARCHAR(255) NOT NULL,
  invited_by VARCHAR(36) NOT NULL,
  role ENUM('ADMIN', 'MEMBER') NOT NULL DEFAULT 'MEMBER',
  invitation_token_hash VARCHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMP NOT NULL,
  accepted_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
  FOREIGN KEY (invited_by) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_invitations_household (household_id),
  INDEX idx_invitations_email (invited_email),
  INDEX idx_invitations_token (invitation_token_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

---

## 3. Future Domain Schemas (Planned Specifications)

### C. Appliance Management
- **`appliances`**: `id`, `household_id`, `category_id`, `name`, `brand`, `model_number`, `serial_number`, `purchase_date`, `warranty_expiry`, `room_location`, `status`, `notes`.
- **`appliance_categories`**: `id`, `name`, `icon_name`, `description`.
- **`appliance_documents`**: Links documents to appliances (`appliance_id`, `document_id`, `doc_type`).
- **`appliance_warranties`**: Detailed warranty policy, provider contact, terms, coverage notes.
- **`appliance_service_history`**: Log of services, part replacements, technician visits, and costs.
- **`appliance_maintenance_records`**: Periodic routine checks (e.g., filter replacement, coil cleaning).

### D. Bills & Expenses
- **`bills`**: `id`, `household_id`, `category_id`, `provider`, `account_number`, `amount_due`, `due_date`, `status` (`PENDING`, `PAID`, `OVERDUE`).
- **`bill_categories`**: `id`, `name` (Electricity, Water, Gas, Internet, Trash, HOA).
- **`household_expenses`**: Granular one-off or recurring household expense items.
- **`subscriptions`**: Recurring SaaS/utility subscriptions with billing cycles and auto-renew dates.
- **`payment_records`**: Proof of payment, transaction reference, amount paid, paid_at.

### E. Documents
- **`documents`**: `id`, `household_id`, `title`, `category` (`INVOICE`, `WARRANTY`, `MANUAL`, `REPORT`), `file_path` (local storage initially), `file_size_bytes`, `mime_type`.
- **`document_versions`**: Historical versions and updates of modified documents.

### F. Maintenance & Repairs
- **`maintenance_tasks`**: Reusable task templates (e.g. smoke detector test, gutter cleaning).
- **`maintenance_schedules`**: Recurrence rules (monthly, quarterly, annual) with upcoming due dates.
- **`repair_requests`**: Logged repair tickets, description, severity (`LOW`, `MEDIUM`, `HIGH`, `EMERGENCY`), status (`REPORTED`, `QUOTED`, `IN_PROGRESS`, `COMPLETED`).
- **`repair_quotes`**: Contractor estimates, labor, materials, approval status.
- **`service_providers`**: Contractor address book, trade, phone, license number.
- **`service_provider_reviews`**: Household internal rating and feedback on technicians.

### G. Household Tasks
- **`household_tasks`**: `id`, `household_id`, `title`, `description`, `priority`, `status` (`TODO`, `IN_PROGRESS`, `DONE`), `due_date`.
- **`task_assignments`**: Assigns specific household members to a task.
- **`task_comments`**: Collaboration comments and completion notes.

### H. Reminders & Notifications
- **`reminders`**: Scheduled triggers for bills, maintenance, and warranty expirations.
- **`notification_preferences`**: Per-user notification channels and alert thresholds.
- **`notification_logs`**: History of delivered alerts.

### I. Future AI Microservice Integration
*(Reserved for future AI / RAG phases – embeddings will be stored in Qdrant)*
- **`conversations`**: Household AI chat threads.
- **`conversation_messages`**: Chat history, user prompts, and agent responses.
- **`agent_execution_logs`**: Tool calls, reasoning logs, and structured outputs.
- **`household_memory`**: Learned household preferences, equipment rules, and contractor notes.
- **`document_processing_jobs`**: OCR / invoice extraction background processing queue.
- **`ai_usage_records`**: Token consumption and latency telemetry.
