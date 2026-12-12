# LOXADA ENTERTAINMENTS
## Multi-Organization Product Management System — Super Administrator Component (Updated Specification)

---

## 1. Company Title
**Company:** Loxada Entertainments  
**Proposed System:** Loxada Multi-Organization Product Management System (Super Administrator Control Plane + Central Data Warehouse & Business Intelligence Suite)

Loxada Entertainments manages connected intellectual property (IP) products across three independent operating organizations overseen by one centralized Super Administrator layer. Each organization retains its own operational database and workflows, while a federated ETL pipeline extracts, cleanses, transforms, and loads conformed outputs into a Central Data Warehouse for executive management, OLAP analysis, and BI reporting.

---

## 2. Three Organizations

| Organization | Business Role | Primary Operational Focus | Integration Mode |
|---|---|---|---|
| **ORG-A: Manga & Light Novel** | Source-Content Business | Digital & print title/volume catalog, subscriptions, pre-orders, digital reader library, branch inventory, and reviews | Adapter / Sandbox Staging (ready for teammate Supabase credentials) |
| **ORG-B: Anime** | Streaming Adaptation | Licensed anime titles, episodic streaming catalog, monthly subscriptions, watch history, and episode completion analytics | Adapter / Sandbox Staging (ready for teammate Supabase credentials) |
| **ORG-C: Merchandise (LOXADA ACM)** | Physical-Goods E-Commerce | Anime-inspired apparel & collectibles, size variants (`product_variants`), stock & reserved stock, orders, suppliers, shipments, returns | **Live Supabase Connected** (`products`, `product_variants`, `orders`, `order_items`, `profiles`, etc.) |
| **Super Administrator / Company Owner** | Central Control Plane & Enterprise DW | Centralized authentication, org & connector vault management, cross-org catalog/inventory/customer/transaction oversight, ETL orchestration, OLAP & BI | **Central Superadmin Supabase** (Control Plane + Staging + Snowflake/Galaxy DW) |

**Cross-Organization IP Business Pipeline:**
`Manga & Light Novel (ORG-A)` $\rightarrow$ `Anime Streaming (ORG-B)` $\rightarrow$ `Merchandise E-Commerce (ORG-C)`

---

## 3. Introduction
Loxada Entertainments is modeled as one enterprise with three distinct but sequential business units sharing underlying IP titles. Performance signals in Manga & Light Novel inform Anime streaming licensing decisions, and Anime arc/character engagement informs physical Merchandise production drops in LOXADA ACM.

Unlike the earlier draft specification that treated the Super Administrator purely as a passive viewer of manual summaries, the implemented Super Administrator system fulfills both:
1. **Multi-Organization Administration:** Securely manage organizations, encrypted department connectors, product catalogs (with configurable write-through proxy and audit logs), inventory alerts, customers, transactions, staff roles, and governance settings.
2. **Central Data Warehousing & BI:** Federated ETL extraction into staging (`stg_*`), dimensional modeling (Star, Snowflake, and Galaxy schemas with SCD Type 2 history tracking), interactive OLAP Cube exploration, and Descriptive, Predictive, and Prescriptive Business Intelligence.

---

## 4. Objectives of the Study
1. Design and implement a Multi-Organization Product Management System where one Company Owner / Super Administrator oversees **Manga & Light Novel**, **Anime (Streaming)**, and **Merchandise (LOXADA ACM)** from a single centralized portal.
2. Integrate heterogeneous department schemas cleanly via an **Adapter + Staging (`stg_*`) ETL pattern**—running live against Merchandise's Supabase schema today while keeping Manga & Light Novel and Anime plug-and-play via Sandbox adapters.
3. Model all Superadmin processes using formal **Level 0, Level 1, and Level 2 Data Flow Diagrams (DFD)** and **Entity Relationship Diagrams (ERD)**.
4. Implement a Central Data Warehouse satisfying **Star**, **Snowflake** (`dim_title -> dim_arc`, `dim_title -> dim_character`), and **Galaxy / Fact Constellation** (`fact_sales`, `fact_views`, `fact_subs`, `fact_inventory_snapshot`) schemas, including **SCD Type 2** version tracking on `dim_product`.
5. Deliver interactive **OLAP** (Slice, Dice, Roll-up, Drill-down, Pivot) and **Data Mining / BI** (RFM Clustering, Linear Regression Sales Forecasting, Cross-Org Association Rules, Prescriptive Decision Aids) with CSV and Print/PDF reporting.

---

## 5. Scope & Limitations

