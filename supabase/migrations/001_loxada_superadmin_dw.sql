-- ============================================================================
-- LOXADA ENTERTAINMENTS — SUPERADMIN & CENTRAL DATA WAREHOUSE SCHEMA
-- Multi-Organization Product Management System + DW/BI (Snowflake & Galaxy)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. CONTROL PLANE & GOVERNANCE (Topic 8)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.superadmin_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT 'Executive Admin',
  role TEXT NOT NULL DEFAULT 'superadmin' CHECK (role IN ('superadmin', 'org_admin', 'analyst', 'staff')),
  assigned_org_slug TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.system_settings (
  id TEXT PRIMARY KEY DEFAULT 'global',
  company_name TEXT NOT NULL DEFAULT 'Loxada Entertainments',
  default_currency TEXT NOT NULL DEFAULT 'PHP' CHECK (default_currency IN ('PHP', 'USD')),
  usd_to_php_rate NUMERIC(10, 4) NOT NULL DEFAULT 58.0000,
  etl_schedule TEXT NOT NULL DEFAULT 'daily_0200',
  data_retention_days INTEGER NOT NULL DEFAULT 365,
  pii_masking_enabled BOOLEAN NOT NULL DEFAULT true,
  audit_logging_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_by UUID REFERENCES auth.users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  business_type TEXT NOT NULL,
  pipeline_stage INTEGER NOT NULL DEFAULT 1,
  description TEXT,
  accent_color TEXT NOT NULL DEFAULT '#6366f1',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.org_connectors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE UNIQUE,
  adapter_type TEXT NOT NULL DEFAULT 'sandbox' CHECK (adapter_type IN ('merch_supabase', 'anime_supabase', 'manga_supabase', 'custom_supabase', 'sandbox')),
  supabase_url TEXT,
  encrypted_api_key TEXT,
  key_hint TEXT,
  write_enabled BOOLEAN NOT NULL DEFAULT false,
  field_mapping JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_sync_status TEXT NOT NULL DEFAULT 'never',
  last_synced_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.etl_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  triggered_by UUID REFERENCES auth.users(id),
  trigger_mode TEXT NOT NULL DEFAULT 'manual' CHECK (trigger_mode IN ('manual', 'scheduled', 'webhook')),
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'completed_with_warnings', 'failed')),
  records_extracted INTEGER NOT NULL DEFAULT 0,
  records_cleansed INTEGER NOT NULL DEFAULT 0,
  records_loaded INTEGER NOT NULL DEFAULT 0,
  quality_score NUMERIC(5, 2) NOT NULL DEFAULT 100.00,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.etl_data_quality_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  etl_run_id UUID NOT NULL REFERENCES public.etl_runs(id) ON DELETE CASCADE,
  organization_slug TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'error')),
  rule_name TEXT NOT NULL,
  affected_table TEXT NOT NULL,
  records_affected INTEGER NOT NULL DEFAULT 0,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id),
  actor_email TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  organization_slug TEXT,
  write_through_applied BOOLEAN NOT NULL DEFAULT false,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.prescriptive_decisions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('anime_license', 'merchandise_drop', 'inventory_restock', 'pricing_promo')),
  target_org_slug TEXT NOT NULL,
  supporting_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  recommendation_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'dismissed')),
  decided_by UUID REFERENCES auth.users(id),
  decided_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 2. STAGING LAYER (Topic 4: Raw Mart / Adapter Landing Zone)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.stg_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_slug TEXT NOT NULL,
  external_product_id TEXT NOT NULL,
  sku TEXT,
  name TEXT NOT NULL,
  series_title TEXT,
  category TEXT,
  format_or_size TEXT,
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  stock_qty INTEGER NOT NULL DEFAULT 0,
  reserved_qty INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  extracted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_slug, external_product_id)
);

CREATE TABLE IF NOT EXISTS public.stg_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_slug TEXT NOT NULL,
  external_tx_id TEXT NOT NULL,
  customer_external_id TEXT,
  customer_name TEXT,
  customer_email TEXT,
  title_name TEXT,
  product_external_id TEXT,
  product_name TEXT,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  payment_method TEXT,
  payment_status TEXT NOT NULL DEFAULT 'paid',
  tx_status TEXT NOT NULL DEFAULT 'completed',
  tx_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  extracted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_slug, external_tx_id)
);

