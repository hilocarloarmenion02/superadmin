# Superadmin ↔ Department Gap Register (Initial Evidence-Based Pass)

**Scope checked:** `hilocarloarmenion02/superadmin` (`main`) and `ahron-sys/loxadaacm` (`master`).
**Not assessed:** Manga & Light Novel and Anime department repositories are not available for this pass. Do not infer their implementation from Superadmin's sandbox adapters or similarly named repositories.

## 1. What is already present

### Superadmin warehouse/control-plane schema

The current warehouse migration defines:

- Organization and connector registry: `organizations`, `org_connectors`.
- ETL observability: `etl_runs`, `etl_data_quality_logs`.
- Staging: `stg_products`, `stg_transactions`.
- Shared dimensions: organization, time, user, title, arc, character, and SCD2 product.
- Facts: `fact_sales`, `fact_views`, `fact_subs`, `fact_inventory_snapshot`.
- Audit and decision records: `admin_audit_logs`, `prescriptive_decisions`.

These tables make read-only reporting and quality checks possible. Their existence does **not** prove that a department currently sends live data into them.

### Merchandise evidence

The Merchandise repository contains a Supabase migration history for storefront, checkout/payment, supplier sourcing, customer receipts, production operations, operational data cleanup, catalog/account tools, and customer account removal.

The original storefront schema already gives `created_at` timestamps to products, variants, profiles, orders, and order items, and `updated_at` to products, variants, profiles, and orders. The newer operational migrations also contain event-specific timestamps, including payment confirmation and event creation timestamps. These are passive facts: the database/system records when an event or row was created/updated without asking a user to type a timestamp.

This is the key low-effort opportunity: **collect, preserve, and report timestamps that the department already records.** Do not add forms or ask staff to enter dates that the database already knows.

### Connector status caveat

The Superadmin base migration seeds Merchandise with a `merch_supabase` adapter and a field map for products, variants, orders, order items, and profiles. Manga and Anime are seeded as `sandbox`. All connectors are seeded with `write_enabled = false` and `last_sync_status = 'never'`. Treat those as initial configuration values, not proof of a successful current connection.

## 2. Passive vs active information — working definition

For this project:

- **PASSIVE information:** system-generated or system-observed information, especially timestamps and automatically recorded events. Examples: row created/updated time, order placed time, payment event received time, payment confirmed time, stock movement recorded time, status-history entry time, ETL extraction time, and last successful sync time.
- **ACTIVE information:** information a person must deliberately supply or decide. Examples: reason for a cancellation, supplier quotation amount, inspection result, customer remedy choice, exception explanation, approval decision, or manually entered delivery/production date when no integrated system can observe it.

**Rule:** If the system already knows the fact, capture it automatically. If the system can infer it from an existing event or timestamp, derive it in SQL. Only ask a user when the information is genuinely a human decision, observation, or external fact unavailable to the system.

Do not confuse:
- `created_at`: when the source row was created;
- event timestamp: when the business event occurred/was received/was confirmed;
- `extracted_at`: when Superadmin fetched the source row;
- `loaded_at`: when the warehouse stored the fact.

Keep these separate. Never replace the source event time with the ETL extraction time.

## 3. Fix classification

Use these labels consistently:

- **SQL ONLY:** source data is already present in the central database; a view/query/index or aggregation is sufficient.
- **SUPERADMIN ONLY:** department data is already captured and accessible, but central extraction, mapping, display, or reconciliation is missing.
- **DEPARTMENT CHANGE:** the department does not capture the required event or field.
- **BOTH:** the department must emit/capture data and Superadmin must ingest or present it.
- **UNVERIFIED:** source repository or runtime evidence is unavailable.

