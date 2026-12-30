-- ============================================================================
-- NÚCLEO ERP VE — ESQUEMA POSTGRESQL MULTI-TENANT (VEN-NIF + SENIAT PA 00093)
-- ============================================================================
-- Reglas clave:
-- 1. Multi-tenant estricto por tenant_id en todas las tablas.
-- 2. Inmutabilidad fiscal: las facturas emitidas nunca se borran (solo NC).
-- 3. Bimoneda nativa: moneda funcional (USD) + moneda legal (VES) + tasa BCV.
-- 4. Conservación legal 10 años (bóveda fiscal + audit_logs).

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------- M9: TENANTS, ROLES (RBAC) Y AUDITORÍA INMUTABLE ----------
CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rif VARCHAR(20) NOT NULL UNIQUE,
  legal_name VARCHAR(200) NOT NULL,
  fiscal_address TEXT NOT NULL,
  is_special_taxpayer BOOLEAN NOT NULL DEFAULT FALSE, -- SPE: aplica IGTF 3% y Retención IVA 75%/100%
  industry_profile VARCHAR(50) NOT NULL DEFAULT 'retail', -- Capa 0: retail, restaurant, services, b2b
  fiscal_provider VARCHAR(40) NOT NULL DEFAULT 'CG_IMPRENTA',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE roles_rbac (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  name VARCHAR(60) NOT NULL,
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE (tenant_id, name)
);

CREATE TABLE audit_logs (
  id BIGSERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  actor_id UUID,
  module VARCHAR(40) NOT NULL,
  action VARCHAR(80) NOT NULL,
  entity_id VARCHAR(80) NOT NULL,
  payload_hash CHAR(64) NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------- CAPA 0: WORKFLOWS PERSONALIZABLES POR RUBRO ----------
CREATE TABLE workflow_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  industry VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  stages JSONB NOT NULL, -- Ej: ["COTIZACION", "ORDEN_TRABAJO", "LISTO_FACTURAR"]
  active BOOLEAN NOT NULL DEFAULT TRUE
);

-- ---------- M1: INVENTARIO, RECETAS (BOM) Y KARDEX ----------
CREATE TABLE warehouses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  code VARCHAR(20) NOT NULL,
  name VARCHAR(100) NOT NULL,
  UNIQUE (tenant_id, code)
);

CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  sku VARCHAR(40) NOT NULL, -- Obligatorio Art. 9.2 PA 00093 (Código de operación)
  name VARCHAR(200) NOT NULL,
  product_type VARCHAR(20) NOT NULL DEFAULT 'GOOD', -- GOOD | SERVICE | RECIPE_BOM
  tax_rate NUMERIC(5,2) NOT NULL DEFAULT 16.00, -- 0.00 = Exento (E), 8.00, 16.00
  avg_cost_usd NUMERIC(14,4) NOT NULL DEFAULT 0,
  sale_price_usd NUMERIC(14,4) NOT NULL DEFAULT 0,
  min_stock NUMERIC(14,4) NOT NULL DEFAULT 0,
  current_stock NUMERIC(14,4) NOT NULL DEFAULT 0,
  UNIQUE (tenant_id, sku)
);

CREATE TABLE product_bom_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  parent_product_id UUID NOT NULL REFERENCES products(id),
  component_product_id UUID NOT NULL REFERENCES products(id),
  quantity NUMERIC(14,4) NOT NULL
);