### 5.1 In Scope (Implemented)
- **Three Operating Organizations:** Manga & Light Novel (`ORG-A`), Anime Streaming (`ORG-B`), Merchandise E-Commerce (`ORG-C`) overseen by one Super Administrator.
- **Federated Connector Vault:** Stores department Supabase URLs and API keys encrypted at rest using **AES-256-GCM** (`org_connectors`), with per-organization **Read-Only vs. Write-Enabled** write-through safety toggles.
- **Row-Level Security (RLS) & RBAC:** Enforced at the PostgreSQL database level via `is_loxada_operator()`, role assignments (`superadmin`, `org_admin`, `analyst`, `staff`), PII email masking, and immutable `admin_audit_logs`.
- **Slowly Changing Dimensions (SCD Type 2):** Implemented on `dim_product` (`effective_from`, `effective_to`, `is_current`) to preserve historical pricing and category changes across ETL runs.
- **Snowflake & Galaxy Central Data Warehouse:** 7 dimension tables (`dim_organization`, `dim_time`, `dim_user`, `dim_title`, `dim_arc`, `dim_character`, `dim_product`) and 4 fact tables (`fact_sales`, `fact_views`, `fact_subs`, `fact_inventory_snapshot`).
- **Full BI & Data Mining Suite:** Descriptive BI, Predictive BI (OLS regression forecasting), Prescriptive BI (approval workflow), OLAP Pivot Explorer, RFM customer clustering, and Cross-Org IP Association Rules.

