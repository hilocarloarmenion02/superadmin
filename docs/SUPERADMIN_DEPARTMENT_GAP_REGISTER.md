# Superadmin ↔ Department Integration Gap Register (Reuse-First)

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

Use these labels consistently. Classify the actual cause of the gap, not merely the fact that a field is absent from a Superadmin feed:

- **MAPPING / NAMING:** the department already records the information, but names, identifiers, data types, relationships, or field mappings do not line up.
- **ACCESS / QUERY:** the department already records the information, but Superadmin does not request it or lacks the required read access.
- **SUPERADMIN PRESENTATION:** the information is already ingested, but a central view, metric, join, or report does not expose it correctly.
- **DERIVABLE:** the required value can be calculated from existing records/events/timestamps; calculate it centrally rather than asking staff to enter it.
- **GENUINELY MISSING:** only use after checking the real department schema and workflow and confirming that the source does not record the required fact.
- **UNVERIFIED:** the correct source repository, live schema, permissions, or runtime evidence is unavailable. Do not prescribe a department change while the gap is unverified.

**Default approach:** reuse existing source data. Fix naming, mapping, queries, permissions, joins, and calculations first. A new Superadmin column/table is justified only when the existing central model cannot faithfully represent an already-existing source fact. A department workflow or data-capture change is a last resort, not the default.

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

The current staging tables have `extracted_at`. Preserve source timestamps in the existing source payload where that is sufficient; add explicit central columns only if the current transformations/reports cannot reliably read and retain the source values. For Merchandise, map at least:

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

## 9. Department-by-department contract comparison (Superadmin expectation vs current adapter)

This section separates Superadmin's desired source contract, department schemas documented in the Superadmin ERD, and what the current Superadmin adapter actually requests and loads. A documented department table is not proof that it exists in the live production database. A sandbox row is not a live department record.

### 9.1 Merchandise (LOXADA ACM)

**Superadmin expects:** products, variants, orders, order items, profiles, stock/reserved quantities, sales/payment status, and product/customer identifiers. Its wider ERD also describes inventory movements, suppliers, payments, shipments, and returns.

**Current connector actually requests:**
- products: catalog attributes, created_at, updated_at;
- product_variants: size, stock, reserved stock, created_at, updated_at;
- orders: customer, status, payment status/method, currency, total, created_at;
- order_items: product, quantity, unit price, size, created_at;
- profiles: customer identity/name/role, created_at.

**Not currently requested by the inspected Superadmin adapter (this does not mean the department lacks these records):**
- inventory_movements (movement type, quantity delta, reference, event time);
- supplier_registry (supplier identity, lead time, active state);
- payments (provider reference, amount, status, paid_at);
- shipments (carrier/tracking/status, shipped_at, delivered_at);
- returns (reason/status/refund amount, requested_at);
- order updated_at and payment/status transition history, where present.

**Assessment**
- Product/variant/order/order-item/profile timestamps: **EASY — Superadmin-only mapping**, because the connector already fetches these rows and some source timestamps. Preserve source timestamps rather than replacing them with ETL time.
- Order update/status lifecycle: **EASY–MODERATE — Superadmin mapping**, if source fields/history exist; current order select omits updated_at.
- Payment, shipment, return and inventory-movement timelines: **MODERATE — adapter + staging/fact/view changes**, provided source tables and permissions exist. No department workflow change is needed just to expose timestamps already recorded.
- Supplier performance and contractual compensation: **MODERATE–HARD**. Supplier master/lead-time data can be mapped, but quotation, commitment, acceptance, payable, credit and settlement facts require source records and human approvals where those are genuine decisions.
- Return reason, inspection outcome, remedy choice and exception explanation: **ACTIVE information**, not passive extraction unless already recorded by a workflow.

**Limitation:** the Merchandise ERD documents these operational tables, but current connector code does not request them. Confirm actual production schema and service-role/RLS access before adding queries.

### 9.2 Manga & Light Novel

**Superadmin expects:** publication catalog and sales for fact_sales; reader/subscription records for fact_subs; title/IP metadata and chapter/arc hierarchy for dimensions; branch inventory for stock reporting.

**Department schema documented in Superadmin ERD:** manga_readers, ip_titles, publications, chapters, branch_inventory, reader_subscriptions, manga_orders, and manga_order_lines.

**Current Superadmin integration:** no live Manga adapter is wired. org_connectors seeds Manga as sandbox; ETL uses static SANDBOX_MANGA_PRODUCTS and SANDBOX_MANGA_TRANSACTIONS. There is no live extraction of the documented Manga tables.

**Not currently present in the inspected Superadmin feed (source-side existence is unverified):**
- reader identity and subscription lifecycle;
- chapter publication events and title/arc relationships;
- branch-level stock and reserved quantities;
- order header and line-level source identifiers/timestamps;
- source-native order, payment and fulfillment event times.

