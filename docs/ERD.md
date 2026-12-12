# Loxada Entertainments — Entity-Relationship Diagrams (ERD)

This document defines the operational source schemas across the three Loxada business divisions (**Org A: Manga & Light Novel**, **Org B: Anime Streaming**, **Org C: Merchandise / LOXADA ACM**) alongside the **Superadmin Control Plane & Central Data Warehouse** defined in [`supabase/migrations/001_loxada_superadmin_dw.sql`](../supabase/migrations/001_loxada_superadmin_dw.sql).

---

## 1. Cross-Organization IP & Federated Entity Overview

```mermaid
flowchart LR
    MNG["Org A: Manga & Light Novel<br/>(Source IP, Chapters, Print/Digital Volumes)"]
    ANM["Org B: Anime Streaming<br/>(Series, Episodes, Watch Sessions, Subs)"]
    MRC["Org C: Merchandise (LOXADA ACM)<br/>(Apparel, Variants, Orders, Fulfillment)"]
    DW["Central Superadmin Control Plane & DW<br/>(Staging, Snowflake & Galaxy Schema)"]

    MNG -->|"Pipeline Stage 1 -> 2"| ANM
    ANM -->|"Pipeline Stage 2 -> 3"| MRC
    MNG -->|"Adapter / Staging ETL"| DW
    ANM -->|"Adapter / Staging ETL"| DW
    MRC -->|"Live Supabase REST + Write-Through Proxy"| DW
```

---

## 2. Org C: Merchandise (LOXADA ACM) Operational ERD

The Merchandise Supabase project (`merch_supabase`) serves as the live operational source extracted by [`lib/connectors/merchandise.ts`](../lib/connectors/merchandise.ts). Core e-commerce tables (`products`, `product_variants`, `orders`, `order_items`, `profiles`) integrate with extended fulfillment and supply-chain entities (`inventory_movements`, `supplier_registry`, `payments`, `shipments`, `returns`).

```mermaid
erDiagram
    profiles {
        uuid id PK
        text full_name
        text role
        timestamptz created_at
    }

    supplier_registry {
        uuid id PK
        text supplier_code UK
        text company_name
        text contact_email
        text region
        integer lead_time_days
        boolean is_active
        timestamptz created_at
    }

    products {
        bigint id PK
        text slug UK
        text name
        text series
        text series_slug
        numeric price
        text category
        text sku UK
        text department
        text tag
        text materials
        boolean is_active
        uuid supplier_id FK
        timestamptz created_at
        timestamptz updated_at
    }

    product_variants {
        uuid id PK
        bigint product_id FK
        text size
        integer stock
        integer reserved_stock
        integer reorder_threshold
        timestamptz created_at
        timestamptz updated_at
    }

    inventory_movements {
        uuid id PK
        uuid variant_id FK
        uuid supplier_id FK
        text movement_type
        integer quantity_delta
        text reference_no
        text notes
        timestamptz created_at
    }

    orders {
        uuid id PK
        text order_number UK
        uuid user_id FK
        text email
        text status
        text payment_status
        text payment_method
        text currency
        numeric total
        timestamptz created_at
    }

    order_items {
        uuid id PK
        uuid order_id FK
        bigint product_id FK
        text product_name
        numeric unit_price
        integer quantity
        text selected_size
        timestamptz created_at
    }

    payments {
        uuid id PK
        uuid order_id FK
        text provider_ref UK
        text payment_method
        numeric amount
        text currency
        text status
        timestamptz paid_at
    }

    shipments {
        uuid id PK
        uuid order_id FK
        text carrier
        text tracking_number UK
        text shipment_status
        timestamptz shipped_at
        timestamptz delivered_at
    }

    returns {
        uuid id PK
        uuid order_id FK
        uuid order_item_id FK
        text reason
        text return_status
        numeric refund_amount
        timestamptz requested_at
    }

    supplier_registry ||--o{ products : "supplies"
    supplier_registry ||--o{ inventory_movements : "fulfills_restock"
    products ||--o{ product_variants : "has_sizes"
    product_variants ||--o{ inventory_movements : "tracks_stock_delta"
    profiles ||--o{ orders : "places"
    orders ||--|{ order_items : "contains"
    products ||--o{ order_items : "referenced_in"
    orders ||--o{ payments : "settled_by"
    orders ||--o| shipments : "dispatched_via"
    orders ||--o{ returns : "generates"
    order_items ||--o{ returns : "returned_item"
```