| Gap / opportunity | Initial classification | Why |
|---|---|---|
| ETL run health and last successful load reporting | SQL ONLY, if ETL rows are being written | `etl_runs` already stores status, record counts, quality score, start and finish times. |
| Data-quality exception summary by department | SQL ONLY, if quality logs are populated | `etl_data_quality_logs` already stores organization, severity, rule, table, affected count and message. |
| Central product and transaction staging counts | SQL ONLY | Staging tables already contain organization and extraction timestamps. |
| Cross-department sales and subscription summaries | SQL ONLY after facts are loaded | `fact_sales` and `fact_subs` already provide shared organization/time/user dimensions and measures. |
| Merchandise product/order/variant created and updated timelines | SUPERADMIN ONLY | Merchandise already records the basic row timestamps; Superadmin should ingest and expose them rather than ask staff to re-enter dates. |
| Merchandise payment lifecycle timestamps | SUPERADMIN ONLY for already-recorded payment events; UNVERIFIED for any missing event | The source migration records payment events and payment confirmation time. Map the exact existing timestamp columns and report event latency. |
| Merchandise inventory movement and status-history timelines | SUPERADMIN ONLY for existing recorded event timestamps; UNVERIFIED pending full field mapping | Operational migrations include movement/history event records. Preserve their source timestamps during extraction. |
| Merchandise production/supplier/fulfillment human-entered details | ACTIVE / UNVERIFIED field-by-field | A timestamp can be passive while the reason, decision, quantity, inspection result, or approval itself remains active. Do not assume all operational fields are automatically knowable. |
| Manga sales/subscription/print inventory ingestion | UNVERIFIED | The Manga department repository is unavailable; Superadmin's Manga adapter is sandbox-seeded. |
| Anime watch/completion/subscription ingestion | UNVERIFIED | The Anime department repository is unavailable; Superadmin's Anime adapter is sandbox-seeded. |

## 4. Passive-data implementation — do this before asking departments to change workflows

### 4.1 Preserve source timestamps in staging

The current staging tables have `extracted_at`, but source timestamps should be retained separately in the source payload or explicit columns. For Merchandise, map at least:

- products: `created_at`, `updated_at`;
- product_variants: `created_at`, `updated_at`;
- profiles: `created_at`, `updated_at`;
- orders: `created_at`, `updated_at`;
- order_items: `created_at`;
- payment records/events: source event creation/receipt time and payment confirmation time where present;
- inventory movements and status history: source event creation time where present.

The Merchandise connector currently maps the core tables but the actual field mapping must be verified against the complete live schema and RLS permissions. Do not claim these timestamps are already reaching the warehouse until a successful ETL run proves it.

### 4.2 Read-only source timestamp inventory

Run this against the **Merchandise Supabase project** to discover timestamp columns without changing data:

```sql
select
  table_schema,
  table_name,
  column_name,
  data_type,
  column_default
from information_schema.columns
where table_schema = 'public'
  and (
    column_name ilike '%created_at%'
    or column_name ilike '%updated_at%'
    or column_name ilike '%_at'
    or column_name ilike '%timestamp%'
  )
order by table_name, ordinal_position;
```

### 4.3 Read-only timeline query for core storefront records

Run against the **Merchandise Supabase project**:

```sql
select
  'product' as source_type,
  id::text as source_id,
  created_at as source_created_at,
  updated_at as source_updated_at
from public.products
union all
select
  'product_variant',
  id::text,
  created_at,
  updated_at
from public.product_variants
union all
select
  'profile',
  id::text,
  created_at,
  updated_at
from public.profiles
union all
select
  'order',
  id::text,
  created_at,
  updated_at
from public.orders
order by source_created_at desc;
```

This query deliberately excludes order items because that table has `created_at` but no `updated_at` in the original storefront schema. Add payment, inventory, and status-history events only after confirming their exact timestamp column names from the inventory query above.

### 4.4 Useful passive metrics

Once those timestamps are ingested, Superadmin can calculate without additional staff input:

- order-to-payment-confirmation duration;
- time from order creation to first status transition;
- time spent in each status, if status history has timestamps;
- payment event arrival/processing delay;
- product catalog age and last-update age;
- inventory movement recency;
- supplier/production workflow elapsed time where each stage already has a timestamp;
- source-to-warehouse extraction and load delay.

For duration metrics, subtract timestamps; do not ask staff to type elapsed minutes.

## 5. Safe read-only SQL diagnostics — Superadmin central database

Run these against the **Superadmin central Supabase project**. They inspect current state only; they do not mutate records.

### 5.1 Connector configuration and sync state

```sql
select
  o.slug as organization,
  o.name,
  c.adapter_type,
  c.write_enabled,
  c.last_sync_status,
  c.last_synced_at,
  c.last_error,
  c.field_mapping
from public.organizations o
left join public.org_connectors c on c.organization_id = o.id
order by o.pipeline_stage, o.slug;
```

### 5.2 ETL health by department

```sql
select
  organization_slug,
  status,
  count(*) as run_count,
  max(started_at) as latest_started_at,
  max(finished_at) as latest_finished_at,
  sum(records_extracted) as extracted,
  sum(records_loaded) as loaded,
  round(avg(quality_score), 2) as avg_quality_score
from public.etl_runs r
left join lateral (
  select distinct organization_slug
  from public.etl_data_quality_logs q
  where q.etl_run_id = r.id
) q on true
group by organization_slug, status
order by organization_slug, status;
```