**Assessment**
- ETL/load timestamps and timestamps already in source rows: **EASY once a live connector exists**, because Superadmin can capture extraction/load times automatically and map source event times.
- Publications, orders and order lines into staging and fact_sales: **MODERATE — new live adapter and field mapping**.
- Reader subscriptions into fact_subs: **MODERATE — adapter plus subscription fact mapping**.
- Branch inventory into fact_inventory_snapshot: **MODERATE — adapter plus branch/location-aware inventory grain**. Current fact table has no branch key, so branch-level reporting needs a schema extension if branch detail must be retained.
- Chapter/arc/title metadata: **MODERATE — dimension mapping**, with a source-to-Superadmin key/slug contract.
- Missing human facts (editorial approval, print inspection, cancellation reason, etc.): **ACTIVE / workflow-dependent**, not an automatic timestamp fix.

**Evidence boundary:** Manga's source repository was not available in this pass. These table names/fields come from Superadmin's ERD, while current sandbox status comes from Superadmin's migration and ETL code. Do not treat the ERD as verified live schema.

### 9.3 Anime

**Superadmin expects:** series/title, arcs, characters, episode/watch completion events for fact_views, and streaming subscription/MRR events for fact_subs.

**Department schema documented in Superadmin ERD:** anime_users, anime_series, story_arcs, anime_characters, episodes, streaming_plans, anime_subscriptions, and watch_sessions.

**Current Superadmin integration:** no live Anime adapter is wired. org_connectors seeds Anime as sandbox; ETL loads static SANDBOX_ANIME_PRODUCTS, SANDBOX_WATCH_FACTS, and SANDBOX_SUBSCRIPTION_FACTS.

**Missing from the current Superadmin feed:**
- live user and series catalog;
- episode, arc and featured-character relationships;
- actual watch-session events, duration and completion percentage;
- subscription lifecycle, plan, start/cancel events and MRR;
- source-native timestamps and identifiers for deduplication.

**Assessment**
- Automatic extraction/load telemetry: **EASY after a live connector exists**.
- Series/episode/arc/character dimensions: **MODERATE — new live adapter and dimension mapping**.
- Watch sessions to fact_views: **MODERATE — new adapter and event-grain/deduplication mapping**.
- Subscription lifecycle to fact_subs: **MODERATE — new adapter and subscription fact mapping**.
- Missing human facts (licensing approval, editorial decisions, exception rationale): **ACTIVE / workflow-dependent**.

**Evidence boundary:** Anime's source repository was not available in this pass. These table names/fields come from Superadmin's ERD; current sandbox status comes from Superadmin's migration and ETL code. Do not treat the ERD as verified live schema.

### 9.4 Central representation and observability checks (not automatic schema-change requests)

These are checks against Superadmin's current model. They do **not** mean that new tables or columns should automatically be created. First inspect the source payloads, existing mappings, and downstream queries.

| Observed limitation | First correction to attempt | Add central schema only if |
|---|---|---|
| `stg_products` and `stg_transactions` expose `extracted_at`, while source timestamps may remain in `raw_payload` | Confirm the adapter selects the source timestamp fields and that transformations preserve/read them correctly | Existing payload/mapping cannot reliably retain or query the source timestamps |
| Fact tables retain `loaded_at` but may not expose the original business event time | Map the source event timestamp into the existing fact/time-dimension flow; derive durations from source events | The current fact grain/model has no faithful place to retain a required source event timestamp |
| `fact_inventory_snapshot` has no branch/location key | Check whether the current source and report require branch-level analysis; preserve location in existing payload/mapping if possible | Branch-level inventory is a confirmed requirement and the current grain cannot represent it |
| `etl_runs` has no direct organization key | Check whether the ETL runner already knows the organization and whether run-to-organization linkage exists elsewhere | Department-level run attribution cannot be reliably derived or joined from existing records |
| No dedicated central staging tables for some operational event types | Check whether existing generic staging/raw payload can carry the source records and whether central transformations can consume them | A distinct event grain, retention, or relationship cannot be represented safely in the existing staging model |
| Sandbox arrays can populate facts without live department feeds | Correct source-mode labels, connector status, and report provenance; keep sandbox clearly separate from production | A missing provenance field prevents the system from distinguishing sandbox from live source data |

### 9.5 Reuse-first correction order

1. Verify each department's real source schema, exact table/column names, identifiers, relationships, and read permissions.
2. Compare those source fields with the Superadmin adapter's select lists and field maps. Correct naming and mapping mismatches first.
3. Request existing tables/events that Superadmin currently omits, but only after confirming they exist and are accessible.
4. Preserve source timestamps and identifiers through the existing raw/staging path. Keep source event time, `extracted_at`, and `loaded_at` distinct.
5. Use SQL views and transformations for derived durations, lifecycle metrics, and reconciliations wherever existing records make them calculable.
6. Change Superadmin's schema only when a verified source fact cannot be represented or queried reliably in the current model.
7. Request a department workflow/data-capture change only when the required fact is confirmed genuinely absent and cannot be derived or obtained from another existing system.
8. Keep Manga and Anime unverified until their correct repositories and live schemas are identified; do not turn ERD-only table names into implementation requirements.

**Overall assessment:** Most confirmed Merchandise opportunities should first be treated as adapter/query/mapping work over data the department already records. Manga and Anime cannot yet be classified as department deficiencies because their correct source repositories and live schemas have not been verified. Do not build new department forms or duplicate fields to satisfy Superadmin naming conventions. This document is an integration correction register, not a request to expand department workflows.