### Merchandise Table Notes
- **`products` & `product_variants`**: Live-extracted via Supabase REST (`/rest/v1/products` and `/rest/v1/product_variants`). When `products.sku` is `NULL`, the ETL pipeline imputes a canonical `ACM-####` SKU. Stock on hand and reserved stock are aggregated from `product_variants`.
- **`orders`, `order_items`, `profiles`**: Protected by `is_admin()` RLS on the Merchandise Supabase project. When queried with a publishable key, the connector logs `RLS_PRIVILEGE_GUARD` and falls back to staging transactions linked to live Merchandise products until a `service_role` key is stored in the Connector Vault.
- **`inventory_movements`, `supplier_registry`, `payments`, `shipments`, `returns`**: Operational fulfillment extensions supporting restock purchase orders (e.g., LOXADA ACM apparel drops), multi-tender payment reconciliation (`GCash`, `Maya`, `Credit Card`), carrier tracking, and RMA refund adjustments.

---

## 3. Org B: Anime (Streaming) Operational ERD

The Anime Streaming subsystem (`anime_supabase` / sandbox adapter) tracks licensed series, story arcs, characters, episodic catalog, streaming subscriptions, and user watch telemetry that feed `fact_views` and `fact_subs` in the Central Data Warehouse.

```mermaid
erDiagram
    anime_users {
        uuid id PK
        text email UK
        text display_name
        text account_status
        timestamptz created_at
    }

    anime_series {
        uuid id PK
        text title_slug UK
        text title_name
        text source_manga_slug
        integer season_number
        text license_status
        text release_format
        timestamptz premiered_at
    }

    story_arcs {
        uuid id PK
        uuid series_id FK
        text arc_slug UK
        text arc_name
        integer arc_number
        integer start_episode
        integer end_episode
    }

    anime_characters {
        uuid id PK
        uuid series_id FK
        text character_slug UK
        text character_name
        text role_tier
        text status
    }

    episodes {
        uuid id PK
        uuid series_id FK
        uuid arc_id FK
        uuid featured_character_id FK
        integer episode_number
        text episode_title
        integer duration_mins
        text stream_quality
        timestamptz aired_at
    }

    streaming_plans {
        uuid id PK
        text plan_code UK
        text plan_name
        numeric monthly_price_usd
        text max_resolution
        boolean is_active
    }

    anime_subscriptions {
        uuid id PK
        uuid user_id FK
        uuid plan_id FK
        text status
        numeric mrr_usd
        timestamptz started_at
        timestamptz cancelled_at
    }

    watch_sessions {
        uuid id PK
        uuid user_id FK
        uuid episode_id FK
        numeric watch_duration_mins
        numeric completion_pct
        text device_type
        timestamptz watched_at
    }

    anime_series ||--o{ story_arcs : "structured_into"
    anime_series ||--o{ anime_characters : "features"
    anime_series ||--|{ episodes : "airs"
    story_arcs ||--o{ episodes : "groups"
    anime_characters ||--o{ episodes : "spotlights"
    anime_users ||--o{ anime_subscriptions : "subscribes"
    streaming_plans ||--o{ anime_subscriptions : "defines"
    anime_users ||--o{ watch_sessions : "streams"
    episodes ||--o{ watch_sessions : "recorded_for"
```

---

## 4. Org A: Manga & Light Novel Operational ERD

The Manga & Light Novel subsystem (`manga_supabase` / sandbox adapter) represents Stage 1 of the Loxada IP pipeline—publishing original series, print/digital editions, chapters, warehouse branch allocations (e.g., Manila Warehouse, Cebu Branch), reader subscriptions, and pre-orders.