CREATE TABLE kardex_movements (
  id BIGSERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  product_id UUID NOT NULL REFERENCES products(id),
  movement_type VARCHAR(30) NOT NULL, -- SALE_OUT | PURCHASE_IN | CREDIT_NOTE_IN | MERMA | ADJUSTMENT
  reference_doc VARCHAR(60) NOT NULL,
  quantity NUMERIC(14,4) NOT NULL,
  unit_cost_usd NUMERIC(14,4) NOT NULL,
  exchange_rate_bcv NUMERIC(14,4) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------- M2 & M3: VENTAS Y BÓVEDA FISCAL DIGITAL SENIAT (10 AÑOS) ----------
CREATE TABLE fiscal_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  doc_type VARCHAR(25) NOT NULL, -- INVOICE | CREDIT_NOTE | DEBIT_NOTE | DELIVERY_GUIDE
  series VARCHAR(10) NOT NULL DEFAULT 'A',
  doc_number VARCHAR(30) NOT NULL,
  control_number VARCHAR(20), -- Formato 00-XXXXXXXX (Art. 9.1 PA 00093)
  control_range VARCHAR(80),
  provider_used VARCHAR(40) NOT NULL, -- CG_IMPRENTA | THE_FACTORY_HKA | SENIAT_DIRECT_API | CONTINGENCY
  issue_date_ddmmaaaa CHAR(8) NOT NULL,
  issue_time_hhmmss VARCHAR(15) NOT NULL,
  customer_rif VARCHAR(20) NOT NULL,
  customer_name VARCHAR(200) NOT NULL,
  exchange_rate_bcv NUMERIC(14,4) NOT NULL,
  exempt_amount_ves NUMERIC(18,2) NOT NULL DEFAULT 0,
  taxable_base_ves NUMERIC(18,2) NOT NULL DEFAULT 0,
  iva_amount_ves NUMERIC(18,2) NOT NULL DEFAULT 0,
  igtf_amount_ves NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_ves NUMERIC(18,2) NOT NULL,
  total_usd NUMERIC(18,2) NOT NULL,
  reference_doc_id UUID REFERENCES fiscal_documents(id), -- Obligatorio para NC/ND (Art. 12)
  status VARCHAR(20) NOT NULL DEFAULT 'ISSUED', -- ISSUED | CREDITED | PENDING_CONTINGENCY_UPLOAD
  pdf_sha256 CHAR(64),
  raw_provider_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, doc_type, series, doc_number)
);

-- ---------- M4: COMPRAS Y RETENCIONES IVA/ISLR (14 DÍGITOS ART. 18) ----------
CREATE TABLE tax_retentions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  retention_type VARCHAR(10) NOT NULL, -- IVA | ISLR
  voucher_number CHAR(14) NOT NULL, -- AAAAMMSSSSSSSS (Art. 18 PA 00093)
  supplier_rif VARCHAR(20) NOT NULL,
  supplier_name VARCHAR(200) NOT NULL,
  supplier_invoice_no VARCHAR(40) NOT NULL,
  supplier_control_no VARCHAR(30) NOT NULL,
  tax_period CHAR(6) NOT NULL, -- AAAAMM
  base_ves NUMERIC(18,2) NOT NULL,
  tax_ves NUMERIC(18,2) NOT NULL,
  retained_ves NUMERIC(18,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, retention_type, voucher_number)
);

-- ---------- M5: TESORERÍA, CXC/CXP Y DIFERENCIAL CAMBIARIO ----------
CREATE TABLE treasury_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  code VARCHAR(20) NOT NULL,
  name VARCHAR(100) NOT NULL,
  currency CHAR(3) NOT NULL, -- VES | USD | EUR
  balance NUMERIC(18,2) NOT NULL DEFAULT 0,
  UNIQUE (tenant_id, code)
);

CREATE TABLE receivables_cxc (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  fiscal_doc_id UUID NOT NULL REFERENCES fiscal_documents(id),
  amount_usd NUMERIC(18,2) NOT NULL,
  origin_bcv_rate NUMERIC(14,4) NOT NULL,
  collected_bcv_rate NUMERIC(14,4),
  fx_differential_ves NUMERIC(18,2) DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN', -- OPEN | COLLECTED
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------- M6: CONTABILIDAD AUTOMÁTICA VEN-NIF ----------
CREATE TABLE chart_of_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  code VARCHAR(20) NOT NULL, -- Ej: 1.1.01, 4.1.01, 5.1.01
  name VARCHAR(120) NOT NULL,
  account_type VARCHAR(20) NOT NULL, -- ASSET | LIABILITY | EQUITY | INCOME | EXPENSE
  UNIQUE (tenant_id, code)
);

CREATE TABLE journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  entry_number VARCHAR(30) NOT NULL,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  concept TEXT NOT NULL,
  source_event VARCHAR(60) NOT NULL,
  source_ref VARCHAR(60) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE journal_lines (
  id BIGSERIAL PRIMARY KEY,
  journal_entry_id UUID NOT NULL REFERENCES journal_entries(id),
  account_code VARCHAR(20) NOT NULL,
  account_name VARCHAR(120) NOT NULL,
  debit_ves NUMERIC(18,2) NOT NULL DEFAULT 0,
  credit_ves NUMERIC(18,2) NOT NULL DEFAULT 0,
  CHECK (debit_ves >= 0 AND credit_ves >= 0)
);

