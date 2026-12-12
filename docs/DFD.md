# Loxada Entertainments — Data Flow Diagrams (DFD)

This document details the data movement across the **Loxada Superadmin Control Plane & Central Data Warehouse** at **Level 0 (Context)**, **Level 1 (System Processes 1.0–9.0 & Data Stores D1–D8)**, and **Level 2 (Explosion of Process 3.0: Update Central Data Warehouse)**.

---

## 1. DFD Level 0 — Context Diagram

```mermaid
flowchart LR
    EXT_ADMIN["External Entity:<br/>Executive Superadmin / Org Admin / Analyst"]
    EXT_MANGA["External Entity:<br/>Org A: Manga & Light Novel DB"]
    EXT_ANIME["External Entity:<br/>Org B: Anime Streaming DB"]
    EXT_MERCH["External Entity:<br/>Org C: Merchandise Supabase (LOXADA ACM)"]

    SYS(("0.0<br/>Loxada Superadmin &<br/>Central Data Warehouse"))

    EXT_ADMIN -->|"Auth Session, Catalog Edits, Connector Keys, ETL Triggers, OLAP Queries, Decision Approvals"| SYS
    SYS -->|"Executive KPIs, Multi-Org Catalog, OLAP Pivots, Forecasts, BI Reports, Audit Trails"| EXT_ADMIN

    EXT_MANGA -->|"Titles, Chapters, Branch Stock, Orders, Reader Subs"| SYS
    EXT_ANIME -->|"Series, Arcs, Characters, Watch Facts, Streaming Subs"| SYS
    EXT_MERCH -->|"Live Products, Product Variants, Orders, Profiles"| SYS
    SYS -->|"Write-Through Proxy Product Create/Update (when write_enabled)"| EXT_MERCH
```

### Level 0 External Entities Summary

| Entity | Role | Inbound Flows to System 0.0 | Outbound Flows from System 0.0 |
| :--- | :--- | :--- | :--- |
| **Executive Superadmin / Staff** | Platform governance & BI consumer | Login credentials, product/stock updates, connector Vault secrets, manual ETL trigger, OLAP slice/dice parameters, prescriptive decision approvals | Consolidated KPIs, BI reports, OLAP cube matrices, RFM/regression/association insights, SQL setup alerts |
| **Org A: Manga & Light Novel** | Source IP & print/digital publisher | Print/digital SKUs, chapter sales, branch inventory, Reader Nook subscriptions | Optional write-through / staging sync status |
| **Org B: Anime Streaming** | Episodic streaming adaptation | Series, arcs, characters, episode watch completion (`fact_views`), Simulcast/Fan Pass MRR (`fact_subs`) | Licensing greenlight decisions (`prescriptive_decisions`) |
| **Org C: Merchandise (LOXADA ACM)** | Physical apparel & collectibles | Live `products`, `product_variants`, `orders`, `order_items`, `profiles` via Supabase REST | Live `POST /rest/v1/products` & `PATCH /rest/v1/products` via Write-Through Proxy |

---

## 2. DFD Level 1 — System Decomposition (Processes 1.0–9.0 & Data Stores D1–D8)