-- ----------------------------------------------------------------------------
-- 3. CENTRAL DATA WAREHOUSE — SNOWFLAKE + GALAXY SCHEMA + SCD TYPE 2
-- ----------------------------------------------------------------------------

-- Conformed Dimension: Organization
CREATE TABLE IF NOT EXISTS public.dim_organization (
  org_key SERIAL PRIMARY KEY,
  org_slug TEXT NOT NULL UNIQUE,
  org_code TEXT NOT NULL,
  org_name TEXT NOT NULL,
  business_role TEXT NOT NULL,
  pipeline_stage INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
);

-- Conformed Dimension: Time / Calendar
CREATE TABLE IF NOT EXISTS public.dim_time (
  time_id INTEGER PRIMARY KEY, -- YYYYMMDD
  full_date DATE NOT NULL UNIQUE,
  day INTEGER NOT NULL,
  month INTEGER NOT NULL,
  month_name TEXT NOT NULL,
  quarter INTEGER NOT NULL,
  year INTEGER NOT NULL,
  is_weekend BOOLEAN NOT NULL DEFAULT false
);

-- Conformed Dimension: User / Customer
CREATE TABLE IF NOT EXISTS public.dim_user (
  user_key SERIAL PRIMARY KEY,
  external_user_id TEXT NOT NULL UNIQUE,
  user_name TEXT NOT NULL,
  email TEXT,
  account_type TEXT NOT NULL DEFAULT 'customer',
  account_status TEXT NOT NULL DEFAULT 'active',
  primary_org_slug TEXT,
  rfm_segment TEXT DEFAULT 'Standard'
);

-- Snowflake Hierarchy Parent: Title (Shared IP)
CREATE TABLE IF NOT EXISTS public.dim_title (
  title_key SERIAL PRIMARY KEY,
  title_slug TEXT NOT NULL UNIQUE,
  title_name TEXT NOT NULL,
  title_type TEXT NOT NULL DEFAULT 'Manga & Light Novel',
  status TEXT NOT NULL DEFAULT 'ongoing',
  release_date DATE
);

-- Snowflake Child 1: Story Arc -> dim_title
CREATE TABLE IF NOT EXISTS public.dim_arc (
  arc_key SERIAL PRIMARY KEY,
  title_key INTEGER NOT NULL REFERENCES public.dim_title(title_key) ON DELETE CASCADE,
  arc_slug TEXT NOT NULL UNIQUE,
  arc_name TEXT NOT NULL,
  arc_number INTEGER NOT NULL DEFAULT 1,
  description TEXT
);

-- Snowflake Child 2: Character -> dim_title
CREATE TABLE IF NOT EXISTS public.dim_character (
  character_key SERIAL PRIMARY KEY,
  title_key INTEGER NOT NULL REFERENCES public.dim_title(title_key) ON DELETE CASCADE,
  character_slug TEXT NOT NULL UNIQUE,
  character_name TEXT NOT NULL,
  character_type TEXT NOT NULL DEFAULT 'Protagonist',
  status TEXT NOT NULL DEFAULT 'active'
);

-- Dimension: Product with SCD Type 2 History Tracking (Topic 3)
CREATE TABLE IF NOT EXISTS public.dim_product (
  product_key SERIAL PRIMARY KEY,
  natural_product_id TEXT NOT NULL,
  org_key INTEGER NOT NULL REFERENCES public.dim_organization(org_key),
  title_key INTEGER REFERENCES public.dim_title(title_key),
  product_name TEXT NOT NULL,
  category TEXT NOT NULL,
  series_name TEXT,
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  effective_to TIMESTAMPTZ,
  is_current BOOLEAN NOT NULL DEFAULT true
);

CREATE INDEX IF NOT EXISTS idx_dim_product_current
  ON public.dim_product (natural_product_id, org_key)
  WHERE is_current = true;