-- ============================================================================
-- EXTENSIÓN ENTERPRISE (20+ EMPLEADOS): CENTROS DE COSTO, TURNOS LOTTT,
-- TAREAS/SLA, APROBACIONES JERÁRQUICAS Y COMISIONES SOBRE COBRO REAL
-- ============================================================================

-- ---------- CENTROS DE COSTO POR SUCURSAL / DEPARTAMENTO ----------
CREATE TABLE cost_centers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  code VARCHAR(20) NOT NULL, -- Ej: SUC-CCS-01, DEP-ALM, DEP-VTA
  name VARCHAR(120) NOT NULL,
  monthly_budget_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
  UNIQUE (tenant_id, code)
);

-- ---------- M10: TURNOS ROTATIVOS Y ASISTENCIA ANTI-FRAUDE (LOTTT) ----------
CREATE TABLE employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  cost_center_id UUID REFERENCES cost_centers(id),
  national_id VARCHAR(20) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  role_name VARCHAR(60) NOT NULL,
  hourly_rate_ves NUMERIC(14,2) NOT NULL,
  monthly_cestaticket_ves NUMERIC(14,2) NOT NULL DEFAULT 0,
  commission_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (tenant_id, national_id)
);

CREATE TABLE shift_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  employee_id UUID NOT NULL REFERENCES employees(id),
  cost_center_id UUID REFERENCES cost_centers(id),
  shift_type VARCHAR(20) NOT NULL, -- DIURNO | MIXTO | NOCTURNO
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  is_holiday_or_sunday BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED' -- SCHEDULED | ACTIVE | COMPLETED | ABSENT | SWAPPED
);

CREATE TABLE attendance_logs (
  id BIGSERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  shift_id UUID NOT NULL REFERENCES shift_schedules(id),
  employee_id UUID NOT NULL REFERENCES employees(id),
  check_in_at TIMESTAMPTZ NOT NULL,
  check_out_at TIMESTAMPTZ,
  qr_token_hash CHAR(64) NOT NULL,
  gps_lat NUMERIC(9,6),
  gps_lng NUMERIC(9,6),
  geofence_valid BOOLEAN NOT NULL DEFAULT TRUE,
  late_minutes INT NOT NULL DEFAULT 0,
  regular_hours NUMERIC(6,2) NOT NULL DEFAULT 0,
  overtime_hours NUMERIC(6,2) NOT NULL DEFAULT 0,       -- Recargo +50% LOTTT
  night_hours NUMERIC(6,2) NOT NULL DEFAULT 0,          -- Bono Nocturno +30% LOTTT
  holiday_hours NUMERIC(6,2) NOT NULL DEFAULT 0,        -- Feriado/Domingo +150% LOTTT
  total_surcharge_ves NUMERIC(14,2) NOT NULL DEFAULT 0
);

-- ---------- M11: TAREAS, CHECKLISTS POR ROL, SLA Y CONTEO CÍCLICO ----------
CREATE TABLE operational_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  cost_center_id UUID REFERENCES cost_centers(id),
  assigned_employee_id UUID REFERENCES employees(id),
  assigned_role VARCHAR(60) NOT NULL,
  task_category VARCHAR(30) NOT NULL, -- SHIFT_CHECKLIST | PICKING_HANDOFF | DELIVERY | CYCLIC_COUNT | COLLECTION
  title VARCHAR(200) NOT NULL,
  source_ref VARCHAR(60), -- Ej: FAC-000001 o SHIFT-123
  sla_due_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(25) NOT NULL DEFAULT 'PENDING', -- PENDING | IN_PROGRESS | COMPLETED | ESCALATED
  escalated_to_role VARCHAR(60),
  evidence_url TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------- MOTOR DE APROBACIONES JERÁRQUICAS ----------
CREATE TABLE approval_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  action_type VARCHAR(40) NOT NULL, -- PURCHASE | CREDIT_NOTE | POS_DISCOUNT | INVENTORY_MERMA | SHIFT_SWAP
  min_amount_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
  max_amount_usd NUMERIC(14,2),
  approver_role VARCHAR(60) NOT NULL
);