### 5.2 Limitations / Current Boundaries
- **Department Live Availability:** Merchandise (`ORG-C`) is live-connected to Supabase (`products` and `product_variants` readable via publishable key; `orders` and `profiles` gated by Merchandise's `is_admin()` RLS until a privileged key is entered in the Connector Vault). Manga (`ORG-A`) and Anime (`ORG-B`) operate on conformed Sandbox adapters until those departments finalize their Supabase projects.
- **No Unapproved Automatic Mutations:** Prescriptive BI recommendations record executive decisions (`approved` / `dismissed`) in `prescriptive_decisions` and `admin_audit_logs` rather than automatically altering department operations without authorization.
- **UI Prototype Artifact:** The live, production-built Next.js application serves directly as the complete 15-screen Super Administrator interface; external static Figma mockups are not required.

---

## 6. Processes of the Super Administrator (DFD Summary)

### 6.1 Level 0 (Context) Summary
External entities interacting with `0.0 Loxada Superadmin & Central DW System`:
- **Manga & Light Novel Subsystem (`ORG-A`)** $\rightarrow$ sends catalog, sales, and subscription feeds; receives sync/acknowledgment status and optional write-through updates.
- **Anime Streaming Subsystem (`ORG-B`)** $\rightarrow$ sends streaming titles, watch completion events, and subscription feeds; receives sync status.
- **Merchandise Subsystem (`ORG-C`)** $\rightarrow$ sends live `products`, `product_variants`, orders, and inventory feeds; receives sync status and optional write-through product updates.
- **Super Administrator (Company Owner)** $\rightarrow$ authenticates, manages orgs/catalog/inventory/staff/settings, triggers ETL, queries OLAP cubes, and reviews/approves BI reports & prescriptive decisions.

### 6.2 Level 1 Processes
| # | Process Name | Description |
|---|---|---|
| **1.0** | Authenticate & Authorize Super Admin | Validates Supabase Auth session and `superadmin_profiles` RBAC role. |
| **2.0** | Manage Organizations & Connector Vault | Registers/edits/deactivates orgs, encrypts API keys (AES-256-GCM), and tests live adapters. |
| **3.0** | Execute Federated ETL & Update DW | Extracts from live/sandbox connectors into `stg_*`, validates data quality, tracks SCD Type 2, and loads all 7 dimensions & 4 Galaxy facts. |
| **4.0** | Manage Multi-Org Catalog, Inventory & Staff | Provides centralized CRUD, stock adjustments, configurable write-through proxy, and audit logging. |
| **5.0** | Run OLAP Cube & BI Queries | Slices, dices, rolls up, drills down, and pivots across `fact_sales`, `fact_views`, `fact_subs`, and `fact_inventory_snapshot`. |
| **6.0** | Generate Descriptive BI | Summarizes consolidated & per-org revenue, completion rates, active subs, and stock health. |
| **7.0** | Generate Predictive BI & Data Mining | Runs OLS linear regression forecasting, RFM customer clustering, and cross-org IP association rules. |
| **8.0** | Generate Prescriptive BI & Decisions | Surfaces executive recommendations and persists Approve/Dismiss governance decisions. |
| **9.0** | Export & Deliver BI Reports | Renders printable/PDF executive reports and CSV exports for consolidated and 6 org-level mart views. |

### 6.3 Data Stores
| Store | Name | Purpose |
|---|---|---|
| **D1** | `superadmin_profiles` & `system_settings` | Operator RBAC accounts, currency rate, PII masking, retention policy |
| **D2** | `organizations` & `org_connectors` | Registered departments & AES-256-GCM encrypted connection configs |
| **D3** | `stg_products` & `stg_transactions` | Cleansed staging landing zone from federated adapters |
| **D4** | `etl_runs` & `etl_data_quality_logs` | Pipeline execution history, quality scores, and source-to-DW reconciliation |
| **D5** | Central Data Warehouse (`dim_*`, `fact_*`) | 7 conformed/snowflake dimensions & 4 Galaxy fact tables |
| **D6** | `prescriptive_decisions` & `admin_audit_logs` | Executive approval ledger and immutable governance audit trail |

---

## 7. UX/UI Architecture of the Super Administrator
The Super Administrator web application (`/dashboard`, `/orgs`, `/orgs/[slug]`, `/products`, `/inventory`, `/transactions`, `/customers`, `/users`, `/reports`, `/olap`, `/insights`, `/warehouse`, `/docs`, `/settings`, `/logout`) unifies:
- **Multi-Org Operational Screens** (all 15 required management workflows with search, filters, currency switching `PHP ₱` / `USD $`, and low-stock alerts).
- **Executive BI & DW Engineering Views** (ETL Runner, Interactive Star/Snowflake/Galaxy Explorer, OLAP Pivot Matrix, Descriptive/Predictive/Prescriptive BI, and Print/CSV reporting).

---

## 8. ERD of the Super Administrator / Central Data Warehouse
The Central Superadmin Supabase database separates **Control Plane**, **Staging**, and **Dimensional Warehouse** layers:
- **Control Plane:** `organizations` (1:1) `org_connectors`; `etl_runs` (1:N) `etl_data_quality_logs`; `superadmin_profiles`, `system_settings`, `prescriptive_decisions`, `admin_audit_logs`.
- **Central Warehouse:** `dim_title` (1:N) `dim_arc`; `dim_title` (1:N) `dim_character`; `dim_organization` (1:N) `dim_product`; conformed dimensions (`dim_organization`, `dim_time`, `dim_user`, `dim_title`, `dim_product`) joined into `fact_sales`, `fact_views`, `fact_subs`, and `fact_inventory_snapshot`.

---

## 9. DFD Architecture (Level 0, Level 1, & Level 2 Process 3.0)
Process **3.0 (Execute Federated ETL & Update DW)** decomposes at Level 2 into:
1. **3.1 Extract Adapters** (Merchandise live REST + Manga/Anime staging connectors)
2. **3.2 Cleanse & Validate Quality** (null SKU imputation, negative value guards, deduping, RLS privilege logging)
3. **3.3 Transform Dimensions & SCD Type 2** (date key generation, title/arc/character normalization, closing expired `dim_product` rows)
4. **3.4 Load Galaxy Fact Tables** (surrogate key lookup into `fact_sales`, `fact_views`, `fact_subs`, `fact_inventory_snapshot`)
5. **3.5 Reconcile Totals** (compare source totals vs. loaded warehouse totals and write `etl_runs`)

---

## 10. Data Management of the Super Administrator
- **Extract:** Reads exclusively through registered adapters in `org_connectors` (decrypted server-side only).
- **Cleanse & Governance:** Imputes standardized `ACM-####` SKUs when missing, enforces non-negative prices/quantities, masks customer emails when `pii_masking_enabled` is active, and logs every admin mutation in `admin_audit_logs`.
- **Load Order:** Dimensions (`dim_organization`, `dim_time`, `dim_user`, `dim_title`, `dim_arc`, `dim_character`, `dim_product`) are always loaded and surrogate-resolved before dependent `fact_*` tables to preserve referential integrity.

---

## 11. Fact and Dimension Tables — Star, Snowflake, and Galaxy Schemas

### 11.1 Star & Snowflake Schema
- **Star Core:** Each fact table (`fact_sales`, `fact_views`, `fact_subs`, `fact_inventory_snapshot`) joins directly to flat conformed dimensions (`dim_organization`, `dim_time`, `dim_user`, `dim_product`).
- **Snowflake Normalization:** `dim_title` is normalized into two child dimension tables:
  - `dim_title` $\rightarrow$ `dim_arc` (`title_key` FK)
  - `dim_title` $\rightarrow$ `dim_character` (`title_key` FK)
  - `dim_title` $\rightarrow$ `dim_product` (`title_key` FK)
- **Slowly Changing Dimension (Type 2):** `dim_product` tracks historical price, category, and product name changes via `effective_from`, `effective_to`, and `is_current`.

### 11.2 Galaxy Schema (Fact Constellation)
Four fact tables share conformed dimensions across all three Loxada organizations:

| Conformed Dimension | `fact_sales` | `fact_views` | `fact_subs` | `fact_inventory_snapshot` |
|---|---|---|---|---|
| `dim_organization` | Shared | Shared | Shared | Shared |
| `dim_time` | Shared | Shared | Shared | Shared |
| `dim_user` | Shared | Shared | Shared | — |
| `dim_title` | Shared | Shared | — | — |
| `dim_product` (SCD2) | Shared | — | — | Shared |
| `dim_arc` (Snowflake) | — | Used | — | — |
| `dim_character` (Snowflake) | — | Used | — | — |

### 11.3 Fact Grain Summary
- `fact_sales`: One row per order/sale line item (`quantity`, `unit_price`, `total_amount`) across Manga & Light Novel and Merchandise.
- `fact_views`: One row per streaming episode watch summary (`view_count`, `watch_duration_mins`, `completion_pct`) from Anime.
- `fact_subs`: One row per subscription tier period (`subscription_count`, `active_count`, `mrr_amount`) from Manga & Light Novel and Anime.
- `fact_inventory_snapshot`: One row per product per calendar day (`stock_on_hand`, `reserved_stock`, `reorder_threshold`, `stockout_flag`, `inventory_value`) across physical/print inventory.
