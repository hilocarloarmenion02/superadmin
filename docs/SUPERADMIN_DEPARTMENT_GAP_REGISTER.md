# Superadmin ↔ Department Integration Gap Register

**Purpose:** Identify information Superadmin expects, determine whether the departments already record it, and correct the connection so Superadmin can access and interpret it.

**This is an integration-alignment document, not a request to expand department workflows.**

## 1. Governing rule: reuse before adding

The objective is to make Superadmin understand and retrieve information the departments already know.

Use this order for every gap:

1. **Find the source:** inspect the actual department repository, live schema, existing records, and workflow.
2. **Match the meaning:** compare source table/column names, identifiers, data types, relationships, and event meanings with Superadmin's expected fields.
3. **Correct the connection:** fix naming/field maps, select lists, joins, permissions, API queries, transformations, or report logic.
4. **Derive centrally:** calculate values from existing source records and timestamps in SQL where possible.
5. **Change a schema only if necessary:** add a Superadmin representation only when an existing source fact cannot be retained or represented reliably in the current central model.
6. **Change a department only as a last resort:** do so only after confirming the required fact genuinely is not recorded and cannot be derived or obtained from another existing system.

A field missing from a Superadmin query is **not** proof that the department lacks the information. A naming mismatch is not a missing business feature. Do not create duplicate fields or staff forms just to match Superadmin's preferred names.

## 2. Passive and active information

- **Passive:** information the system already records automatically, especially timestamps and system-observed events. Examples include row creation/update time, payment confirmation time, status-history time, inventory movement time, and ETL extraction/load time.
- **Active:** a human decision, observation, or fact that the system cannot know by itself. Examples may include a cancellation reason, inspection result, remedy decision, approval, or an external event not captured by an integrated system.

**Priority:** capture passive information first. If a value is already known by a source system, retrieve it. If it can be calculated from existing records, derive it. Ask people only for genuinely human information.

Keep these timestamps distinct:

| Timestamp | Meaning |
|---|---|
| `created_at` | When the source row was created |
| Business event time | When the business event occurred, was received, or was confirmed |
| `extracted_at` | When Superadmin fetched the source data |
| `loaded_at` | When the warehouse stored the data |

Never substitute extraction or load time for the source business event time.

## 3. How to classify a finding

| Classification | Meaning | First response |
|---|---|---|
| **NAMING / MAPPING** | Source has the information, but names, keys, types, or field mappings differ | Correct the mapping; do not add a duplicate field |
| **QUERY / ACCESS** | Source has the information, but Superadmin does not request it or cannot read it | Correct the query, connector, or read permissions |
| **TRANSFORMATION / JOIN** | Data is retrieved but interpreted, related, deduplicated, or aggregated incorrectly | Correct central transformation and relationship logic |
| **REPORTING** | Data is already available centrally but not exposed correctly | Fix the view, metric, or report |
| **DERIVABLE** | Required value can be calculated from existing records/events | Calculate centrally in SQL |
| **CENTRAL MODEL LIMITATION** | A verified source fact cannot be represented reliably in the current Superadmin model | Consider the smallest necessary central-model adjustment |
| **GENUINELY MISSING** | Actual source inspection confirms the department does not record the required fact and it cannot be derived elsewhere | Only now assess a department-side change |
| **UNVERIFIED** | Correct source repository, live schema, permissions, or runtime evidence is unavailable | Do not label it a department deficiency or prescribe a department change |

Do not classify an item as genuinely missing merely because it is absent from an adapter, staging table, or ERD.

## 4. Evidence and current integration status

### 4.1 Superadmin

The inspected Superadmin warehouse/control-plane migration defines:

- Organization and connector registry: `organizations`, `org_connectors`.
- ETL observability: `etl_runs`, `etl_data_quality_logs`.
- Staging: `stg_products`, `stg_transactions`.
- Shared dimensions and facts, including `fact_sales`, `fact_views`, `fact_subs`, and `fact_inventory_snapshot`.