CREATE TABLE approval_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  action_type VARCHAR(40) NOT NULL,
  reference_id VARCHAR(60) NOT NULL,
  requested_by_employee_id UUID REFERENCES employees(id),
  amount_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
  required_approver_role VARCHAR(60) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- PENDING | APPROVED | REJECTED
  decided_by_employee_id UUID REFERENCES employees(id),
  decided_at TIMESTAMPTZ,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------- COMISIONES SOBRE VENTAS EFECTIVAMENTE COBRADAS ----------
CREATE TABLE sales_commissions (
  id BIGSERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  employee_id UUID NOT NULL REFERENCES employees(id),
  fiscal_doc_id UUID NOT NULL REFERENCES fiscal_documents(id),
  collected_base_ves NUMERIC(18,2) NOT NULL,
  commission_rate_pct NUMERIC(5,2) NOT NULL,
  commission_ves NUMERIC(18,2) NOT NULL,
  payroll_period CHAR(7), -- YYYY-MM
  status VARCHAR(20) NOT NULL DEFAULT 'ACCRUED', -- ACCRUED | PAID_IN_PAYROLL
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- MÓDULO 12 (MARKETING/ROI), MÓDULO 13 (SALUD SUPERADMIN/BUGS) Y BILLETERA VUELTO
-- ============================================================================

-- ---------- BILLETERA DE VUELTO / SALDO A FAVOR DEL CLIENTE (VENEZUELA) ----------
CREATE TABLE customer_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  customer_rif VARCHAR(20) NOT NULL,
  customer_name VARCHAR(200) NOT NULL,
  balance_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, customer_rif)
);

CREATE TABLE wallet_transactions (
  id BIGSERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  wallet_id UUID NOT NULL REFERENCES customer_wallets(id),
  tx_type VARCHAR(20) NOT NULL, -- CREDIT_CHANGE | CREDIT_NC | REDEEM_POS
  amount_usd NUMERIC(14,2) NOT NULL,
  bcv_rate NUMERIC(14,4) NOT NULL,
  reference_doc VARCHAR(60) NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------- M12: CAMPAÑAS PUBLICITARIAS, PROMOTORES/INFLUENCERS & ROI ----------
CREATE TABLE marketing_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  cost_center_id UUID REFERENCES cost_centers(id),
  code VARCHAR(30) NOT NULL, -- Ej: IG-NAVIDAD, TIKTOK-ENE
  name VARCHAR(150) NOT NULL,
  channel VARCHAR(40) NOT NULL, -- META_ADS | TIKTOK_ADS | GOOGLE_ADS | INFLUENCER | POP
  budget_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
  spent_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
  attributed_orders INT NOT NULL DEFAULT 0,
  attributed_revenue_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
  attributed_cogs_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE promoters_influencers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  full_name VARCHAR(150) NOT NULL,
  referral_code VARCHAR(30) NOT NULL, -- Ej: INF-MARIA10
  compensation_type VARCHAR(20) NOT NULL, -- FIXED_FEE | BARTER_CANJE | COMMISSION
  commission_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  accrued_payout_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
  barter_cost_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
  UNIQUE (tenant_id, referral_code)
);

-- ---------- M13: SALUD SUPERADMIN, IDEMPOTENCIA (ANTI-DUPLICADOS) Y BUGS IN-APP ----------
CREATE TABLE idempotency_keys (
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  idempotency_key VARCHAR(120) NOT NULL,
  operation VARCHAR(60) NOT NULL,
  result_ref VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, idempotency_key)
);

CREATE TABLE backup_logs (
  id BIGSERIAL PRIMARY KEY,
  tenant_id UUID REFERENCES tenants(id),
  backup_type VARCHAR(20) NOT NULL DEFAULT 'AUTO_HOURLY',
  size_mb NUMERIC(10,2) NOT NULL,
  checksum_sha256 CHAR(64) NOT NULL,
  status VARCHAR(20) NOT NULL, -- SUCCESS | FAILED
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE in_app_bug_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  reporter_employee_id UUID REFERENCES employees(id),
  reporter_role VARCHAR(60) NOT NULL,
  module_tab VARCHAR(40) NOT NULL,
  category VARCHAR(50) NOT NULL, -- FORMULA_ERROR | APP_FROZEN | BCV_NOT_UPDATED | DUPLICATE | FISCAL_ERROR | SHIFT_QR_ERROR | OTHER
  description TEXT,
  auto_context_json JSONB NOT NULL, -- Tasa BCV, último evento Event Bus, online/offline, errores consola
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN', -- OPEN | INVESTIGATING | RESOLVED
  resolved_by VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