```mermaid
flowchart TB
    ADMIN["Executive Superadmin / Operator"]
    ORGS["Federated Org Sources<br/>(Manga / Anime / Merch Supabase)"]

    P1(("1.0<br/>Authenticate &<br/>Enforce RBAC"))
    P2(("2.0<br/>Manage Orgs &<br/>Connector Vault"))
    P3(("3.0<br/>Update Central<br/>Data Warehouse (ETL)"))
    P4(("4.0<br/>Manage Multi-Org<br/>Catalog & Write-Through"))
    P5(("5.0<br/>Monitor Inventory<br/>& Reorder Alerts"))
    P6(("6.0<br/>Execute OLAP<br/>Cube Queries"))
    P7(("7.0<br/>Run Data Mining &<br/>Prescriptive Engine"))
    P8(("8.0<br/>Generate Executive<br/>BI Reports & Exports"))
    P9(("9.0<br/>Governance, Audit<br/>& System Settings"))

    D1[("D1: superadmin_profiles<br/>& system_settings")]
    D2[("D2: organizations &<br/>org_connectors Vault")]
    D3[("D3: stg_products &<br/>stg_transactions")]
    D4[("D4: Conformed Dimensions<br/>dim_org, dim_time, dim_user,<br/>dim_title, dim_arc, dim_character")]
    D5[("D5: dim_product<br/>(SCD Type 2)")]
    D6[("D6: Galaxy Fact Tables<br/>fact_sales, fact_views,<br/>fact_subs, fact_inventory_snapshot")]
    D7[("D7: etl_runs &<br/>etl_data_quality_logs")]
    D8[("D8: admin_audit_logs &<br/>prescriptive_decisions")]

    ADMIN -->|"Credentials / Session"| P1
    P1 <-->|"Verify role & status"| D1

    ADMIN -->|"Org metadata, API keys, write_enabled"| P2
    P2 <-->|"AES-256-GCM encrypt/decrypt"| D2

    ORGS -->|"REST Extract / Sandbox Marts"| P3
    D2 -->|"Decrypted URL + API Key"| P3
    P3 -->|"Upsert Staging"| D3
    P3 -->|"Upsert Conformed Dims"| D4
    P3 -->|"Versioned SCD2 Rows"| D5
    P3 -->|"Load Facts"| D6
    P3 -->|"Run Metrics & DQ Logs"| D7

    ADMIN -->|"Create / Edit Product"| P4
    D2 -->|"Check write_enabled"| P4
    P4 -->|"POST / PATCH (Write-Through)"| ORGS
    P4 -->|"Upsert stg_products"| D3
    P4 -->|"Emit Audit Event"| P9

    D3 -->|"Stock & Reserved Qty"| P5
    D6 -->|"Inventory Snapshots"| P5
    ADMIN -->|"Stock Adjustments"| P5
    P5 -->|"Update stock_qty"| D3
    P5 -->|"Emit Audit Event"| P9

    D3 -->|"Unified Products"| P6
    D4 -->|"Dimension Hierarchies"| P6
    D5 -->|"Current/Historical Prices"| P6
    D6 -->|"Fact Measures"| P6
    ADMIN -->|"Slice/Dice/Roll-up/Drill-down"| P6

    D4 -->|"dim_user, dim_title"| P7
    D6 -->|"Sales, Views, Subs"| P7
    ADMIN -->|"Approve / Dismiss Decisions"| P7
    P7 <-->|"Persist Decision State"| D8

    D4 -->|"Conformed Labels"| P8
    D6 -->|"6-Mart Aggregations"| P8
    D7 -->|"Quality & Reconciliation"| P8
    P8 -->|"CSV / Print-to-PDF"| ADMIN

    ADMIN -->|"Currency PHP/USD, Retention, PII"| P9
    P9 <-->|"Settings & Audit Trail"| D1
    P9 -->|"Write Audit Record"| D8
```

### Level 1 Processes Catalog (1.0 – 9.0)

