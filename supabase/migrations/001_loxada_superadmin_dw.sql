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
  adapter_type TEXT NOT NULL DEFAULT 'custom_supabase' CHECK (adapter_type IN ('merch_supabase', 'anime_supabase', 'manga_supabase', 'custom_supabase')),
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

-- Conformed Dimension: Category / Genre (Manga categories, Anime genres, Merch categories)
CREATE TABLE IF NOT EXISTS public.dim_category (
  category_key SERIAL PRIMARY KEY,
  category_slug TEXT NOT NULL UNIQUE,
  category_name TEXT NOT NULL,
  source_domain TEXT NOT NULL DEFAULT 'cross_org' CHECK (source_domain IN ('manga_category', 'anime_genre', 'merch_category', 'cross_org')),
  parent_group TEXT
);

-- Snowflake Hierarchy Parent: Title (Shared IP across Manga series, Anime titles, Merch series)
CREATE TABLE IF NOT EXISTS public.dim_title (
  title_key SERIAL PRIMARY KEY,
  title_slug TEXT NOT NULL UNIQUE,
  title_name TEXT NOT NULL,
  title_type TEXT NOT NULL DEFAULT 'Manga & Light Novel',
  status TEXT NOT NULL DEFAULT 'ongoing',
  release_year INTEGER,
  rating NUMERIC(4, 2)
);

