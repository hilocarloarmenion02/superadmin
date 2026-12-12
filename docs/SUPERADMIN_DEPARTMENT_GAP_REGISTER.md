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

The Merchandise repository contains a Supabase migration history for storefront, checkout/payment, supplier sourcing, customer receipts, production operations, operational data cleanup, catalog/account tools, and customer account removal. This is evidence that substantial operational source data exists in the Merchandise project. Exact source-to-warehouse field mappings and successful live extraction still need runtime verification.

### Connector status caveat

The Superadmin base migration seeds Merchandise with a `merch_supabase` adapter and a field map for products, variants, orders, order items, and profiles. Manga and Anime are seeded as `sandbox`. All connectors are seeded with `write_enabled = false` and `last_sync_status = 'never'`. Treat those as initial configuration values, not proof of a successful current connection.

## 2. Fix classification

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
| Merchandise catalog/order/variant ingestion and reconciliation | SUPERADMIN ONLY if current source tables and credentials are accessible; otherwise UNVERIFIED | Merchandise has operational migrations and Superadmin has a Merchandise adapter mapping. Validate exact fields and runtime access before changing Merchandise. |
| Merchandise production, supplier sourcing, payment/refund and customer-remedy executive reporting | SUPERADMIN ONLY if those events are already queryable in Merchandise; otherwise BOTH | The Merchandise repository has migrations for these operational areas. Confirm which event fields are actually exposed to the ETL before designing warehouse facts. |
| Manga sales/subscription/print inventory ingestion | UNVERIFIED | The Manga department repository is unavailable; Superadmin's Manga adapter is sandbox-seeded. |
| Anime watch/completion/subscription ingestion | UNVERIFIED | The Anime department repository is unavailable; Superadmin's Anime adapter is sandbox-seeded. |

## 3. Safe read-only SQL diagnostics

Run these against the **Superadmin central Supabase project**. They inspect current state only; they do not mutate records.

### 3.1 Connector configuration and sync state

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

### 3.2 ETL health by department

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

### 3.3 Staging coverage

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

### 3.4 Warehouse fact coverage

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

### 3.5 Data-quality exceptions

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

## 4. Security correction to schedule before production use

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

## 5. Next implementation order

1. Run the read-only diagnostics above and record actual connector, ETL, staging, and fact coverage.
2. Verify Merchandise extraction against the real Merchandise schema; map only fields that exist and are readable.
3. Add central SQL views for executive summaries only after source facts and their grain are confirmed.
4. Review and test the RLS correction; apply as a separate reviewed migration, not as an unreviewed dashboard query.
5. Keep Manga and Anime marked **UNVERIFIED** until their actual department repositories and live source schemas are available.
6. Only request department code changes when the required business event is genuinely not captured by its source system.

## 6. Evidence boundaries

This register is based on repository files, not a live database query. A migration in Git proves intended schema/code history; it does not prove that it has been applied to production, that data exists, or that a connector succeeds. All runtime status must be established by running the diagnostics and checking the current deployment/database.