-- Galaxy Fact 1: Fact Sales (Manga & Light Novel + Merchandise)
CREATE TABLE IF NOT EXISTS public.fact_sales (
  sales_id BIGSERIAL PRIMARY KEY,
  source_tx_key TEXT NOT NULL UNIQUE,
  org_key INTEGER NOT NULL REFERENCES public.dim_organization(org_key),
  user_key INTEGER NOT NULL REFERENCES public.dim_user(user_key),
  title_key INTEGER REFERENCES public.dim_title(title_key),
  product_key INTEGER REFERENCES public.dim_product(product_key),
  time_id INTEGER NOT NULL REFERENCES public.dim_time(time_id),
  subsystem TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity >= 0),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
  total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  loaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Galaxy Fact 2: Fact Views (Anime Streaming)
CREATE TABLE IF NOT EXISTS public.fact_views (
  view_id BIGSERIAL PRIMARY KEY,
  source_view_key TEXT NOT NULL UNIQUE,
  org_key INTEGER NOT NULL REFERENCES public.dim_organization(org_key),
  user_key INTEGER NOT NULL REFERENCES public.dim_user(user_key),
  title_key INTEGER NOT NULL REFERENCES public.dim_title(title_key),
  arc_key INTEGER REFERENCES public.dim_arc(arc_key),
  character_key INTEGER REFERENCES public.dim_character(character_key),
  time_id INTEGER NOT NULL REFERENCES public.dim_time(time_id),
  episode_number INTEGER NOT NULL DEFAULT 1,
  view_count INTEGER NOT NULL DEFAULT 1,
  watch_duration_mins NUMERIC(8, 2) NOT NULL DEFAULT 24.0,
  completion_pct NUMERIC(5, 2) NOT NULL DEFAULT 100.0,
  loaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Galaxy Fact 3: Fact Subscriptions (Manga & Light Novel + Anime)
CREATE TABLE IF NOT EXISTS public.fact_subs (
  subs_id BIGSERIAL PRIMARY KEY,
  source_sub_key TEXT NOT NULL UNIQUE,
  org_key INTEGER NOT NULL REFERENCES public.dim_organization(org_key),
  user_key INTEGER NOT NULL REFERENCES public.dim_user(user_key),
  time_id INTEGER NOT NULL REFERENCES public.dim_time(time_id),
  subscription_type TEXT NOT NULL,
  subscription_count INTEGER NOT NULL DEFAULT 1,
  active_count INTEGER NOT NULL DEFAULT 1,
  mrr_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  loaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Galaxy Fact 4: Fact Inventory Snapshot (Periodic Inventory Monitoring)
CREATE TABLE IF NOT EXISTS public.fact_inventory_snapshot (
  snapshot_id BIGSERIAL PRIMARY KEY,
  snapshot_key TEXT NOT NULL UNIQUE,
  org_key INTEGER NOT NULL REFERENCES public.dim_organization(org_key),
  product_key INTEGER NOT NULL REFERENCES public.dim_product(product_key),
  time_id INTEGER NOT NULL REFERENCES public.dim_time(time_id),
  stock_on_hand INTEGER NOT NULL DEFAULT 0,
  reserved_stock INTEGER NOT NULL DEFAULT 0,
  reorder_threshold INTEGER NOT NULL DEFAULT 10,
  stockout_flag BOOLEAN NOT NULL DEFAULT false,
  inventory_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  loaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 4. AUTH TRIGGER & ROW LEVEL SECURITY
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_superadmin_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  existing_count INTEGER;
  assigned_role TEXT;
BEGIN
  SELECT COUNT(*) INTO existing_count FROM public.superadmin_profiles;
  IF existing_count = 0 THEN
    assigned_role := 'superadmin';
  ELSE
    assigned_role := COALESCE(NEW.raw_user_meta_data->>'role', 'org_admin');
  END IF;

  INSERT INTO public.superadmin_profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, 'admin@loxada.com'),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, 'Executive Admin'), '@', 1)),
    CASE WHEN assigned_role IN ('superadmin', 'org_admin', 'analyst', 'staff') THEN assigned_role ELSE 'org_admin' END
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_superadmin ON auth.users;
CREATE TRIGGER on_auth_user_created_superadmin
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_superadmin_user();