-- Dimension: Product (Snowflake child of dim_title & dim_category) with SCD Type 2 History Tracking
CREATE TABLE IF NOT EXISTS public.dim_product (
  product_key SERIAL PRIMARY KEY,
  natural_product_id TEXT NOT NULL,
  org_key INTEGER NOT NULL REFERENCES public.dim_organization(org_key),
  title_key INTEGER REFERENCES public.dim_title(title_key),
  category_key INTEGER REFERENCES public.dim_category(category_key),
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

-- Conformed Dimension: Supplier (Manga suppliers + Merch supplier_registry)
CREATE TABLE IF NOT EXISTS public.dim_supplier (
  supplier_key SERIAL PRIMARY KEY,
  external_supplier_id TEXT NOT NULL UNIQUE,
  org_key INTEGER NOT NULL REFERENCES public.dim_organization(org_key),
  supplier_name TEXT NOT NULL,
  contact_email TEXT,
  status TEXT NOT NULL DEFAULT 'active'
);

-- Galaxy Fact 1: Fact Sales (Manga & Light Novel orders + Merchandise orders + Anime payment_requests)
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

-- Galaxy Fact 2: Fact Subscriptions (Anime subscriptions & payment_requests only)
CREATE TABLE IF NOT EXISTS public.fact_subs (
  subs_id BIGSERIAL PRIMARY KEY,
  source_sub_key TEXT NOT NULL UNIQUE,
  org_key INTEGER NOT NULL REFERENCES public.dim_organization(org_key),
  user_key INTEGER NOT NULL REFERENCES public.dim_user(user_key),
  time_id INTEGER NOT NULL REFERENCES public.dim_time(time_id),
  subscription_type TEXT NOT NULL,
  subscription_status TEXT NOT NULL DEFAULT 'active',
  subscription_count INTEGER NOT NULL DEFAULT 1,
  active_count INTEGER NOT NULL DEFAULT 1,
  mrr_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  loaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Galaxy Fact 3: Fact Inventory Snapshot (Periodic Inventory Monitoring for Manga & Merch)
CREATE TABLE IF NOT EXISTS public.fact_inventory_snapshot (
  snapshot_id BIGSERIAL PRIMARY KEY,
  snapshot_key TEXT NOT NULL UNIQUE,
  org_key INTEGER NOT NULL REFERENCES public.dim_organization(org_key),
  product_key INTEGER NOT NULL REFERENCES public.dim_product(product_key),
  supplier_key INTEGER REFERENCES public.dim_supplier(supplier_key),
  time_id INTEGER NOT NULL REFERENCES public.dim_time(time_id),
  stock_on_hand INTEGER NOT NULL DEFAULT 0,
  reserved_stock INTEGER NOT NULL DEFAULT 0,
  reorder_threshold INTEGER NOT NULL DEFAULT 10,
  stockout_flag BOOLEAN NOT NULL DEFAULT false,
  inventory_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  loaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Galaxy Fact 4: Fact Engagement (Manga series_views/series_follows/reviews + Anime favorites/episodes/rating)
CREATE TABLE IF NOT EXISTS public.fact_engagement (
  engagement_id BIGSERIAL PRIMARY KEY,
  source_engagement_key TEXT NOT NULL UNIQUE,
  org_key INTEGER NOT NULL REFERENCES public.dim_organization(org_key),
  title_key INTEGER NOT NULL REFERENCES public.dim_title(title_key),
  category_key INTEGER REFERENCES public.dim_category(category_key),
  time_id INTEGER NOT NULL REFERENCES public.dim_time(time_id),
  views_count INTEGER NOT NULL DEFAULT 0,
  follows_or_favorites INTEGER NOT NULL DEFAULT 0,
  episode_or_chapter_count INTEGER NOT NULL DEFAULT 0,
  rating NUMERIC(4, 2) NOT NULL DEFAULT 0,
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
ALTER TABLE public.dim_category ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dim_title ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dim_product ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dim_supplier ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fact_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fact_subs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fact_inventory_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fact_engagement ENABLE ROW LEVEL SECURITY;

-- Policies for authenticated Loxada operators
DO $$
DECLARE
  tbl TEXT;
  tables_list TEXT[] := ARRAY[
    'superadmin_profiles', 'system_settings', 'organizations', 'org_connectors',
    'etl_runs', 'etl_data_quality_logs', 'admin_audit_logs', 'prescriptive_decisions',
    'stg_products', 'stg_transactions',
    'dim_organization', 'dim_time', 'dim_user', 'dim_category', 'dim_title',
    'dim_product', 'dim_supplier', 'fact_sales', 'fact_subs',
    'fact_inventory_snapshot', 'fact_engagement'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables_list LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Loxada operators full access" ON public.%I', tbl);
    EXECUTE format(
      'CREATE POLICY "Loxada operators full access" ON public.%I FOR ALL TO authenticated USING (public.is_loxada_operator() OR (auth.uid() IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.superadmin_profiles p WHERE p.id = auth.uid()))) WITH CHECK (public.is_loxada_operator() OR (auth.uid() IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.superadmin_profiles p WHERE p.id = auth.uid())))',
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
  ('manga', 'ORG-A', 'Manga & Light Novel', 'Source Content & Print/Digital Retail', 1, 'Publishes original manga chapters, light novel chapters, print/digital products, series views/follows, reviews, and customer orders.', '#d97706', 'active'),
  ('anime', 'ORG-B', 'Anime', 'Streaming Adaptation & Subscriptions', 2, 'Streams episodic anime adaptations, tracks genres/favorites, and manages streaming subscriptions and payment requests.', '#6366f1', 'active'),
  ('merchandise', 'ORG-C', 'Merchandise (LOXADA ACM)', 'Physical Goods & Apparel E-Commerce', 3, 'Designs and fulfills anime-inspired apparel, hoodies, jackets, and collectibles via size variants, inventory movements, and shipments.', '#10b981', 'active')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.org_connectors (organization_id, adapter_type, supabase_url, write_enabled, field_mapping, last_sync_status)
SELECT id,
  CASE slug
    WHEN 'manga' THEN 'manga_supabase'
    WHEN 'anime' THEN 'anime_supabase'
    WHEN 'merchandise' THEN 'merch_supabase'
    ELSE 'custom_supabase'
  END,
  CASE slug
    WHEN 'manga' THEN 'https://lqgpcyejbzrdxlnvwgch.supabase.co'
    WHEN 'anime' THEN 'https://syjunrawvjxnniwwhspx.supabase.co'
    WHEN 'merchandise' THEN 'https://dpaxjgrdvdgjocavbbnp.supabase.co'
    ELSE NULL
  END,
  false,
  CASE slug
    WHEN 'manga' THEN '{"products_table":"products","variants_table":"product_variants","categories_table":"categories","suppliers_table":"suppliers","warehouses_table":"warehouses","series_table":"manga_series","chapters_table":"chapters","novel_chapters_table":"novel_chapters","orders_table":"orders","order_items_table":"order_items","analytics_history_table":"analytics_history","series_views_table":"series_views","reviews_table":"reviews","series_follows_table":"series_follows","profiles_table":"profiles","inventory_movements_table":"inventory_movements","refunds_table":"refunds"}'::jsonb
    WHEN 'anime' THEN '{"anime_table":"anime","genres_table":"genres","anime_genres_table":"anime_genres","episodes_table":"episodes","subscriptions_table":"subscriptions","payment_requests_table":"payment_requests","favorites_table":"favorites"}'::jsonb
    WHEN 'merchandise' THEN '{"products_table":"products","variants_table":"product_variants","orders_table":"orders","order_items_table":"order_items","profiles_table":"profiles","supplier_registry_table":"supplier_registry","inventory_movements_table":"inventory_movements","payments_table":"payments","shipments_table":"shipments","returns_table":"returns"}'::jsonb
    ELSE '{}'::jsonb
  END,
  'never'
FROM public.organizations
ON CONFLICT (organization_id) DO NOTHING;

INSERT INTO public.dim_organization (org_slug, org_code, org_name, business_role, pipeline_stage, status)
SELECT slug, code, name, business_type, pipeline_stage, status
FROM public.organizations
ON CONFLICT (org_slug) DO NOTHING;