```mermaid
erDiagram
    manga_readers {
        uuid id PK
        text email UK
        text full_name
        text reader_tier
        text status
        timestamptz created_at
    }

    ip_titles {
        uuid id PK
        text title_slug UK
        text title_name
        text author_name
        text demographic
        text serialization_status
        timestamptz launched_at
    }

    publications {
        uuid id PK
        uuid title_id FK
        text sku UK
        text name
        text category
        text format_or_size
        numeric price_usd
        boolean is_active
        timestamptz updated_at
    }

    chapters {
        uuid id PK
        uuid title_id FK
        integer chapter_number
        text chapter_title
        numeric chapter_price_usd
        timestamptz published_at
    }

    branch_inventory {
        uuid id PK
        uuid publication_id FK
        text branch_sku UK
        text warehouse_branch
        integer stock_qty
        integer reserved_qty
        integer reorder_threshold
    }

    reader_subscriptions {
        uuid id PK
        uuid reader_id FK
        text subscription_type
        text status
        numeric mrr_usd
        timestamptz started_at
    }

    manga_orders {
        uuid id PK
        text order_number UK
        uuid reader_id FK
        text payment_method
        text payment_status
        text fulfillment_status
        numeric total_amount_usd
        timestamptz ordered_at
    }

    manga_order_lines {
        uuid id PK
        uuid order_id FK
        uuid publication_id FK
        integer quantity
        numeric unit_price_usd
    }

    ip_titles ||--o{ publications : "published_as"
    ip_titles ||--o{ chapters : "serialized_in"
    publications ||--o{ branch_inventory : "stocked_at"
    manga_readers ||--o{ reader_subscriptions : "holds"
    manga_readers ||--o{ manga_orders : "places"
    manga_orders ||--|{ manga_order_lines : "contains"
    publications ||--o{ manga_order_lines : "sold_in"
```

---

## 5. Superadmin Control Plane, Staging & Central DW ERD

Implemented directly in [`supabase/migrations/001_loxada_superadmin_dw.sql`](../supabase/migrations/001_loxada_superadmin_dw.sql), the Superadmin database houses three logical layers:
1. **Control Plane & Governance**: `superadmin_profiles`, `system_settings`, `organizations`, `org_connectors`, `etl_runs`, `etl_data_quality_logs`, `admin_audit_logs`, `prescriptive_decisions`.
2. **Staging Layer (Adapter Landing Zone)**: `stg_products`, `stg_transactions`.
3. **Central Data Warehouse (Snowflake + Galaxy + SCD2)**: `dim_organization`, `dim_time`, `dim_user`, `dim_title`, `dim_arc`, `dim_character`, `dim_product`, `fact_sales`, `fact_views`, `fact_subs`, `fact_inventory_snapshot`.

