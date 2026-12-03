import { pool } from "../middleware/db.js";

const schemaStatements = [
  `ALTER TABLE users
   ADD COLUMN IF NOT EXISTS employment_status VARCHAR(12) NOT NULL DEFAULT 'ACTIVE'`,
  `ALTER TABLE users
   ADD COLUMN IF NOT EXISTS reporting_manager_id INTEGER REFERENCES users(id) ON DELETE SET NULL`,
  `ALTER TABLE users
   ADD COLUMN IF NOT EXISTS offer_letter_id INTEGER`,
  `DO $$
   BEGIN
     IF to_regclass('offer_letters') IS NOT NULL THEN
       ALTER TABLE offer_letters ADD COLUMN IF NOT EXISTS status VARCHAR(15) NOT NULL DEFAULT 'ISSUED';
       ALTER TABLE offer_letters ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ;
       ALTER TABLE offer_letters ADD COLUMN IF NOT EXISTS employee_id INTEGER;
     END IF;
   END $$`,
  `CREATE TABLE IF NOT EXISTS checklist_templates (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(20) NOT NULL CHECK (type IN ('onboarding', 'offboarding')),
    description TEXT,
    department VARCHAR(100),
    is_active BOOLEAN DEFAULT TRUE,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS checklist_items (
    id SERIAL PRIMARY KEY,
    template_id INTEGER REFERENCES checklist_templates(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    category VARCHAR(100),
    order_index INTEGER DEFAULT 0,
    is_required BOOLEAN DEFAULT TRUE,
    default_assignee VARCHAR(100),
    stage INTEGER DEFAULT 1,
    stage_name VARCHAR(100),
    responsible_party VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW()
  )`,
  `ALTER TABLE checklist_items ADD COLUMN IF NOT EXISTS stage INTEGER DEFAULT 1`,
  `ALTER TABLE checklist_items ADD COLUMN IF NOT EXISTS stage_name VARCHAR(100)`,
  `ALTER TABLE checklist_items ADD COLUMN IF NOT EXISTS responsible_party VARCHAR(100)`,
  `CREATE TABLE IF NOT EXISTS employee_checklists (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    template_id INTEGER REFERENCES checklist_templates(id) ON DELETE SET NULL,
    type VARCHAR(20) NOT NULL CHECK (type IN ('onboarding', 'offboarding')),
    status VARCHAR(20) DEFAULT 'not_started'
      CHECK (status IN ('not_started', 'in_progress', 'completed', 'on_hold')),
    assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    assigned_date DATE DEFAULT CURRENT_DATE,
    start_date DATE,
    due_date DATE,
    completion_date DATE,
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS employee_checklist_items (
    id SERIAL PRIMARY KEY,
    employee_checklist_id INTEGER REFERENCES employee_checklists(id) ON DELETE CASCADE,
    checklist_item_id INTEGER REFERENCES checklist_items(id) ON DELETE CASCADE,
    status VARCHAR(20) DEFAULT 'pending'
      CHECK (status IN ('pending', 'in_progress', 'completed', 'skipped')),
    assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
    completed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    completed_at TIMESTAMP,
    notes TEXT,
    attachments JSONB,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS employee_assets (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    asset_name VARCHAR(255) NOT NULL,
    asset_type VARCHAR(100),
    serial_number VARCHAR(100),
    asset_id VARCHAR(100),
    tag_number VARCHAR(50),
    imei VARCHAR(50),
    phone_number VARCHAR(20),
    condition VARCHAR(50),
    condition_notes TEXT,
    notes TEXT,
    status VARCHAR(20) DEFAULT 'assigned',
    assigned_date DATE DEFAULT CURRENT_DATE,
    returned_date DATE,
    assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    returned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    checklist_item_id INTEGER REFERENCES employee_checklist_items(id) ON DELETE SET NULL,
    deduct_cost BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
  )`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS serial_number VARCHAR(100)`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS asset_id VARCHAR(100)`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS tag_number VARCHAR(50)`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS imei VARCHAR(50)`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS phone_number VARCHAR(20)`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS condition VARCHAR(50)`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS condition_notes TEXT`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS notes TEXT`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS returned_date DATE`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS returned_by INTEGER REFERENCES users(id) ON DELETE SET NULL`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS checklist_item_id INTEGER REFERENCES employee_checklist_items(id) ON DELETE SET NULL`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS deduct_cost BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE employee_assets ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`,
  `DO $$
   BEGIN
     IF NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conrelid = 'employee_assets'::regclass
         AND conname = 'employee_assets_status_check'
         AND pg_get_constraintdef(oid) ILIKE '%not_assigned%'
     ) THEN
       ALTER TABLE employee_assets DROP CONSTRAINT IF EXISTS employee_assets_status_check;
       ALTER TABLE employee_assets
         ADD CONSTRAINT employee_assets_status_check
         CHECK (status IN ('not_assigned', 'assigned', 'returned', 'lost', 'damaged')) NOT VALID;
     END IF;
   END $$`,
  `CREATE TABLE IF NOT EXISTS employee_access (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    access_type VARCHAR(100) NOT NULL,
    access_level VARCHAR(100),
    status VARCHAR(20) DEFAULT 'pending',
    provisioned_date DATE,
    revoked_date DATE,
    access_details JSONB,
    checklist_item_id INTEGER REFERENCES employee_checklist_items(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS document_acknowledgments (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    document_name VARCHAR(255) NOT NULL,
    document_type VARCHAR(100),
    document_url TEXT,
    acknowledged BOOLEAN DEFAULT FALSE,
    acknowledged_at TIMESTAMP,
    acknowledged_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    checklist_item_id INTEGER REFERENCES employee_checklist_items(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS employee_handovers (
    id SERIAL PRIMARY KEY,
    from_employee_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    to_employee_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    handover_type VARCHAR(100),
    handover_details TEXT,
    status VARCHAR(20) DEFAULT 'pending',
    due_date DATE,
    completed_date DATE,
    checklist_item_id INTEGER REFERENCES employee_checklist_items(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS lifecycle_templates (
    id SERIAL PRIMARY KEY,
    type VARCHAR(12) NOT NULL CHECK (type IN ('ONBOARDING', 'OFFBOARD')),
    branch VARCHAR(100),
    title VARCHAR(255) NOT NULL,
    category VARCHAR(100),
    assignee_role VARCHAR(20) NOT NULL
      CHECK (assignee_role IN ('EMPLOYEE', 'HR', 'IT', 'FINANCE', 'MANAGER')),
    due_offset_days INTEGER DEFAULT 0,
    is_required BOOLEAN DEFAULT TRUE,
    sort_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS lifecycle_cases (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(12) NOT NULL CHECK (type IN ('ONBOARDING', 'OFFBOARD')),
    status VARCHAR(12) NOT NULL DEFAULT 'OPEN'
      CHECK (status IN ('OPEN', 'COMPLETED', 'CANCELLED')),
    anchor_date DATE NOT NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `ALTER TABLE lifecycle_cases ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`,
  `CREATE TABLE IF NOT EXISTS lifecycle_tasks (
    id SERIAL PRIMARY KEY,
    case_id INTEGER NOT NULL REFERENCES lifecycle_cases(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    category VARCHAR(100),
    assignee_role VARCHAR(20) NOT NULL
      CHECK (assignee_role IN ('EMPLOYEE', 'HR', 'IT', 'FINANCE', 'MANAGER')),
    assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    due_date DATE,
    is_required BOOLEAN DEFAULT TRUE,
    status VARCHAR(12) NOT NULL DEFAULT 'PENDING'
      CHECK (status IN ('PENDING', 'DONE', 'WAIVED')),
    completed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    completed_at TIMESTAMP,
    remarks TEXT,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `ALTER TABLE lifecycle_tasks ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0`,
  `CREATE TABLE IF NOT EXISTS employee_documents (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_name VARCHAR(255),
    document_type VARCHAR(100) NOT NULL,
    document_number VARCHAR(100),
    issue_date DATE,
    upload_date DATE,
    file_path TEXT,
    notes TEXT,
    verification_notes TEXT,
    verification_status VARCHAR(20) DEFAULT 'pending',
    status VARCHAR(20) DEFAULT 'pending',
    verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    is_custom_document BOOLEAN DEFAULT FALSE,
    created_by INTEGER,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
  )`,
  `ALTER TABLE employee_documents ADD COLUMN IF NOT EXISTS document_name VARCHAR(255)`,
  `ALTER TABLE employee_documents ADD COLUMN IF NOT EXISTS issue_date DATE`,
  `ALTER TABLE employee_documents ADD COLUMN IF NOT EXISTS verification_notes TEXT`,
  `ALTER TABLE employee_documents ADD COLUMN IF NOT EXISTS verification_status VARCHAR(20) DEFAULT 'pending'`,
  `ALTER TABLE employee_documents ADD COLUMN IF NOT EXISTS verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL`,
  `ALTER TABLE employee_documents ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ`,
  `ALTER TABLE employee_documents ADD COLUMN IF NOT EXISTS is_custom_document BOOLEAN DEFAULT FALSE`,
  `CREATE TABLE IF NOT EXISTS employee_system_access (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    system_name VARCHAR(100) NOT NULL,
    email VARCHAR(255),
    password VARCHAR(255),
    role VARCHAR(50),
    status VARCHAR(20) DEFAULT 'pending',
    notes TEXT,
    created_by INTEGER,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS employee_department_setup (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    department VARCHAR(100),
    reporting_manager INTEGER REFERENCES users(id),
    team VARCHAR(255),
    responsibilities JSONB,
    notes TEXT,
    status VARCHAR(20) DEFAULT 'pending',
    created_by INTEGER,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS employee_joining_formalities (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    formality_name VARCHAR(100) NOT NULL,
    formality_type VARCHAR(50),
    status VARCHAR(20) DEFAULT 'pending',
    notes TEXT,
    document_url TEXT,
    acknowledged_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    acknowledged_at TIMESTAMPTZ,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS employee_contacts (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    contact_type VARCHAR(50) NOT NULL,
    contact_value VARCHAR(255) NOT NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`,
  `ALTER TABLE employee_contacts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW()`,
  `CREATE TABLE IF NOT EXISTS employee_section_completion (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    section_id INTEGER NOT NULL,
    section_name VARCHAR(100) NOT NULL,
    is_complete BOOLEAN NOT NULL DEFAULT FALSE,
    completed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_employee_section UNIQUE (employee_id, section_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_checklist_templates_type ON checklist_templates(type)`,
  `CREATE INDEX IF NOT EXISTS idx_checklist_items_template ON checklist_items(template_id)`,
  `CREATE INDEX IF NOT EXISTS idx_employee_checklists_employee ON employee_checklists(employee_id)`,
  `CREATE INDEX IF NOT EXISTS idx_employee_checklist_items_checklist ON employee_checklist_items(employee_checklist_id)`,
  `CREATE INDEX IF NOT EXISTS idx_employee_assets_employee ON employee_assets(employee_id)`,
  `CREATE INDEX IF NOT EXISTS idx_employee_access_employee ON employee_access(employee_id)`,
  `CREATE INDEX IF NOT EXISTS idx_document_acknowledgments_employee ON document_acknowledgments(employee_id)`,
  `CREATE INDEX IF NOT EXISTS idx_employee_handovers_from ON employee_handovers(from_employee_id)`,
  `CREATE INDEX IF NOT EXISTS idx_employee_handovers_to ON employee_handovers(to_employee_id)`,
  `CREATE INDEX IF NOT EXISTS idx_lifecycle_templates_type ON lifecycle_templates(type)`,
  `CREATE INDEX IF NOT EXISTS idx_lifecycle_templates_branch ON lifecycle_templates(branch)`,
  `CREATE INDEX IF NOT EXISTS idx_lifecycle_cases_employee ON lifecycle_cases(employee_id)`,
  `CREATE INDEX IF NOT EXISTS idx_lifecycle_cases_type ON lifecycle_cases(type)`,
  `CREATE INDEX IF NOT EXISTS idx_lifecycle_cases_status ON lifecycle_cases(status)`,
  `CREATE INDEX IF NOT EXISTS idx_lifecycle_tasks_case ON lifecycle_tasks(case_id)`,
  `CREATE INDEX IF NOT EXISTS idx_lifecycle_tasks_status ON lifecycle_tasks(status)`,
  `CREATE INDEX IF NOT EXISTS idx_employee_documents_employee ON employee_documents(employee_id)`,
  `CREATE INDEX IF NOT EXISTS idx_employee_system_access_employee ON employee_system_access(employee_id)`,
  `CREATE INDEX IF NOT EXISTS idx_employee_department_setup_employee ON employee_department_setup(employee_id)`,
  `CREATE INDEX IF NOT EXISTS idx_employee_contacts_employee ON employee_contacts(employee_id)`,
  `CREATE INDEX IF NOT EXISTS idx_section_completion_employee ON employee_section_completion(employee_id)`,
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conrelid = 'lifecycle_cases'::regclass
         AND conname = 'unique_open_case_per_employee_type'
     ) THEN
       ALTER TABLE lifecycle_cases DROP CONSTRAINT unique_open_case_per_employee_type;
     END IF;
   END $$`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_lifecycle_cases_open_emp_type
   ON lifecycle_cases(employee_id, type) WHERE status = 'OPEN'`,
  `INSERT INTO lifecycle_templates
   (type, branch, title, category, assignee_role, due_offset_days, is_required, sort_order)
   SELECT seed.type, NULL, seed.title, seed.category, seed.assignee_role,
          seed.due_offset_days, TRUE, seed.sort_order
   FROM (VALUES
     ('ONBOARDING', 'Complete employee profile', 'Employee Profile', 'EMPLOYEE', 0, 1),
     ('ONBOARDING', 'Upload ID proofs (Aadhaar, PAN)', 'Documents', 'EMPLOYEE', 2, 2),
     ('ONBOARDING', 'Accept company policies', 'Documents', 'EMPLOYEE', 3, 3),
     ('ONBOARDING', 'Verify uploaded documents', 'Documents', 'HR', 3, 4),
     ('ONBOARDING', 'Assign manager and shift', 'HR Setup', 'HR', 1, 5),
     ('ONBOARDING', 'Issue offer letter', 'HR Setup', 'HR', 0, 6),
     ('ONBOARDING', 'Create work email', 'IT Setup', 'IT', 2, 7),
     ('ONBOARDING', 'Issue laptop and equipment', 'IT Setup', 'IT', 2, 8),
     ('ONBOARDING', 'Configure software access', 'IT Setup', 'IT', 3, 9),
     ('ONBOARDING', 'Collect bank details', 'Finance', 'FINANCE', 2, 10)
   ) AS seed(type, title, category, assignee_role, due_offset_days, sort_order)
   WHERE NOT EXISTS (
     SELECT 1
     FROM lifecycle_templates existing
     WHERE existing.type = seed.type
       AND existing.branch IS NULL
       AND existing.title = seed.title
   )`,
];

export async function ensureLifecycleSchema() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1, $2)", [58412, 731]);
    for (const statement of schemaStatements) {
      await client.query(statement);
    }
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("[LIFECYCLE_SCHEMA_ROLLBACK_FAILED]", rollbackError.message);
    }
    throw error;
  } finally {
    client.release();
  }
}
