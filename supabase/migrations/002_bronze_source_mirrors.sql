-- ============================================================================
-- LOXADA ENTERTAINMENTS — BRONZE LAYER (3-ORG FULL SCHEMA MIRRORS) & ARCHIVE
-- Medallion Layer 1: Complete source-schema replicas (src_manga, src_anime,
-- src_merch) + append-only change history (public.dw_raw_change_history).
-- Preserves 100% of operational source tables & historical row versions while
-- keeping public.stg_*, public.dim_*, and public.fact_* as Silver/Gold DW.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS src_manga;
CREATE SCHEMA IF NOT EXISTS src_anime;
CREATE SCHEMA IF NOT EXISTS src_merch;

-- Append-only historical archive of every row version across all 3 source DBs
CREATE TABLE IF NOT EXISTS public.dw_raw_change_history (
  history_id BIGSERIAL PRIMARY KEY,
  etl_run_id UUID REFERENCES public.etl_runs(id) ON DELETE SET NULL,
  source_schema TEXT NOT NULL CHECK (source_schema IN ('src_manga', 'src_anime', 'src_merch')),
  table_name TEXT NOT NULL,
  record_pk TEXT NOT NULL,
  row_hash TEXT NOT NULL,
  payload JSONB NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dw_raw_history_lookup
  ON public.dw_raw_change_history (source_schema, table_name, record_pk, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_dw_raw_history_recorded
  ON public.dw_raw_change_history (recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_dw_raw_history_etl_run
  ON public.dw_raw_change_history (etl_run_id);

ALTER TABLE public.dw_raw_change_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Loxada operators full access" ON public.dw_raw_change_history;
CREATE POLICY "Loxada operators full access"
  ON public.dw_raw_change_history
  FOR ALL TO authenticated
  USING (
    public.is_loxada_operator()
    OR (
      auth.uid() IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.superadmin_profiles p WHERE p.id = auth.uid()
      )
    )
  )
  WITH CHECK (
    public.is_loxada_operator()
    OR (
      auth.uid() IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.superadmin_profiles p WHERE p.id = auth.uid()
      )
    )
  );

-- ============================================================================
-- 1. SRC_MANGA SCHEMA (35 Tables matching Manga & Light Novel DB)
-- ============================================================================

CREATE TABLE IF NOT EXISTS src_manga.profiles (
  id UUID PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT '',
  email TEXT,
  role TEXT NOT NULL DEFAULT 'customer',
  status TEXT NOT NULL DEFAULT 'active',
  pen_name TEXT,
  bio TEXT,
  avatar_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.categories (
  id BIGINT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.suppliers (
  id BIGINT PRIMARY KEY,
  name TEXT NOT NULL,
  contact_name TEXT,
  email TEXT,
  phone TEXT,
  address TEXT,
  terms TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.warehouses (
  id BIGINT PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.products (
  id BIGINT PRIMARY KEY,
  sku TEXT,
  title TEXT NOT NULL,
  slug TEXT,
  author TEXT,
  publisher TEXT,
  category_id BIGINT,
  genre TEXT,
  format TEXT NOT NULL DEFAULT 'Manga',
  synopsis TEXT,
  cover_path TEXT,
  price NUMERIC NOT NULL DEFAULT 0,
  digital_price NUMERIC NOT NULL DEFAULT 0,
  acquisition_cost NUMERIC NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.product_variants (
  id BIGINT PRIMARY KEY,
  product_id BIGINT NOT NULL,
  variant_name TEXT NOT NULL,
  sku TEXT,
  price NUMERIC NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS src_manga.manga_series (
  id BIGINT PRIMARY KEY,
  creator_id UUID NOT NULL,
  title TEXT NOT NULL,
  slug TEXT,
  synopsis TEXT,
  genre TEXT,
  cover_path TEXT,
  publication_status TEXT NOT NULL DEFAULT 'draft',
  review_note TEXT,
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  release_schedule TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  series_type TEXT NOT NULL DEFAULT 'manga'
);

CREATE TABLE IF NOT EXISTS src_manga.chapters (
  id BIGINT PRIMARY KEY,
  series_id BIGINT NOT NULL,
  chapter_number NUMERIC NOT NULL,
  title TEXT,
  synopsis TEXT,
  access_type TEXT NOT NULL DEFAULT 'free',
  price NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  release_at TIMESTAMPTZ,
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.chapter_pages (
  id BIGINT PRIMARY KEY,
  chapter_id BIGINT NOT NULL,
  page_number INTEGER NOT NULL,
  image_path TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS src_manga.novel_chapters (
  id BIGINT PRIMARY KEY,
  series_id BIGINT NOT NULL,
  chapter_number NUMERIC NOT NULL,
  title TEXT,
  content TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  access_type TEXT NOT NULL DEFAULT 'free',
  price NUMERIC NOT NULL DEFAULT 0,
  release_at TIMESTAMPTZ,
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.author_applications (
  id BIGINT PRIMARY KEY,
  user_id UUID NOT NULL,
  pen_name TEXT NOT NULL,
  biography TEXT,
  portfolio_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  review_note TEXT,
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.cart_items (
  id BIGINT PRIMARY KEY,
  user_id UUID NOT NULL,
  product_id BIGINT NOT NULL,
  edition TEXT NOT NULL DEFAULT 'physical',
  quantity INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.orders (
  id BIGINT PRIMARY KEY,
  order_number TEXT NOT NULL,
  user_id UUID NOT NULL,
  subtotal NUMERIC NOT NULL,
  shipping_fee NUMERIC NOT NULL DEFAULT 0,
  total NUMERIC NOT NULL,
  payment_method TEXT,
  payment_status TEXT NOT NULL DEFAULT 'pending',
  order_status TEXT NOT NULL DEFAULT 'placed',
  recipient TEXT,
  phone TEXT,
  shipping_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.order_items (
  id BIGINT PRIMARY KEY,
  order_id BIGINT NOT NULL,
  product_id BIGINT NOT NULL,
  title_snapshot TEXT,
  quantity INTEGER NOT NULL,
  unit_price NUMERIC NOT NULL,
  unit_cost NUMERIC NOT NULL DEFAULT 0,
  edition TEXT NOT NULL DEFAULT 'physical'
);

CREATE TABLE IF NOT EXISTS src_manga.product_chapters (
  id BIGINT PRIMARY KEY,
  product_id BIGINT NOT NULL,
  chapter_id BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS src_manga.product_novel_chapters (
  id BIGINT PRIMARY KEY,
  product_id BIGINT NOT NULL,
  novel_chapter_id BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS src_manga.user_library (
  id BIGINT PRIMARY KEY,
  user_id UUID NOT NULL,
  chapter_id BIGINT NOT NULL,
  order_item_id BIGINT,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.novel_library (
  id BIGINT PRIMARY KEY,
  user_id UUID NOT NULL,
  novel_chapter_id BIGINT NOT NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.inventory_movements (
  id BIGINT PRIMARY KEY,
  product_id BIGINT NOT NULL,
  warehouse_id BIGINT,
  movement_type TEXT NOT NULL,
  quantity_change INTEGER NOT NULL,
  unit_cost NUMERIC NOT NULL DEFAULT 0,
  reference TEXT,
  note TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.purchase_orders (
  id BIGINT PRIMARY KEY,
  po_number TEXT NOT NULL,
  supplier_id BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  order_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_date DATE,
  notes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.purchase_order_items (
  id BIGINT PRIMARY KEY,
  purchase_order_id BIGINT NOT NULL,
  product_id BIGINT NOT NULL,
  quantity INTEGER NOT NULL,
  received_quantity INTEGER NOT NULL DEFAULT 0,
  unit_cost NUMERIC NOT NULL
);

CREATE TABLE IF NOT EXISTS src_manga.operating_expenses (
  id BIGINT PRIMARY KEY,
  category TEXT,
  amount NUMERIC NOT NULL,
  expense_date DATE NOT NULL,
  reference TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.sales_targets (
  id BIGINT PRIMARY KEY,
  target_year SMALLINT NOT NULL,
  target_month SMALLINT,
  target_revenue NUMERIC NOT NULL DEFAULT 0,
  target_units INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  notes TEXT
);

CREATE TABLE IF NOT EXISTS src_manga.sales_forecasts (
  id BIGINT PRIMARY KEY,
  forecast_year SMALLINT NOT NULL,
  forecast_month SMALLINT NOT NULL,
  product_id BIGINT,
  projected_units NUMERIC NOT NULL,
  projected_revenue NUMERIC NOT NULL,
  method TEXT DEFAULT 'Moving average simulation',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.refunds (
  id BIGINT PRIMARY KEY,
  order_item_id BIGINT NOT NULL,
  quantity INTEGER NOT NULL,
  amount NUMERIC NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'requested',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.audit_logs (
  id BIGINT PRIMARY KEY,
  user_id UUID,
  action TEXT,
  entity_type TEXT,
  entity_id BIGINT,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.analytics_history (
  id BIGINT PRIMARY KEY,
  record_date DATE NOT NULL,
  product_id BIGINT,
  category_name TEXT,
  supplier_name TEXT,
  warehouse_name TEXT,
  units_sold INTEGER NOT NULL DEFAULT 0,
  revenue NUMERIC NOT NULL DEFAULT 0,
  acquisition_cost NUMERIC NOT NULL DEFAULT 0,
  operating_expense NUMERIC NOT NULL DEFAULT 0,
  returns_amount NUMERIC NOT NULL DEFAULT 0,
  inventory_balance INTEGER NOT NULL DEFAULT 0,
  data_type TEXT NOT NULL DEFAULT 'historical_actual'
);

CREATE TABLE IF NOT EXISTS src_manga.series_follows (
  id BIGINT PRIMARY KEY,
  user_id UUID NOT NULL,
  series_id BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.reading_progress (
  id BIGINT PRIMARY KEY,
  user_id UUID NOT NULL,
  series_id BIGINT NOT NULL,
  chapter_id BIGINT,
  page_number INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  novel_chapter_id BIGINT
);

CREATE TABLE IF NOT EXISTS src_manga.order_events (
  id BIGINT PRIMARY KEY,
  order_id BIGINT NOT NULL,
  event TEXT NOT NULL,
  note TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.reviews (
  id BIGINT PRIMARY KEY,
  user_id UUID NOT NULL,
  series_id BIGINT,
  product_id BIGINT,
  rating SMALLINT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'visible',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.notifications (
  id BIGINT PRIMARY KEY,
  user_id UUID NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.chapter_comments (
  id BIGINT PRIMARY KEY,
  chapter_id BIGINT NOT NULL,
  user_id UUID NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'visible',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_manga.series_views (
  id BIGINT PRIMARY KEY,
  series_id BIGINT NOT NULL,
  view_date DATE NOT NULL,
  views INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS src_manga.user_reader_preferences (
  user_id UUID PRIMARY KEY,
  reader_mode TEXT NOT NULL DEFAULT 'long',
  direction TEXT NOT NULL DEFAULT 'ltr',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  font_size SMALLINT NOT NULL DEFAULT 18,
  theme TEXT NOT NULL DEFAULT 'paper'
);

-- ============================================================================
-- 2. SRC_ANIME SCHEMA (9 Tables matching Anime Streaming DB)
-- ============================================================================

CREATE TABLE IF NOT EXISTS src_anime.anime (
  id BIGINT PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL,
  synopsis TEXT,
  poster_url TEXT,
  banner_url TEXT,
  release_year INTEGER,
  rating NUMERIC DEFAULT 0,
  featured BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  api_id TEXT
);

CREATE TABLE IF NOT EXISTS src_anime.genres (
  id BIGINT PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS src_anime.anime_genres (
  anime_id BIGINT NOT NULL,
  genre_id BIGINT NOT NULL,
  PRIMARY KEY (anime_id, genre_id)
);

CREATE TABLE IF NOT EXISTS src_anime.episodes (
  id BIGINT PRIMARY KEY,
  anime_id BIGINT NOT NULL,
  episode_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  video_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_anime.subscriptions (
  id BIGINT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_id UUID NOT NULL,
  plan TEXT NOT NULL,
  status TEXT NOT NULL,
  expires_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS src_anime.admin_users (
  user_id UUID PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS src_anime.payment_requests (
  id BIGINT PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT now(),
  user_id UUID NOT NULL,
  plan TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  payment_method TEXT NOT NULL,
  reference_number TEXT NOT NULL,
  receipt_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
);

CREATE TABLE IF NOT EXISTS src_anime.favorites (
  user_id UUID NOT NULL,
  anime_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, anime_id)
);

CREATE TABLE IF NOT EXISTS src_anime.notifications (
  id BIGINT PRIMARY KEY,
  user_id UUID NOT NULL,
  anime_id BIGINT,
  episode_id BIGINT,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================================
-- 3. SRC_MERCH SCHEMA (19 Tables matching Merchandise DB)
-- ============================================================================

CREATE TABLE IF NOT EXISTS src_merch.products (
  id BIGINT PRIMARY KEY,
  slug TEXT,
  name TEXT,
  series TEXT,
  series_slug TEXT,
  price NUMERIC,
  category TEXT,
  images TEXT[],
  tag TEXT,
  sizes TEXT[],
  description TEXT,
  details TEXT[],
  materials TEXT,
  audience TEXT[],
  fit TEXT,
  model_info TEXT,
  weight TEXT,
  origin TEXT,
  artwork TEXT,
  care TEXT[],
  colors TEXT[],
  fit_scale SMALLINT,
  department TEXT,
  option_label TEXT,
  color_label TEXT,
  is_active BOOLEAN,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  sku TEXT,
  published_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS src_merch.product_variants (
  id UUID PRIMARY KEY,
  product_id BIGINT,
  size TEXT,
  stock INTEGER,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  reserved_stock INTEGER
);

CREATE TABLE IF NOT EXISTS src_merch.profiles (
  id UUID PRIMARY KEY,
  full_name TEXT,
  role TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  phone TEXT,
  preferred_theme TEXT,
  preferred_currency TEXT
);

CREATE TABLE IF NOT EXISTS src_merch.orders (
  id UUID PRIMARY KEY,
  order_number TEXT,
  user_id UUID,
  email TEXT,
  status TEXT,
  payment_status TEXT,
  payment_method TEXT,
  currency TEXT,
  subtotal NUMERIC,
  discount NUMERIC,
  shipping_cost NUMERIC,
  total NUMERIC,
  delivery_method TEXT,
  shipping_address JSONB,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  payment_reference TEXT,
  checkout_request_id UUID,
  inventory_state TEXT,
  provider_reference TEXT,
  payment_confirmed_at TIMESTAMPTZ,
  inventory_released_at TIMESTAMPTZ,
  version INTEGER,
  cancelled_at TIMESTAMPTZ,
  cancelled_reason TEXT
);

CREATE TABLE IF NOT EXISTS src_merch.order_items (
  id UUID PRIMARY KEY,
  order_id UUID,
  product_id BIGINT,
  product_name TEXT,
  unit_price NUMERIC,
  quantity INTEGER,
  selected_size TEXT,
  selected_color TEXT,
  created_at TIMESTAMPTZ,
  product_variant_id UUID
);

CREATE TABLE IF NOT EXISTS src_merch.supplier_registry (
  id UUID PRIMARY KEY,
  supplier_code TEXT,
  legal_name TEXT,
  country TEXT,
  contact_name TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  website_url TEXT,
  lead_time_days INTEGER,
  verification_status TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS src_merch.product_supplier_sources (
  id UUID PRIMARY KEY,
  supplier_id UUID,
  product_id BIGINT,
  supplier_sku TEXT,
  sourcing_method TEXT,
  quoted_unit_cost_php NUMERIC,
  minimum_order_quantity INTEGER,
  lead_time_days INTEGER,
  source_status TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  authorization_reference TEXT
);

CREATE TABLE IF NOT EXISTS src_merch.supplier_purchase_orders (
  id UUID PRIMARY KEY,
  purchase_order_number TEXT,
  supplier_id UUID,
  status TEXT,
  ordered_at TIMESTAMPTZ,
  expected_on DATE,
  notes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS src_merch.supplier_purchase_order_lines (
  id UUID PRIMARY KEY,
  purchase_order_id UUID,
  source_id UUID,
  product_variant_id UUID,
  quantity_ordered INTEGER,
  quantity_received INTEGER,
  unit_cost_php NUMERIC,
  created_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS src_merch.supplier_receipts (
  id UUID PRIMARY KEY,
  receipt_number TEXT,
  purchase_order_id UUID,
  delivery_reference TEXT,
  received_at TIMESTAMPTZ,
  received_by UUID,
  created_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS src_merch.supplier_receipt_lines (
  id UUID PRIMARY KEY,
  receipt_id UUID,
  purchase_order_line_id UUID,
  quantity_received INTEGER,
  created_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS src_merch.inventory_movements (
  id UUID PRIMARY KEY,
  product_variant_id UUID,
  movement_type TEXT,
  quantity_change INTEGER,
  reference_type TEXT,
  reference_id UUID,
  reason TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS src_merch.order_status_history (
  id UUID PRIMARY KEY,
  order_id UUID,
  from_status TEXT,
  to_status TEXT,
  from_payment_status TEXT,
  to_payment_status TEXT,
  reason TEXT,
  changed_by UUID,
  created_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS src_merch.payments (
  id UUID PRIMARY KEY,
  order_id UUID,
  provider TEXT,
  provider_payment_id TEXT,
  provider_session_id TEXT,
  amount NUMERIC,
  currency TEXT,
  status TEXT,
  idempotency_key TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS src_merch.payment_events (
  id UUID PRIMARY KEY,
  payment_id UUID,
  provider_event_id TEXT,
  event_type TEXT,
  payload JSONB,
  processed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS src_merch.shipments (
  id UUID PRIMARY KEY,
  order_id UUID,
  carrier TEXT,
  tracking_number TEXT,
  status TEXT,
  shipped_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS src_merch.returns (
  id UUID PRIMARY KEY,
  order_id UUID,
  reason TEXT,
  status TEXT,
  refund_amount NUMERIC,
  restock BOOLEAN,
  requested_by UUID,
  reviewed_by UUID,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS src_merch.return_items (
  id UUID PRIMARY KEY,
  return_id UUID,
  order_item_id UUID,
  quantity INTEGER
);

CREATE TABLE IF NOT EXISTS src_merch.admin_audit_log (
  id UUID PRIMARY KEY,
  actor_id UUID,
  action TEXT,
  entity_type TEXT,
  entity_id TEXT,
  details JSONB,
  created_at TIMESTAMPTZ
);

-- ============================================================================
-- 4. SECURITY DEFINER RPC HELPERS (No PostgREST schema exposure UI setup needed)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.can_access_bronze_mirror()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    auth.role() = 'service_role'
    OR public.is_loxada_operator()
    OR (
      auth.uid() IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.superadmin_profiles p WHERE p.id = auth.uid()
      )
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.upsert_bronze_table(
  p_schema TEXT,
  p_table TEXT,
  p_rows JSONB,
  p_etl_run_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rel REGCLASS;
  v_pk_cols TEXT[];
  v_all_cols TEXT[];
  v_non_pk_cols TEXT[];
  v_pk_list TEXT;
  v_pk_expr TEXT;
  v_col_list TEXT;
  v_update_set TEXT;
  v_upserted INTEGER := 0;
  v_history_inserted INTEGER := 0;
BEGIN
  IF NOT public.can_access_bronze_mirror() THEN
    RAISE EXCEPTION 'Unauthorized access to bronze mirror';
  END IF;

  IF p_schema NOT IN ('src_manga', 'src_anime', 'src_merch') THEN
    RAISE EXCEPTION 'Invalid mirror schema: %', p_schema;
  END IF;

  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) = 0 THEN
    RETURN jsonb_build_object('upserted', 0, 'historyInserted', 0);
  END IF;

  v_rel := to_regclass(format('%I.%I', p_schema, p_table));
  IF v_rel IS NULL THEN
    RAISE EXCEPTION 'Mirror table %.% does not exist', p_schema, p_table;
  END IF;

  SELECT ARRAY_AGG(a.attname ORDER BY a.attnum)
    INTO v_all_cols
  FROM pg_attribute a
  WHERE a.attrelid = v_rel
    AND a.attnum > 0
    AND NOT a.attisdropped;

  SELECT ARRAY_AGG(a.attname ORDER BY k.ord)
    INTO v_pk_cols
  FROM pg_index i
  CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
  JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
  WHERE i.indrelid = v_rel AND i.indisprimary;

  IF v_pk_cols IS NULL OR array_length(v_pk_cols, 1) = 0 THEN
    RAISE EXCEPTION 'Mirror table %.% lacks a primary key', p_schema, p_table;
  END IF;

  SELECT ARRAY_AGG(c)
    INTO v_non_pk_cols
  FROM unnest(v_all_cols) AS c
  WHERE NOT (c = ANY(v_pk_cols));

  SELECT string_agg(format('%I', c), ', ') INTO v_pk_list FROM unnest(v_pk_cols) c;
  SELECT string_agg(format('%I', c), ', ') INTO v_col_list FROM unnest(v_all_cols) c;
  SELECT string_agg(format('COALESCE(elem->>%L, '''')', c), ' || '':'' || ')
    INTO v_pk_expr
  FROM unnest(v_pk_cols) c;

  IF v_non_pk_cols IS NOT NULL AND array_length(v_non_pk_cols, 1) > 0 THEN
    SELECT string_agg(format('%I = EXCLUDED.%I', c, c), ', ')
      INTO v_update_set
    FROM unnest(v_non_pk_cols) c;

    EXECUTE format(
      'WITH src AS (SELECT DISTINCT ON (%s) * FROM jsonb_populate_recordset(NULL::%I.%I, $1)),
       ins AS (
         INSERT INTO %I.%I (%s) SELECT %s FROM src
         ON CONFLICT (%s) DO UPDATE SET %s
         RETURNING 1
       )
       SELECT count(*) FROM ins',
      v_pk_list, p_schema, p_table,
      p_schema, p_table, v_col_list, v_col_list,
      v_pk_list, v_update_set
    )
    INTO v_upserted
    USING p_rows;
  ELSE
    EXECUTE format(
      'WITH ins AS (
         INSERT INTO %I.%I (%s)
         SELECT %s FROM jsonb_populate_recordset(NULL::%I.%I, $1)
         ON CONFLICT (%s) DO NOTHING
         RETURNING 1
       )
       SELECT count(*) FROM ins',
      p_schema, p_table, v_col_list,
      v_col_list, p_schema, p_table,
      v_pk_list
    )
    INTO v_upserted
    USING p_rows;
  END IF;

  -- Append only new or changed row snapshots into public.dw_raw_change_history
  EXECUTE format(
    'WITH incoming AS (
       SELECT DISTINCT ON (record_pk)
         (%s) AS record_pk,
         md5(elem::text) AS row_hash,
         elem AS payload
       FROM jsonb_array_elements($1) AS elem
     ),
     latest AS (
       SELECT DISTINCT ON (h.record_pk)
         h.record_pk,
         h.row_hash
       FROM public.dw_raw_change_history h
       WHERE h.source_schema = $2
         AND h.table_name = $3
         AND h.record_pk IN (SELECT record_pk FROM incoming)
       ORDER BY h.record_pk, h.recorded_at DESC, h.history_id DESC
     ),
     changed AS (
       SELECT i.record_pk, i.row_hash, i.payload
       FROM incoming i
       LEFT JOIN latest l ON l.record_pk = i.record_pk
       WHERE l.row_hash IS DISTINCT FROM i.row_hash
     ),
     arch AS (
       INSERT INTO public.dw_raw_change_history (etl_run_id, source_schema, table_name, record_pk, row_hash, payload)
       SELECT $4, $2, $3, c.record_pk, c.row_hash, c.payload FROM changed c
       RETURNING 1
     )
     SELECT count(*) FROM arch',
    v_pk_expr
  )
  INTO v_history_inserted
  USING p_rows, p_schema, p_table, p_etl_run_id;

  RETURN jsonb_build_object('upserted', v_upserted, 'historyInserted', v_history_inserted);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_bronze_mirror_stats()
RETURNS TABLE (
  source_schema TEXT,
  table_name TEXT,
  row_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec RECORD;
  v_cnt BIGINT;
BEGIN
  IF NOT public.can_access_bronze_mirror() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  FOR rec IN
    SELECT t.table_schema::TEXT AS s_name, t.table_name::TEXT AS t_name
    FROM information_schema.tables t
    WHERE t.table_schema IN ('src_manga', 'src_anime', 'src_merch')
      AND t.table_type = 'BASE TABLE'
    ORDER BY t.table_schema, t.table_name
  LOOP
    EXECUTE format('SELECT count(*) FROM %I.%I', rec.s_name, rec.t_name) INTO v_cnt;
    source_schema := rec.s_name;
    table_name := rec.t_name;
    row_count := v_cnt;
    RETURN NEXT;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.read_bronze_table(
  p_schema TEXT,
  p_table TEXT,
  p_limit INTEGER DEFAULT 50,
  p_offset INTEGER DEFAULT 0,
  p_search TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rel REGCLASS;
  v_rows JSONB;
  v_search TEXT := NULLIF(btrim(COALESCE(p_search, '')), '');
BEGIN
  IF NOT public.can_access_bronze_mirror() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_schema NOT IN ('src_manga', 'src_anime', 'src_merch') THEN
    RAISE EXCEPTION 'Invalid mirror schema: %', p_schema;
  END IF;

  v_rel := to_regclass(format('%I.%I', p_schema, p_table));
  IF v_rel IS NULL THEN
    RAISE EXCEPTION 'Mirror table %.% does not exist', p_schema, p_table;
  END IF;

  IF v_search IS NULL THEN
    EXECUTE format(
      'SELECT COALESCE(jsonb_agg(to_jsonb(r)), ''[]''::jsonb)
       FROM (SELECT * FROM %I.%I LIMIT %s OFFSET %s) r',
      p_schema,
      p_table,
      GREATEST(1, LEAST(p_limit, 10000)),
      GREATEST(0, p_offset)
    )
    INTO v_rows;
  ELSE
    EXECUTE format(
      'SELECT COALESCE(jsonb_agg(to_jsonb(r)), ''[]''::jsonb)
       FROM (
         SELECT * FROM %I.%I t
         WHERE to_jsonb(t)::text ILIKE ''%%'' || $1 || ''%%''
         LIMIT %s OFFSET %s
       ) r',
      p_schema,
      p_table,
      GREATEST(1, LEAST(p_limit, 10000)),
      GREATEST(0, p_offset)
    )
    INTO v_rows
    USING v_search;
  END IF;

  RETURN v_rows;
END;
$$;

-- Relax NOT NULL constraints on non-PK columns across Bronze mirror schemas so
-- unexpected NULL values or schema drift in department DBs never abort syncs.
DO $$
DECLARE
  col_rec RECORD;
BEGIN
  FOR col_rec IN
    SELECT c.table_schema, c.table_name, c.column_name
    FROM information_schema.columns c
    WHERE c.table_schema IN ('src_manga', 'src_anime', 'src_merch')
      AND c.is_nullable = 'NO'
      AND NOT EXISTS (
        SELECT 1
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON kcu.constraint_name = tc.constraint_name
         AND kcu.table_schema = tc.table_schema
         AND kcu.table_name = tc.table_name
        WHERE tc.constraint_type = 'PRIMARY KEY'
          AND tc.table_schema = c.table_schema
          AND tc.table_name = c.table_name
          AND kcu.column_name = c.column_name
      )
  LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I ALTER COLUMN %I DROP NOT NULL',
      col_rec.table_schema,
      col_rec.table_name,
      col_rec.column_name
    );
  END LOOP;
END $$;
