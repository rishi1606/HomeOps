import { pool } from './database.js';

/**
 * Initializes the HomeOps Core Database Schema.
 * Direct SQL via mysql2/promise.
 */
export const initDatabaseSchema = async () => {
  const connection = await pool.getConnection();
  try {
    console.log('[Database] Checking & initializing HomeOps core tables...');

    // 1. users table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(36) PRIMARY KEY,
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
    `);

    // 2. user_sessions table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS user_sessions (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        refresh_token_hash VARCHAR(64) NOT NULL UNIQUE,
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
    `);

    // 3. password_reset_tokens table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        token_hash VARCHAR(64) NOT NULL UNIQUE,
        expires_at TIMESTAMP NOT NULL,
        used_at TIMESTAMP NULL DEFAULT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_pwd_reset_user (user_id),
        INDEX idx_pwd_reset_token (token_hash)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 4. email_verification_tokens table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS email_verification_tokens (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        token_hash VARCHAR(64) NOT NULL UNIQUE,
        expires_at TIMESTAMP NOT NULL,
        used_at TIMESTAMP NULL DEFAULT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_email_verify_user (user_id),
        INDEX idx_email_verify_token (token_hash)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 5. households table (BIGINT UNSIGNED AUTO_INCREMENT)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS households (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        address VARCHAR(500) NULL,
        timezone VARCHAR(100) NOT NULL DEFAULT 'UTC',
        created_by VARCHAR(36) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
        INDEX idx_households_created_by (created_by)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 6. household_members table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS household_members (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        household_id BIGINT UNSIGNED NOT NULL,
        user_id VARCHAR(36) NOT NULL,
        role ENUM('owner', 'admin', 'member') NOT NULL DEFAULT 'member',
        joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE KEY uq_household_user (household_id, user_id),
        INDEX idx_members_household (household_id),
        INDEX idx_members_user (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 7. household_invitations table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS household_invitations (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        household_id BIGINT UNSIGNED NOT NULL,
        invited_email VARCHAR(255) NOT NULL,
        invited_by VARCHAR(36) NOT NULL,
        role ENUM('admin', 'member') NOT NULL DEFAULT 'member',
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
    `);

    // =========================================================================
    // PHASE 5: APPLIANCE MANAGEMENT TABLES
    // =========================================================================

    // 8. appliance_categories table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS appliance_categories (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL UNIQUE,
        description TEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_categories_name (name)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Seed default categories
    await connection.query(`
      INSERT INTO appliance_categories (name, description) VALUES
      ('Kitchen Appliances', 'Refrigerators, microwaves, ovens, dishwashers, and food prep appliances'),
      ('Laundry Appliances', 'Washing machines, dryers, and garment steamers'),
      ('Air Conditioning', 'Air conditioners, HVAC units, air purifiers, and humidifiers'),
      ('Electronics', 'Televisions, audio systems, smart home hubs, and entertainment'),
      ('Home Appliances', 'Vacuum cleaners, water heaters, irons, and room heaters'),
      ('Water Systems', 'Water purifiers, RO systems, softeners, and pressure pumps'),
      ('Other', 'Miscellaneous domestic appliances and utilities')
      ON DUPLICATE KEY UPDATE updated_at = NOW();
    `);

    // 9. appliances table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS appliances (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        household_id BIGINT UNSIGNED NOT NULL,
        category_id BIGINT UNSIGNED NOT NULL,
        name VARCHAR(150) NOT NULL,
        brand VARCHAR(100) NULL,
        model_number VARCHAR(150) NULL,
        serial_number VARCHAR(150) NULL,
        purchase_date DATE NULL,
        purchase_price DECIMAL(12,2) NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        location VARCHAR(150) NULL,
        description TEXT NULL,
        status ENUM('active', 'under_repair', 'retired') NOT NULL DEFAULT 'active',
        created_by VARCHAR(36) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
        FOREIGN KEY (category_id) REFERENCES appliance_categories(id) ON DELETE RESTRICT,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
        INDEX idx_appliances_household (household_id),
        INDEX idx_appliances_category (category_id),
        INDEX idx_appliances_status (status),
        INDEX idx_appliances_name (name),
        INDEX idx_appliances_purchase_date (purchase_date)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 10. appliance_warranties table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS appliance_warranties (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        appliance_id BIGINT UNSIGNED NOT NULL,
        warranty_type ENUM('manufacturer', 'extended', 'other') NOT NULL DEFAULT 'manufacturer',
        provider VARCHAR(150) NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        warranty_notes TEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (appliance_id) REFERENCES appliances(id) ON DELETE CASCADE,
        INDEX idx_warranties_appliance (appliance_id),
        INDEX idx_warranties_end_date (end_date)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 11. appliance_service_history table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS appliance_service_history (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        appliance_id BIGINT UNSIGNED NOT NULL,
        service_date DATE NOT NULL,
        service_type VARCHAR(100) NOT NULL,
        service_provider VARCHAR(150) NULL,
        description TEXT NULL,
        service_cost DECIMAL(12,2) NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        next_service_date DATE NULL,
        created_by VARCHAR(36) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (appliance_id) REFERENCES appliances(id) ON DELETE CASCADE,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
        INDEX idx_service_appliance (appliance_id),
        INDEX idx_service_date (service_date)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    console.log('[Database] Phase 5 Appliance Management tables successfully verified/created.');

    // =========================================================================
    // PHASE 6: DOCUMENT MANAGEMENT TABLE
    // =========================================================================

    // 12. documents table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS documents (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        household_id BIGINT UNSIGNED NOT NULL,
        appliance_id BIGINT UNSIGNED NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NULL,
        category VARCHAR(50) NOT NULL,
        original_filename VARCHAR(255) NOT NULL,
        stored_filename VARCHAR(255) NOT NULL UNIQUE,
        storage_path VARCHAR(500) NOT NULL,
        mime_type VARCHAR(150) NOT NULL,
        file_extension VARCHAR(20) NULL,
        file_size BIGINT UNSIGNED NOT NULL,
        uploaded_by VARCHAR(36) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
        FOREIGN KEY (appliance_id) REFERENCES appliances(id) ON DELETE SET NULL,
        FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_documents_household (household_id),
        INDEX idx_documents_appliance (appliance_id),
        INDEX idx_documents_category (category),
        INDEX idx_documents_uploaded_by (uploaded_by),
        INDEX idx_documents_title (title)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    console.log('[Database] Phase 6 Document Management table successfully verified/created.');

    // =========================================================================
    // PHASE 7: BILLS & EXPENSE MANAGEMENT TABLES
    // =========================================================================

    // 13. bill_categories table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS bill_categories (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL UNIQUE,
        description TEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_bill_categories_name (name)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Seed bill categories
    await connection.query(`
      INSERT INTO bill_categories (name, description) VALUES
      ('Electricity', 'Power and electric utility bills'),
      ('Water', 'Municipal water and sewage utility bills'),
      ('Gas', 'Piped gas and LPG cylinder refills'),
      ('Internet', 'Broadband fiber, Wi-Fi, and cellular data connections'),
      ('Rent', 'Monthly home rent or lease payments'),
      ('Maintenance', 'Apartment/society maintenance and amenity charges'),
      ('Insurance', 'Home, property, health, or vehicle insurance premiums'),
      ('Other', 'Miscellaneous household recurring bills')
      ON DUPLICATE KEY UPDATE updated_at = NOW();
    `);

    // 14. bills table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS bills (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        household_id BIGINT UNSIGNED NOT NULL,
        category_id BIGINT UNSIGNED NOT NULL,
        title VARCHAR(200) NOT NULL,
        provider_name VARCHAR(200) NULL,
        bill_number VARCHAR(150) NULL,
        amount DECIMAL(12,2) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        billing_period_start DATE NULL,
        billing_period_end DATE NULL,
        issue_date DATE NULL,
        due_date DATE NULL,
        status ENUM('unpaid', 'paid', 'overdue', 'cancelled') NOT NULL DEFAULT 'unpaid',
        notes TEXT NULL,
        created_by VARCHAR(36) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
        FOREIGN KEY (category_id) REFERENCES bill_categories(id) ON DELETE RESTRICT,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_bills_household (household_id),
        INDEX idx_bills_category (category_id),
        INDEX idx_bills_due_date (due_date),
        INDEX idx_bills_status (status),
        INDEX idx_bills_title (title)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 15. bill_payments table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS bill_payments (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        bill_id BIGINT UNSIGNED NOT NULL,
        amount_paid DECIMAL(12,2) NOT NULL,
        payment_date DATE NOT NULL,
        payment_method VARCHAR(50) NULL,
        transaction_reference VARCHAR(150) NULL,
        notes TEXT NULL,
        recorded_by VARCHAR(36) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE CASCADE,
        FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_payments_bill (bill_id),
        INDEX idx_payments_date (payment_date)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 16. expense_categories table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS expense_categories (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL UNIQUE,
        description TEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_expense_categories_name (name)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Seed expense categories
    await connection.query(`
      INSERT INTO expense_categories (name, description) VALUES
      ('Groceries', 'Food items, fresh vegetables, dairy, and household provisions'),
      ('Household Supplies', 'Detergents, paper goods, toiletries, and cleaning agents'),
      ('Repairs', 'Home maintenance, plumbing, electrical, and appliance fixes'),
      ('Furniture', 'Furnishings, decor, storage units, and mattresses'),
      ('Cleaning', 'Deep cleaning, pest control, and housekeeping services'),
      ('Transportation', 'Fuel, transit passes, tolls, and parking expenses'),
      ('Shopping', 'Clothing, hardware, kitchenware, and general shopping'),
      ('Other', 'Miscellaneous domestic expenses')
      ON DUPLICATE KEY UPDATE updated_at = NOW();
    `);

    // 17. household_expenses table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS household_expenses (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        household_id BIGINT UNSIGNED NOT NULL,
        category_id BIGINT UNSIGNED NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NULL,
        amount DECIMAL(12,2) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        expense_date DATE NOT NULL,
        payment_method VARCHAR(50) NULL,
        vendor_name VARCHAR(200) NULL,
        recorded_by VARCHAR(36) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
        FOREIGN KEY (category_id) REFERENCES expense_categories(id) ON DELETE RESTRICT,
        FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_expenses_household (household_id),
        INDEX idx_expenses_category (category_id),
        INDEX idx_expenses_date (expense_date),
        INDEX idx_expenses_title (title)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 18. subscriptions table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS subscriptions (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        household_id BIGINT UNSIGNED NOT NULL,
        name VARCHAR(200) NOT NULL,
        provider VARCHAR(200) NULL,
        amount DECIMAL(12,2) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        billing_cycle ENUM('monthly', 'quarterly', 'yearly', 'custom') NOT NULL DEFAULT 'monthly',
        start_date DATE NOT NULL,
        next_billing_date DATE NULL,
        end_date DATE NULL,
        status ENUM('active', 'paused', 'cancelled') NOT NULL DEFAULT 'active',
        notes TEXT NULL,
        created_by VARCHAR(36) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_subscriptions_household (household_id),
        INDEX idx_subscriptions_status (status),
        INDEX idx_subscriptions_next_billing (next_billing_date)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    console.log('[Database] Phase 7 Bills & Expense Management tables successfully verified/created.');

    // =========================================================================
    // PHASE 8: MAINTENANCE & REPAIRS TABLES
    // =========================================================================

    // 19. service_providers table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS service_providers (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        household_id BIGINT UNSIGNED NOT NULL,
        name VARCHAR(200) NOT NULL,
        business_name VARCHAR(200) NULL,
        phone VARCHAR(50) NULL,
        email VARCHAR(255) NULL,
        service_type VARCHAR(100) NOT NULL,
        address VARCHAR(500) NULL,
        notes TEXT NULL,
        created_by VARCHAR(36) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
        INDEX idx_providers_household (household_id),
        INDEX idx_providers_name (name),
        INDEX idx_providers_service_type (service_type)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 20. maintenance_schedules table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS maintenance_schedules (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        household_id BIGINT UNSIGNED NOT NULL,
        appliance_id BIGINT UNSIGNED NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NULL,
        frequency ENUM('monthly', 'quarterly', 'half_yearly', 'yearly', 'custom') NOT NULL,
        interval_value INT NULL,
        interval_unit ENUM('days', 'weeks', 'months', 'years') NULL,
        start_date DATE NOT NULL,
        next_due_date DATE NOT NULL,
        end_date DATE NULL,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_by VARCHAR(36) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
        FOREIGN KEY (appliance_id) REFERENCES appliances(id) ON DELETE SET NULL,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
        INDEX idx_maint_sched_household (household_id),
        INDEX idx_maint_sched_next_due (next_due_date),
        INDEX idx_maint_sched_active (is_active),
        INDEX idx_maint_sched_appliance (appliance_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 21. maintenance_tasks table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS maintenance_tasks (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        household_id BIGINT UNSIGNED NOT NULL,
        appliance_id BIGINT UNSIGNED NULL,
        schedule_id BIGINT UNSIGNED NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NULL,
        maintenance_type VARCHAR(100) NOT NULL DEFAULT 'routine',
        scheduled_date DATE NOT NULL,
        completed_date DATE NULL,
        status ENUM('pending', 'in_progress', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
        priority ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium',
        assigned_to VARCHAR(36) NULL,
        created_by VARCHAR(36) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
        FOREIGN KEY (appliance_id) REFERENCES appliances(id) ON DELETE SET NULL,
        FOREIGN KEY (schedule_id) REFERENCES maintenance_schedules(id) ON DELETE SET NULL,
        FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
        INDEX idx_maint_tasks_household (household_id),
        INDEX idx_maint_tasks_scheduled (scheduled_date),
        INDEX idx_maint_tasks_status (status),
        INDEX idx_maint_tasks_priority (priority),
        INDEX idx_maint_tasks_appliance (appliance_id),
        INDEX idx_maint_tasks_schedule (schedule_id),
        INDEX idx_maint_tasks_assigned (assigned_to)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 22. repair_requests table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS repair_requests (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        household_id BIGINT UNSIGNED NOT NULL,
        appliance_id BIGINT UNSIGNED NULL,
        service_provider_id BIGINT UNSIGNED NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NULL,
        issue_type VARCHAR(100) NULL,
        priority ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium',
        status ENUM('open', 'assigned', 'quoted', 'approved', 'in_progress', 'completed', 'cancelled') NOT NULL DEFAULT 'open',
        reported_date DATE NOT NULL,
        scheduled_date DATE NULL,
        completed_date DATE NULL,
        estimated_cost DECIMAL(12,2) NULL,
        actual_cost DECIMAL(12,2) NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        created_by VARCHAR(36) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
        FOREIGN KEY (appliance_id) REFERENCES appliances(id) ON DELETE SET NULL,
        FOREIGN KEY (service_provider_id) REFERENCES service_providers(id) ON DELETE SET NULL,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
        INDEX idx_repairs_household (household_id),
        INDEX idx_repairs_appliance (appliance_id),
        INDEX idx_repairs_provider (service_provider_id),
        INDEX idx_repairs_status (status),
        INDEX idx_repairs_priority (priority),
        INDEX idx_repairs_reported_date (reported_date)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 23. repair_quotes table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS repair_quotes (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        repair_request_id BIGINT UNSIGNED NOT NULL,
        service_provider_id BIGINT UNSIGNED NOT NULL,
        amount DECIMAL(12,2) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        description TEXT NULL,
        estimated_completion_days INT NULL,
        validity_date DATE NULL,
        status ENUM('received', 'selected', 'rejected', 'expired') NOT NULL DEFAULT 'received',
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (repair_request_id) REFERENCES repair_requests(id) ON DELETE CASCADE,
        FOREIGN KEY (service_provider_id) REFERENCES service_providers(id) ON DELETE RESTRICT,
        INDEX idx_quotes_repair (repair_request_id),
        INDEX idx_quotes_provider (service_provider_id),
        INDEX idx_quotes_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Ensure appliance_service_history has repair_request_id column for clean idempotency
    const [cols] = await connection.query(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'appliance_service_history'
        AND COLUMN_NAME = 'repair_request_id';
    `);
    if (cols.length === 0) {
      await connection.query(`
        ALTER TABLE appliance_service_history
        ADD COLUMN repair_request_id BIGINT UNSIGNED NULL;
      `);
      await connection.query(`
        ALTER TABLE appliance_service_history
        ADD INDEX idx_service_repair_request (repair_request_id);
      `);
    }

    console.log('[Database] Phase 8 Maintenance & Repairs tables successfully verified/created.');

    // =========================================================================
    // PHASE 9: HOUSEHOLD TASKS & REMINDERS TABLES
    // =========================================================================

    // 24. household_tasks table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS household_tasks (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        household_id BIGINT UNSIGNED NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NULL,
        status ENUM('pending', 'in_progress', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
        priority ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium',
        due_date DATE NULL,
        completed_at TIMESTAMP NULL DEFAULT NULL,
        completed_by VARCHAR(36) NULL,
        created_by VARCHAR(36) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
        FOREIGN KEY (completed_by) REFERENCES users(id) ON DELETE SET NULL,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
        INDEX idx_household_tasks_household (household_id),
        INDEX idx_household_tasks_status (status),
        INDEX idx_household_tasks_due_date (due_date),
        INDEX idx_household_tasks_priority (priority),
        INDEX idx_household_tasks_created_by (created_by)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 25. task_assignments table (supports multiple members per task, prevents duplicates)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS task_assignments (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        task_id BIGINT UNSIGNED NOT NULL,
        user_id VARCHAR(36) NOT NULL,
        assigned_by VARCHAR(36) NOT NULL,
        assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (task_id) REFERENCES household_tasks(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE RESTRICT,
        UNIQUE KEY uq_task_user (task_id, user_id),
        INDEX idx_task_assign_task (task_id),
        INDEX idx_task_assign_user (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 26. task_comments table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS task_comments (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        task_id BIGINT UNSIGNED NOT NULL,
        user_id VARCHAR(36) NOT NULL,
        comment TEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (task_id) REFERENCES household_tasks(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_task_comments_task (task_id),
        INDEX idx_task_comments_user (user_id),
        INDEX idx_task_comments_created (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 27. reminders table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS reminders (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        household_id BIGINT UNSIGNED NOT NULL,
        task_id BIGINT UNSIGNED NULL,
        title VARCHAR(200) NOT NULL,
        reminder_date DATE NOT NULL,
        reminder_time VARCHAR(10) NULL,
        status ENUM('pending', 'completed', 'dismissed') NOT NULL DEFAULT 'pending',
        notes TEXT NULL,
        created_by VARCHAR(36) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
        FOREIGN KEY (task_id) REFERENCES household_tasks(id) ON DELETE SET NULL,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
        INDEX idx_reminders_household (household_id),
        INDEX idx_reminders_task (task_id),
        INDEX idx_reminders_date (reminder_date),
        INDEX idx_reminders_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    console.log('[Database] Phase 9 Household Tasks & Reminders tables successfully verified/created.');

    // 28. ai_conversations table (Persistent HomeOps AI chat threads)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS ai_conversations (
        id VARCHAR(80) PRIMARY KEY,
        household_id BIGINT UNSIGNED NOT NULL,
        user_id VARCHAR(36) NOT NULL,
        title VARCHAR(200) NOT NULL DEFAULT 'New Conversation',
        last_message_preview VARCHAR(255) NULL,
        message_count INT UNSIGNED NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_ai_conv_user_hh (household_id, user_id, updated_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 29. ai_messages table (Stores messages and UI card metadata)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS ai_messages (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        conversation_id VARCHAR(80) NOT NULL,
        role ENUM('user', 'assistant') NOT NULL,
        content TEXT NOT NULL,
        metadata_json JSON NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE,
        INDEX idx_ai_msg_conv (conversation_id, id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    console.log('[Database] AI Conversation History tables successfully verified/created.');
    return { success: true };
  } catch (error) {
    console.error('[Database] Schema initialization error:', error.message);
    throw error;
  } finally {
    connection.release();
  }
};

// Standalone execution support: `node src/config/initDb.js`
if (process.argv[1] && process.argv[1].endsWith('initDb.js')) {
  initDatabaseSchema()
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error(err);
      await pool.end();
      process.exit(1);
    });
}
