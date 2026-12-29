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