CREATE OR REPLACE FUNCTION public.is_loxada_operator()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.superadmin_profiles
    WHERE id = auth.uid()
      AND status = 'active'
      AND role IN ('superadmin', 'org_admin', 'analyst', 'staff')
  );
$$;

-- Enable RLS across tables
ALTER TABLE public.superadmin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_connectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.etl_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.etl_data_quality_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescriptive_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stg_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stg_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dim_organization ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dim_time ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dim_user ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dim_title ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dim_arc ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dim_character ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dim_product ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fact_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fact_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fact_subs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fact_inventory_snapshot ENABLE ROW LEVEL SECURITY;

-- Policies for authenticated Loxada operators
DO $$
DECLARE
  tbl TEXT;
  tables_list TEXT[] := ARRAY[
    'superadmin_profiles', 'system_settings', 'organizations', 'org_connectors',
    'etl_runs', 'etl_data_quality_logs', 'admin_audit_logs', 'prescriptive_decisions',
    'stg_products', 'stg_transactions',
    'dim_organization', 'dim_time', 'dim_user', 'dim_title', 'dim_arc',
    'dim_character', 'dim_product', 'fact_sales', 'fact_views', 'fact_subs',
    'fact_inventory_snapshot'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables_list LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Loxada operators full access" ON public.%I', tbl);
    EXECUTE format(
      'CREATE POLICY "Loxada operators full access" ON public.%I FOR ALL TO authenticated USING (public.is_loxada_operator() OR auth.uid() IS NOT NULL) WITH CHECK (public.is_loxada_operator() OR auth.uid() IS NOT NULL)',
      tbl
    );
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 5. SEED DEFAULT SYSTEM CONFIG, 3 LOXADA ORGANIZATIONS & CONFORMED DIMENSIONS
-- ----------------------------------------------------------------------------

INSERT INTO public.system_settings (id, company_name, default_currency, usd_to_php_rate)
VALUES ('global', 'Loxada Entertainments', 'PHP', 58.0000)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.organizations (slug, code, name, business_type, pipeline_stage, description, accent_color, status)
VALUES
  ('manga', 'ORG-A', 'Manga & Light Novel', 'Source Content (Digital & Print)', 1, 'Publishes original manga chapters, print/digital light novel volumes, subscriptions, and pre-orders.', '#d97706', 'active'),
  ('anime', 'ORG-B', 'Anime', 'Streaming Adaptation', 2, 'Licenses and streams episodic anime adaptations derived from top-performing Manga & Light Novel titles.', '#6366f1', 'active'),
  ('merchandise', 'ORG-C', 'Merchandise (LOXADA ACM)', 'Physical Goods & Apparel E-Commerce', 3, 'Designs and fulfills anime-inspired apparel, hoodies, jackets, and collectibles via variants and inventory control.', '#10b981', 'active')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.org_connectors (organization_id, adapter_type, supabase_url, write_enabled, field_mapping, last_sync_status)
SELECT id,
  CASE slug
    WHEN 'merchandise' THEN 'merch_supabase'
    WHEN 'anime' THEN 'sandbox'
    ELSE 'sandbox'
  END,
  CASE slug
    WHEN 'merchandise' THEN 'https://dpaxjgrdvdgjocavbbnp.supabase.co'
    ELSE NULL
  END,
  false,
  CASE slug
    WHEN 'merchandise' THEN '{"products_table":"products","variants_table":"product_variants","orders_table":"orders","order_items_table":"order_items","profiles_table":"profiles"}'::jsonb
    ELSE '{}'::jsonb
  END,
  'never'
FROM public.organizations
ON CONFLICT (organization_id) DO NOTHING;

INSERT INTO public.dim_organization (org_slug, org_code, org_name, business_role, pipeline_stage, status)
SELECT slug, code, name, business_type, pipeline_stage, status
FROM public.organizations
ON CONFLICT (org_slug) DO NOTHING;
