# Loxada Entertainments — Dimensional Model (Snowflake, Galaxy & SCD Type 2)

The Loxada Central Data Warehouse combines a **Galaxy Schema (Fact Constellation)** across four cross-organization business processes with a **Snowflake Dimension Hierarchy** for Intellectual Property (IP) and **Slowly Changing Dimension Type 2 (SCD2)** tracking on products. All DDL definitions live in [`supabase/migrations/001_loxada_superadmin_dw.sql`](../supabase/migrations/001_loxada_superadmin_dw.sql).

---

## 1. Galaxy Schema (Fact Constellation)

Four fact tables share conformed dimensions (`dim_organization`, `dim_time`, `dim_user`, `dim_title`, `dim_product`) so executive BI and OLAP queries can correlate **Manga sales**, **Anime streaming engagement**, **Subscription MRR**, and **Merchandise stock levels** on the exact same IP title and user cohort.

```mermaid
flowchart LR
    subgraph Conformed["Conformed Dimensions"]
        DTIME["dim_time<br/>(time_id PK: YYYYMMDD)"]
        DORG["dim_organization<br/>(org_key PK)"]
        DUSER["dim_user<br/>(user_key PK + rfm_segment)"]
        DTITLE["dim_title<br/>(title_key PK: Snowflake Root)"]
        DPROD["dim_product [SCD Type 2]<br/>(product_key PK)"]
    end

    subgraph Snowflake["Snowflake IP Children"]
        DARC["dim_arc<br/>(arc_key PK)"]
        DCHAR["dim_character<br/>(character_key PK)"]
    end

    subgraph Facts["Galaxy Fact Tables"]
        FSALES[["fact_sales<br/>(sales_id PK)"]]
        FVIEWS[["fact_views<br/>(view_id PK)"]]
        FSUBS[["fact_subs<br/>(subs_id PK)"]]
        FINV[["fact_inventory_snapshot<br/>(snapshot_id PK)"]]
    end

    DTITLE -->|"title_key FK"| DARC
    DTITLE -->|"title_key FK"| DCHAR
    DORG -->|"org_key FK"| DPROD
    DTITLE -->|"title_key FK"| DPROD

    DORG --> FSALES
    DUSER --> FSALES
    DTITLE --> FSALES
    DPROD --> FSALES
    DTIME --> FSALES

    DORG --> FVIEWS
    DUSER --> FVIEWS
    DTITLE --> FVIEWS
    DARC --> FVIEWS
    DCHAR --> FVIEWS
    DTIME --> FVIEWS

    DORG --> FSUBS
    DUSER --> FSUBS
    DTIME --> FSUBS

    DORG --> FINV
    DPROD --> FINV
    DTIME --> FINV
```

---

## 2. Snowflake Schema (`dim_title` Hierarchy)

Rather than denormalizing story arcs and characters into `fact_views` or `dim_title`, Loxada normalizes IP sub-entities into a **Snowflake Hierarchy** anchored by `dim_title`:

- **`dim_title`** (Parent / Root IP): Stores canonical cross-media franchises (`Asterfall Universe`, `POKÉMON`, `AKIRA 1988`, `Blade of the Sakura`, `STAND ALONE COMPLEX`).
- **`dim_arc`** (`title_key -> dim_title.title_key`, `ON DELETE CASCADE`): Stores episodic story arcs (`arc_slug`, `arc_name`, `arc_number`, `description`). Enables roll-up from arc-level watch completion in Anime Streaming to franchise-level Manga & Merch revenue.
- **`dim_character`** (`title_key -> dim_title.title_key`, `ON DELETE CASCADE`): Stores spotlight characters (`character_slug`, `character_name`, `character_type`, `status`). Supports prescriptive merchandising decisions (e.g., launching a Kael capsule drop when Kael watch share reaches `62.4%`).

```mermaid
erDiagram
    dim_title {
        serial title_key PK
        text title_slug UK
        text title_name
        text title_type
        text status
        date release_date
    }

    dim_arc {
        serial arc_key PK
        integer title_key FK
        text arc_slug UK
        text arc_name
        integer arc_number
        text description
    }

    dim_character {
        serial character_key PK
        integer title_key FK
        text character_slug UK
        text character_name
        text character_type
        text status
    }

    fact_views {
        bigserial view_id PK
        integer title_key FK
        integer arc_key FK
        integer character_key FK
        integer episode_number
        integer view_count
        numeric watch_duration_mins
        numeric completion_pct
    }

    dim_title ||--o{ dim_arc : "has_story_arcs"
    dim_title ||--o{ dim_character : "has_characters"
    dim_title ||--o{ fact_views : "watched_at_title_level"
    dim_arc ||--o{ fact_views : "watched_by_arc"
    dim_character ||--o{ fact_views : "spotlights_character"
```