| Process ID | Process Name | Code Implementation | Primary Inputs | Primary Outputs |
| :--- | :--- | :--- | :--- | :--- |
| **1.0** | Authenticate & Enforce RBAC | `requireAuthenticatedOperator()` in [`lib/audit.ts`](../lib/audit.ts), `app/auth/*`, `is_loxada_operator()` SQL | Supabase Auth JWT, `superadmin_profiles` | Verified operator session, role check (`superadmin`, `org_admin`, `analyst`, `staff`) |
| **2.0** | Manage Orgs & Connector Vault | [`app/api/orgs/route.ts`](../app/api/orgs/route.ts), [`lib/crypto.ts`](../lib/crypto.ts), `/orgs` | Org metadata, Supabase URL, raw API key, `write_enabled` toggle | AES-256-GCM `encrypted_api_key`, `key_hint`, `dim_organization` sync |
| **3.0** | Update Central Data Warehouse (ETL) | `runLoxadaEtlPipeline()` in [`lib/dw/etl.ts`](../lib/dw/etl.ts), [`app/api/etl/run/route.ts`](../app/api/etl/run/route.ts) | Live Merchandise REST data + Manga/Anime adapters + Vault keys | Updated `stg_*`, `dim_*`, `fact_*`, `etl_runs`, `etl_data_quality_logs` |
| **4.0** | Manage Multi-Org Catalog & Write-Through | [`app/api/products/route.ts`](../app/api/products/route.ts), `writeMerchProductThroughProxy()` | Product payload (`mode: create \| update`), `orgSlug`, pricing/SKU | Remote Supabase `POST`/`PATCH` (if `write_enabled`), `stg_products` upsert, audit log |
| **5.0** | Monitor Inventory & Reorder Alerts | [`app/api/inventory/route.ts`](../app/api/inventory/route.ts), `admin-shell.tsx` alert bell | `product_variants` stock/reserved, `reorderThreshold`, manual adjustment | Low-stock notifications, updated `stg_products.stock_qty`, audit log |
| **6.0** | Execute OLAP Cube Queries | `computeOlapPivot()`, `summarizeGalaxyFacts()` in [`lib/dw/olap.ts`](../lib/dw/olap.ts), `/olap` | Row/Col dimensions, measure, filters (`orgSlug`, `year`, `quarter`, `series`) | Cross-tab pivot matrix, row/col totals, CSV export |
| **7.0** | Run Data Mining & Prescriptive Engine | `computeRfmClusters()`, `computeSalesForecast()`, `computeAssociationRules()` in [`lib/dw/mining.ts`](../lib/dw/mining.ts), `/api/decisions` | Customer spend, historical monthly revenue + MRR, cross-org orders | RFM segments, 3-month OLS forecast, support/confidence/lift rules, decision status |
| **8.0** | Generate Executive BI Reports & Exports | [`app/(admin)/reports/page.tsx`](../app/(admin)/reports/page.tsx), [`app/(admin)/dashboard/page.tsx`](../app/(admin)/dashboard/page.tsx) | Galaxy facts, 6-mart summary, ETL quality & reconciliation | Consolidated executive view, Descriptive/Predictive/Prescriptive reports, CSV/Print |
| **9.0** | Governance, Audit & System Settings | `recordAuditLog()`, `/api/settings`, `/api/users` | Currency (`PHP`/`USD`), FX rate (`58.0`), retention, PII masking, operator actions | Immutable `admin_audit_logs`, updated `system_settings` |

### Level 1 Data Stores (D1 – D8)

| Data Store | Backing Tables | Purpose |
| :--- | :--- | :--- |
| **D1** | `superadmin_profiles`, `system_settings` | Operator RBAC profiles, global company name, currency (`PHP`/`USD`), FX rate, PII & audit toggles |
| **D2** | `organizations`, `org_connectors` | Registry of Org A/B/C + custom orgs, AES-256-GCM encrypted API keys, `write_enabled`, `field_mapping` |
| **D3** | `stg_products`, `stg_transactions` | Adapter landing zone normalizing heterogeneous org payloads into canonical USD/SKU staging records |
| **D4** | `dim_organization`, `dim_time`, `dim_user`, `dim_title`, `dim_arc`, `dim_character` | Conformed Galaxy dimensions and Snowflake IP hierarchy (`dim_title -> dim_arc`, `dim_title -> dim_character`) |
| **D5** | `dim_product` | Slowly Changing Dimension (SCD Type 2) preserving historical product pricing and attributes via `effective_from`, `effective_to`, `is_current` |
| **D6** | `fact_sales`, `fact_views`, `fact_subs`, `fact_inventory_snapshot` | Four Galaxy Fact tables across Merchandise, Manga & Light Novel, and Anime Streaming |
| **D7** | `etl_runs`, `etl_data_quality_logs` | Pipeline execution telemetry, reconciliation totals, quality scores, and rule-level diagnostics |
| **D8** | `admin_audit_logs`, `prescriptive_decisions` | Immutable operator action trail (including `write_through_applied`) and BI decision approvals/dismissals |

---

## 3. DFD Level 2 — Explosion of Process 3.0 (Update Central Data Warehouse)