**Interpretation:** ETL runs are not natively keyed by organization in the current schema; organization is only available in quality logs. A run with no quality-log row will not appear in this grouped result. Do not treat this query as a definitive per-organization run ledger.

### 5.3 Staging coverage

```sql
select
  o.slug as organization,
  (select count(*) from public.stg_products p where p.organization_slug = o.slug) as staged_products,
  (select max(extracted_at) from public.stg_products p where p.organization_slug = o.slug) as latest_product_extract,
  (select count(*) from public.stg_transactions t where t.organization_slug = o.slug) as staged_transactions,
  (select max(extracted_at) from public.stg_transactions t where t.organization_slug = o.slug) as latest_transaction_extract
from public.organizations o
order by o.pipeline_stage, o.slug;
```

### 5.4 Warehouse fact coverage

```sql
select 'fact_sales' as fact_table, o.org_slug, count(*) as rows, max(f.loaded_at) as latest_loaded_at
from public.fact_sales f join public.dim_organization o using (org_key)
group by o.org_slug
union all
select 'fact_views', o.org_slug, count(*), max(f.loaded_at)
from public.fact_views f join public.dim_organization o using (org_key)
group by o.org_slug
union all
select 'fact_subs', o.org_slug, count(*), max(f.loaded_at)
from public.fact_subs f join public.dim_organization o using (org_key)
group by o.org_slug
union all
select 'fact_inventory_snapshot', o.org_slug, count(*), max(f.loaded_at)
from public.fact_inventory_snapshot f join public.dim_organization o using (org_key)
group by o.org_slug
order by org_slug, fact_table;
```

### 5.5 Data-quality exceptions

```sql
select
  organization_slug,
  severity,
  rule_name,
  affected_table,
  count(*) as log_entries,
  sum(records_affected) as affected_records,
  max(created_at) as latest_occurrence
from public.etl_data_quality_logs
group by organization_slug, severity, rule_name, affected_table
order by
  case severity when 'error' then 1 when 'warning' then 2 else 3 end,
  organization_slug,
  rule_name;
```

## 6. Security correction to schedule before production use

**Finding:** The base Superadmin migration creates the policy condition `public.is_loxada_operator() OR auth.uid() IS NOT NULL` for the listed tables. For authenticated users, the second condition is true for any signed-in user, so the policy does not actually restrict access to Loxada operators.

The following is a proposed follow-up migration, not yet applied. Review it against intended user access and test with separate operator/non-operator accounts before production rollout.

```sql
do $$
declare
  tbl text;
  tables_list text[] := array[
    'superadmin_profiles', 'system_settings', 'organizations', 'org_connectors',
    'etl_runs', 'etl_data_quality_logs', 'admin_audit_logs', 'prescriptive_decisions',
    'stg_products', 'stg_transactions',
    'dim_organization', 'dim_time', 'dim_user', 'dim_title', 'dim_arc',
    'dim_character', 'dim_product', 'fact_sales', 'fact_views', 'fact_subs',
    'fact_inventory_snapshot'
  ];
begin
  foreach tbl in array tables_list loop
    execute format(
      'drop policy if exists "Loxada operators full access" on public.%I',
      tbl
    );
    execute format(
      'create policy "Loxada operators full access" on public.%I
       for all to authenticated
       using (public.is_loxada_operator())
       with check (public.is_loxada_operator())',
      tbl
    );
  end loop;
end $$;
```

This keeps the existing operator-role definition (active Superadmin profile) and removes the blanket authenticated-user fallback. Verify bootstrap/admin recovery and all application access paths before applying.

## 7. Next implementation order

1. Run the read-only timestamp inventory on Merchandise and confirm exact event timestamp columns.
2. Map all existing passive timestamps into Superadmin staging/warehouse; keep source event time, extraction time, and load time separate.
3. Add SQL views for event timelines and elapsed-time metrics; do not add manual timestamp inputs.
4. Run the read-only connector, ETL, staging, and fact diagnostics and record actual coverage.
5. Review and test the RLS correction; apply as a separate reviewed migration.
6. Keep Manga and Anime marked **UNVERIFIED** until their actual department repositories and live source schemas are available.
7. Only request a department code change when a required event timestamp genuinely is not recorded by the source system.

## 8. Evidence boundaries

This register is based on repository files, not a live database query. A migration in Git proves intended schema/code history; it does not prove that it has been applied to production, that data exists, or that a connector succeeds. All runtime status must be established by running the diagnostics and checking the current deployment/database.