The existence of these structures describes Superadmin's central model. It does not prove that live department data is connected, current, or complete.

The base migration seeds Merchandise with a `merch_supabase` adapter and core field mapping. Manga and Anime are seeded as `sandbox`. Seeded connector values such as `last_sync_status = 'never'` are initial configuration, not evidence of a successful live sync.

### 4.2 Merchandise (LOXADA ACM)

**Repositories checked:** Superadmin `hilocarloarmenion02/superadmin` (`main`) and Merchandise `ahron-sys/loxadaacm` (`master`).

The Merchandise repository's migration history shows existing storefront and operational data structures. The original storefront schema records timestamps for products, variants, profiles, orders, and order items; the operational migrations also contain event-specific timestamps, including payment-related timestamps.

The inspected Superadmin adapter currently requests these core source areas:

- `products`
- `product_variants`
- `orders`
- `order_items`
- `profiles`

The adapter's inspected order selection includes `created_at` but omits `updated_at`. The connector does not currently request the operational source areas listed below.

| Information Superadmin may need | What the inspected integration shows | Correct first action |
|---|---|---|
| Product, variant, profile, order, and order-item timestamps | Source timestamp fields exist in the department migration history; core tables are already queried | Verify exact select lists and field maps; pass existing timestamps through |
| Order update time | Source schema history includes order `updated_at`; inspected adapter selection omits it | Add the existing field to the Superadmin query/mapping if present in the deployed schema |
| Payment events and confirmation times | Operational migrations contain payment-related records/timestamps; adapter does not request them | Verify deployed table/column names and read access, then query/map existing records |
| Inventory movement and status-history events | Operational migration history indicates event/history records; adapter does not request them | Verify exact source tables, keys, and event timestamps, then map them |
| Shipment and return information | These are described in the wider operational model/documentation; live table/field availability must be checked | Inspect actual deployed schema before deciding whether this is query/mapping work |
| Supplier information and performance | Supplier-related source structures are present in migration history; exact measures and records need inspection | Map existing supplier facts first; do not invent missing commercial decisions or measurements |

**Current assessment:** the first Merchandise corrections are expected to be Superadmin-side query and mapping work over existing source data. Do not call any field genuinely missing until the deployed Merchandise schema and read permissions have been checked. If an operational table is absent from the adapter, that means it is not currently requested—not that Merchandise does not store it.

### 4.3 Manga & Light Novel

**Correct department repository and live schema:** not yet identified or verified.

Superadmin's own ERD documents Manga-related entities, and its seed/ETL code uses sandbox data. That is evidence of what Superadmin is designed to consume, not evidence of the real department's table names or capabilities.

| Superadmin reporting expectation | Current evidence | Status / next action |
|---|---|---|
| Publication/catalog and sales information | Represented in Superadmin's expected model and sandbox feed | **UNVERIFIED:** locate the correct department source and map its real catalog/order fields |
| Reader and subscription information | Represented in Superadmin's expected model and sandbox feed | **UNVERIFIED:** inspect actual source records and lifecycle fields |
| Title, chapter, and arc relationships | Represented in Superadmin's expected model/ERD | **UNVERIFIED:** compare actual department identifiers and relationships |
| Branch-level inventory | Represented in Superadmin's expected model/ERD | **UNVERIFIED:** inspect whether the source records location/branch with stock data |
| Source event timestamps | No live adapter/source mapping verified | **UNVERIFIED:** reuse source timestamps once the real source is identified |

Do not conclude that Manga lacks these capabilities, and do not build a new Manga workflow from Superadmin's ERD alone.

### 4.4 Anime

**Correct department repository and live schema:** not yet identified or verified.

Superadmin's own ERD documents Anime-related entities, and its seed/ETL code uses sandbox data. This describes Superadmin's intended input contract, not the actual Anime department schema.