```mermaid
flowchart LR
    D2[("D2: org_connectors<br/>(AES-256-GCM Vault)")]
    MERCH["Org C: Merchandise<br/>Supabase REST API"]
    ADAPT["Org A (Manga) &<br/>Org B (Anime) Adapters"]

    P31(("3.1<br/>Decrypt Vault Keys &<br/>Extract Federated Sources"))
    P32(("3.2<br/>Cleanse, Deduplicate &<br/>Impute Canonical SKUs"))
    P33(("3.3<br/>Load Staging Tables<br/>(stg_products, stg_transactions)"))
    P34(("3.4<br/>Upsert Conformed &<br/>Snowflake Dimensions"))
    P35(("3.5<br/>Apply SCD Type 2<br/>Versioning on dim_product"))
    P36(("3.6<br/>Load Galaxy Facts &<br/>Compute Reconciliation"))
    P37(("3.7<br/>Persist ETL Run &<br/>Data Quality Logs"))

    D3[("D3: stg_products &<br/>stg_transactions")]
    D4[("D4: Conformed &<br/>Snowflake Dims")]
    D5[("D5: dim_product<br/>(SCD Type 2)")]
    D6[("D6: Galaxy Facts<br/>(4 Fact Tables)")]
    D7[("D7: etl_runs &<br/>etl_data_quality_logs")]

    D2 -->|"encrypted_api_key + supabase_url"| P31
    MERCH -->|"GET products, product_variants, orders, order_items, profiles"| P31
    ADAPT -->|"Sandbox / Live Mart Payloads"| P31

    P31 -->|"Raw Unified Products, Variants, Tx, Customers"| P32
    P32 -->|"Cleansed Records + DQ Rule Results"| P33
    P33 -->|"Upsert on (organization_slug, external_*_id)"| D3

    P32 -->|"Unique Series Titles, Users, Tx Dates"| P34
    P34 -->|"Upsert dim_title, dim_user, dim_time, dim_organization"| D4

    P33 -->|"Current Catalog Snapshot"| P35
    D4 -->|"org_key, title_key"| P35
    P35 -->|"Expire changed rows (is_current=false) & Insert new version"| D5

    D3 -->|"Staged Sales & Stock"| P36
    D4 -->|"Surrogate Keys"| P36
    D5 -->|"Current product_key"| P36
    P36 -->|"Insert/Upsert Facts"| D6

    P31 -->|"Credentials & RLS Logs"| P37
    P32 -->|"Cleansed Counts & SKU Imputations"| P37
    P36 -->|"sourceTotalUsd vs warehouseLoadedUsd"| P37
    P37 -->|"Write Run Summary & Quality Score"| D7
    P37 -->|"Update last_sync_status & last_synced_at"| D2
```

### Process 3.0 Sub-Process Breakdown

| Sub-Process | Description | Key Rules & Guarantees |
| :--- | :--- | :--- |
| **3.1 Extract** | Decrypts `org_connectors.encrypted_api_key` via `decryptSecret()` and queries Merchandise `/rest/v1/products`, `product_variants`, `orders`, `order_items`, `profiles` alongside Manga & Anime adapters. | Falls back cleanly to `buildMerchFallbackTransactions()` if `is_admin()` RLS blocks `orders` on a publishable key. |
| **3.2 Cleanse** | Deduplicates products on `${orgSlug}:${externalId}`, clamps negative `priceUsd` / `stockQty` to `0`, imputes `ACM-####` when `sku` is `NULL`, and recalculates `totalAmountUsd = quantity * unitPriceUsd` when `<= 0`. | Increments `recordsCleansed` and emits `SKU_NORMALIZATION_CLEANSING` or `RLS_PRIVILEGE_GUARD` logs. |
| **3.3 Load Staging** | Idempotently upserts `stg_products` on `(organization_slug, external_product_id)` and `stg_transactions` on `(organization_slug, external_tx_id)`. | Preserves `raw_payload` JSONB for lineage and auditability. |
| **3.4 Upsert Dimensions** | Populates `dim_title` (`title_slug`), `dim_user` (`external_user_id` + `rfm_segment`), `dim_time` (`YYYYMMDD` integer PK), and `dim_organization`. | Ensures referential integrity before fact loads. |
| **3.5 SCD Type 2** | Checks `dim_product` where `is_current = true` for price or attribute changes on `(natural_product_id, org_key)`. | Closes prior row (`effective_to = now()`, `is_current = false`) and inserts a new current version so historical `fact_sales` retain point-in-time prices. |
| **3.6 Load Facts & Reconcile** | Maps surrogate keys into `fact_sales`, `fact_views`, `fact_subs`, and `fact_inventory_snapshot`, then checks `varianceUsd = sourceTotalUsd - warehouseLoadedUsd`. | Unique natural keys (`source_tx_key`, `source_view_key`, `source_sub_key`, `snapshot_key`) prevent duplicate fact loading. |
| **3.7 Quality Logging** | Computes `qualityScore` (`100.0` clean, `94.0` with warnings, `82.5` with errors), writes `etl_runs` and `etl_data_quality_logs`, and updates `org_connectors.last_sync_status`. | Powers the top-bar alert bell and `/warehouse` reconciliation panel. |