---

## 3. Slowly Changing Dimension (SCD Type 2) on `dim_product`

Merchandise apparel drops, hardcover reprints, and streaming passes undergo price and category revisions over time. To guarantee that historical revenue in `fact_sales` and inventory valuations in `fact_inventory_snapshot` never drift when a catalog item is repriced, `dim_product` implements **SCD Type 2**:

| Column | Type | Purpose |
| :--- | :--- | :--- |
| `product_key` | `SERIAL PRIMARY KEY` | Surrogate key referenced by `fact_sales` and `fact_inventory_snapshot`. |
| `natural_product_id` | `TEXT NOT NULL` | Stable source SKU / external ID across versions. |
| `org_key` | `INTEGER FK` | References `dim_organization(org_key)`. |
| `title_key` | `INTEGER FK` | References `dim_title(title_key)`. |
| `product_name` | `TEXT NOT NULL` | Versioned product title. |
| `category` | `TEXT NOT NULL` | Versioned category (e.g., `Apparel`, `Manga Print`, `Streaming Series`). |
| `series_name` | `TEXT` | IP franchise label at the time of this version. |
| `unit_price` | `NUMERIC(12,2)` | Price snapshot valid for `[effective_from, effective_to)`. |
| `effective_from` | `TIMESTAMPTZ` | Start timestamp when this version became active (`DEFAULT now()`). |
| `effective_to` | `TIMESTAMPTZ` | Expiration timestamp (`NULL` while active). |
| `is_current` | `BOOLEAN` | `true` for the active version; indexed via partial index `idx_dim_product_current` on `(natural_product_id, org_key) WHERE is_current = true`. |

```mermaid
stateDiagram-v2
    [*] --> Version1_Active : "Initial ETL Insert<br/>unit_price=$88, is_current=true, effective_to=NULL"
    Version1_Active --> Version1_Expired : "Price/Category Change Detected<br/>Set effective_to=now(), is_current=false"
    Version1_Expired --> Version2_Active : "Insert New Surrogate product_key<br/>unit_price=$95, is_current=true, effective_from=now()"
```

---

## 4. Enterprise Bus Matrix & Fact Grain Definitions

### Fact Grain Definitions

| Fact Table | Subsystems Covered | Declared Grain (1 Row Represents) | Additive / Semi-Additive Measures | Idempotency Key |
| :--- | :--- | :--- | :--- | :--- |
| **`fact_sales`** | Org A (Manga & LN) + Org C (Merchandise) | One order line item / transaction event for a customer, product version, IP title, organization, and calendar date. | `quantity` (additive), `unit_price` (non-additive), `total_amount` (additive) | `source_tx_key` (`UNIQUE`) |
| **`fact_views`** | Org B (Anime Streaming) | One episodic streaming aggregation per user, title, story arc, featured character, episode number, and calendar date. | `view_count` (additive), `watch_duration_mins` (additive), `completion_pct` (non-additive avg) | `source_view_key` (`UNIQUE`) |
| **`fact_subs`** | Org A (Manga Reader Tiers) + Org B (Anime Simulcast/Fan Pass) | One subscription cohort / user plan record per organization, subscription type, and calendar date. | `subscription_count` (semi-additive), `active_count` (semi-additive), `mrr_amount` (additive monthly) | `source_sub_key` (`UNIQUE`) |
| **`fact_inventory_snapshot`** | Org C (Merchandise) + Org A (Print Branches) | One periodic stock snapshot per organization, SCD2 product version, and calendar date (`dim_time`). | `stock_on_hand` (semi-additive), `reserved_stock` (semi-additive), `reorder_threshold` (non-additive), `inventory_value` (semi-additive), `stockout_flag` | `snapshot_key` (`UNIQUE`) |

### Conformed Dimension Bus Matrix

| Fact Table | `dim_organization` | `dim_time` | `dim_user` | `dim_title` | `dim_arc` | `dim_character` | `dim_product` (SCD2) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`fact_sales`** | X | X | X | X | — | — | X |
| **`fact_views`** | X | X | X | X | X | X | — |
| **`fact_subs`** | X | X | X | — | — | — | — |
| **`fact_inventory_snapshot`** | X | X | — | *(via `dim_product`)* | — | — | X |