| Superadmin reporting expectation | Current evidence | Status / next action |
|---|---|---|
| Series/title, arc, and character metadata | Represented in Superadmin's expected model/ERD | **UNVERIFIED:** inspect actual department catalog and relationships |
| Episode and watch-session/completion events | Represented in Superadmin's expected model and sandbox feed | **UNVERIFIED:** locate actual watch-event records and map their event grain |
| Streaming plans and subscription lifecycle | Represented in Superadmin's expected model and sandbox feed | **UNVERIFIED:** inspect actual subscription records and timestamps |
| Source event timestamps and stable identifiers | No live adapter/source mapping verified | **UNVERIFIED:** reuse existing source timestamps and IDs once the real source is identified |

Do not conclude that Anime lacks these capabilities, and do not build a new Anime workflow from Superadmin's ERD alone.

## 5. Read-only checks to establish the actual facts

These checks are for discovery and validation. They do not change department records.

### 5.1 Merchandise: discover existing timestamp columns

Run against the **Merchandise Supabase project**:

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

Use the result to confirm exact deployed table and column names before changing adapter queries. Migration history alone does not prove the production database has every migration applied.

### 5.2 Superadmin: inspect connector configuration

Run against the **Superadmin central Supabase project**:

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

Treat this as configuration and recorded status, not proof of live data completeness.

### 5.3 Superadmin: inspect staging coverage

Run against the **Superadmin central Supabase project**:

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

### 5.4 Superadmin: inspect fact coverage

Run against the **Superadmin central Supabase project**:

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

Rows in a fact table do not by themselves prove live production integration; confirm source mode/provenance and connector execution.

## 6. What not to change by default

- Do not add department forms to collect timestamps the system already records.
- Do not rename department database columns solely to match Superadmin. Map names centrally unless a shared contract genuinely requires a coordinated rename.
- Do not create duplicate source fields or duplicate event records.
- Do not add central columns/tables merely because a field is not currently displayed. First check raw payloads, existing staging, and transformations.
- Do not treat Superadmin ERD entities as verified department tables.
- Do not present sandbox data as live production data.
- Do not classify an item as a department deficiency until the correct source repository, deployed schema, and workflow have been inspected.
- Do not change RLS policies or production permissions as part of this gap register without a separate security review and explicit validation.

## 7. Corrective work order

1. **Merchandise:** verify the deployed schema and read permissions; compare exact source fields against the adapter's select lists and field maps.
2. **Merchandise:** correct omissions such as order `updated_at` and retrieve existing operational event records where they are confirmed to exist.
3. **Superadmin:** verify that source timestamps and identifiers survive extraction, staging, transformation, and reporting; preserve event time separately from extraction/load time.
4. **Superadmin:** fix incorrect joins, key mappings, status translations, deduplication, or reporting calculations found during validation.
5. **Manga & Light Novel:** identify the correct repository and source project, then repeat the same source-to-adapter comparison.
6. **Anime:** identify the correct repository and source project, then repeat the same source-to-adapter comparison.
7. Only after those checks, document any confirmed central-model limitation or genuinely missing source fact and propose the smallest necessary change.

## 8. Evidence boundaries and completion criteria

This register is based on repository/migration evidence and inspected Superadmin integration code. It is **not** a live production schema audit or proof of successful ETL execution.

A gap is considered corrected only when:

- the source table/field and its meaning are confirmed;
- the connector has permission to read it;
- Superadmin requests and maps it correctly;
- the data reaches the intended central staging/fact/view;
- identifiers, event timestamps, and relationships are preserved;
- a successful run or reproducible test verifies the result; and
- sandbox and production provenance are not confused.

**Bottom line:** this work is primarily about connecting existing knowledge across systems. Correct names, mappings, queries, permissions, transformations, and reports first. New department capture and new central schema are exceptions that require evidence—not the starting assumption.