```mermaid
erDiagram
    organizations {
        uuid id PK
        text slug UK
        text code UK
        text name
        text business_type
        integer pipeline_stage
        text accent_color
        text status
    }

    org_connectors {
        uuid id PK
        uuid organization_id FK
        text adapter_type
        text supabase_url
        text encrypted_api_key
        text key_hint
        boolean write_enabled
        jsonb field_mapping
        text last_sync_status
        timestamptz last_synced_at
    }

    superadmin_profiles {
        uuid id PK
        text email
        text full_name
        text role
        text assigned_org_slug
        text status
    }

    system_settings {
        text id PK
        text company_name
        text default_currency
        numeric usd_to_php_rate
        text etl_schedule
        integer data_retention_days
        boolean pii_masking_enabled
        boolean audit_logging_enabled
    }

    etl_runs {
        uuid id PK
        uuid triggered_by FK
        text trigger_mode
        text status
        integer records_extracted
        integer records_cleansed
        integer records_loaded
        numeric quality_score
        jsonb summary
        timestamptz started_at
        timestamptz finished_at
    }

    etl_data_quality_logs {
        uuid id PK
        uuid etl_run_id FK
        text organization_slug
        text severity
        text rule_name
        text affected_table
        integer records_affected
        text message
    }

    admin_audit_logs {
        uuid id PK
        uuid actor_id FK
        text actor_email
        text action
        text entity_type
        text entity_id
        text organization_slug
        boolean write_through_applied
        jsonb details
    }

    prescriptive_decisions {
        text id PK
        text title
        text category
        text target_org_slug
        jsonb supporting_metrics
        text recommendation_text
        text status
        uuid decided_by FK
        timestamptz decided_at
    }

    stg_products {
        uuid id PK
        text organization_slug
        text external_product_id
        text sku
        text name
        text series_title
        numeric unit_price
        integer stock_qty
        integer reserved_qty
    }

    stg_transactions {
        uuid id PK
        text organization_slug
        text external_tx_id
        text customer_external_id
        text title_name
        text product_external_id
        integer quantity
        numeric total_amount
        text payment_status
        timestamptz tx_date
    }

    dim_organization {
        serial org_key PK
        text org_slug UK
        text org_code
        text org_name
        integer pipeline_stage
    }

    dim_time {
        integer time_id PK
        date full_date UK
        integer day
        integer month
        integer quarter
        integer year
        boolean is_weekend
    }

    dim_user {
        serial user_key PK
        text external_user_id UK
        text user_name
        text email
        text primary_org_slug
        text rfm_segment
    }

    dim_title {
        serial title_key PK
        text title_slug UK
        text title_name
        text title_type
        text status
    }

    dim_arc {
        serial arc_key PK
        integer title_key FK
        text arc_slug UK
        text arc_name
        integer arc_number
    }

    dim_character {
        serial character_key PK
        integer title_key FK
        text character_slug UK
        text character_name
        text character_type
    }

    dim_product {
        serial product_key PK
        text natural_product_id
        integer org_key FK
        integer title_key FK
        text product_name
        numeric unit_price
        timestamptz effective_from
        timestamptz effective_to
        boolean is_current
    }

    fact_sales {
        bigserial sales_id PK
        text source_tx_key UK
        integer org_key FK
        integer user_key FK
        integer title_key FK
        integer product_key FK
        integer time_id FK
        integer quantity
        numeric total_amount
    }

    fact_views {
        bigserial view_id PK
        text source_view_key UK
        integer org_key FK
        integer user_key FK
        integer title_key FK
        integer arc_key FK
        integer character_key FK
        integer time_id FK
        integer view_count
        numeric completion_pct
    }

    fact_subs {
        bigserial subs_id PK
        text source_sub_key UK
        integer org_key FK
        integer user_key FK
        integer time_id FK
        text subscription_type
        integer active_count
        numeric mrr_amount
    }

    fact_inventory_snapshot {
        bigserial snapshot_id PK
        text snapshot_key UK
        integer org_key FK
        integer product_key FK
        integer time_id FK
        integer stock_on_hand
        integer reserved_stock
        boolean stockout_flag
    }

    organizations ||--|| org_connectors : "configured_with"
    etl_runs ||--o{ etl_data_quality_logs : "emits"
    superadmin_profiles ||--o{ etl_runs : "triggers"
    superadmin_profiles ||--o{ admin_audit_logs : "performs"
    superadmin_profiles ||--o{ prescriptive_decisions : "approves_dismisses"

    dim_title ||--o{ dim_arc : "snowflakes_to"
    dim_title ||--o{ dim_character : "snowflakes_to"
    dim_organization ||--o{ dim_product : "scopes"
    dim_title ||--o{ dim_product : "associates"

    dim_organization ||--o{ fact_sales : "org_key"
    dim_user ||--o{ fact_sales : "user_key"
    dim_title ||--o{ fact_sales : "title_key"
    dim_product ||--o{ fact_sales : "product_key"
    dim_time ||--o{ fact_sales : "time_id"

    dim_organization ||--o{ fact_views : "org_key"
    dim_user ||--o{ fact_views : "user_key"
    dim_title ||--o{ fact_views : "title_key"
    dim_arc ||--o{ fact_views : "arc_key"
    dim_character ||--o{ fact_views : "character_key"
    dim_time ||--o{ fact_views : "time_id"

    dim_organization ||--o{ fact_subs : "org_key"
    dim_user ||--o{ fact_subs : "user_key"
    dim_time ||--o{ fact_subs : "time_id"

    dim_organization ||--o{ fact_inventory_snapshot : "org_key"
    dim_product ||--o{ fact_inventory_snapshot : "product_key"
    dim_time ||--o{ fact_inventory_snapshot : "time_id"
```
