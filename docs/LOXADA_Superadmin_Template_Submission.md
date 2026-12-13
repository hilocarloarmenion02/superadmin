# LOXADA ENTERTAINMENTS
## Multi-Organization Product Management System — Data Warehousing & Business Intelligence Project
### Super Administrator Component & Collaborative Group Template (Sections 1–11)

> **Template Note:** This document follows the required 11-section project template. All **Super Administrator & Central Data Warehouse** sections and schema diagrams are populated and strictly grounded in the three live department schemas. Sections requiring input from Organizations 1–3 or all 4 group members are intentionally left as clean placeholders for teammates to fill in.

---

## 1. Company Title
- **Company Name:** Loxada Entertainments
- **Super Administrator System Title:** Loxada Superadmin Control Plane & Central Data Warehouse
- *[Group-wide system title / subtitle: To be finalized once all 4 members merge their sections]*

---

## 2. 3 Organizations

| Organization / Layer | Business Role | Primary Operational Focus |
|---|---|---|
| **Organization 1 — Manga & Light Novel** | *[To be completed by Org 1 lead]* | *[To be completed by Org 1 lead]* |
| **Organization 2 — Anime** | *[To be completed by Org 2 lead]* | *[To be completed by Org 2 lead]* |
| **Organization 3 — Merchandise** | *[To be completed by Org 3 lead]* | *[To be completed by Org 3 lead]* |
| **Super Administrator / Company Owner** | **Central Control Plane & Enterprise Data Warehouse** | Oversees all three live Supabase-backed organizations from one centralized portal: manages org registrations and encrypted connectors, oversees multi-org catalogs, inventory, customers, transactions, and staff RBAC, executes federated ETL into the Central Data Warehouse (7 dimensions + 4 Galaxy facts with SCD Type 2), and runs OLAP & 3-tier BI reporting. |

---

## 3. Introduction
### 3.1 Enterprise & Three-Organization Overview
*[To be completed by the group once Organization 1, Organization 2, and Organization 3 finalize their operational descriptions.]*

### 3.2 Super Administrator Component Overview
The Super Administrator layer serves as the centralized executive control plane and Enterprise Data Warehouse (EDW) for Loxada Entertainments. Rather than merging the three organizations' operational (OLTP) databases into a single monolithic database, each department maintains operational independence in its own Supabase project while connecting to the Super Administrator system through a federated Adapter and Staging (`stg_*`) layer.

From this centralized layer, the Company Owner can authenticate securely, manage organization status and AES-256-GCM encrypted connectors, monitor and manage products, inventory, customers, transactions, and staff across divisions (via configurable write-through proxy and audit logging), execute ETL pipelines, explore interactive OLAP cubes, and review Descriptive, Predictive, and Prescriptive Business Intelligence grounded strictly in the actual tables exposed by the three departments.

---

## 4. Objectives of the Study
### 4.1 General & Organization-Specific Objectives
*[To be completed by all 4 group members.]*

### 4.2 Super Administrator & Central Data Warehouse Objectives
1. **Centralized Multi-Org Governance:** Provide one secure Super Administrator portal with Role-Based Access Control (RBAC), Row-Level Security (RLS), and immutable audit logging across all three organizations.
2. **Federated ETL & Schema-Grounded Integration:** Extract data directly from all three live Supabase departments (Manga & Light Novel, Anime Streaming, and Merchandise), normalize currencies and SKUs, validate quality, and reconcile source totals against warehouse loads.
3. **Dimensional Modeling (Star, Snowflake & Galaxy):** Design and populate a Central Data Warehouse featuring conformed dimensions, a normalized Snowflake hierarchy (`dim_title` & `dim_category -> dim_product`), SCD Type 2 history on `dim_product`, and a 4-fact Galaxy Schema (`fact_sales`, `fact_subs`, `fact_inventory_snapshot`, `fact_engagement`).
4. **Formal Process & Data Modeling:** Document all Super Administrator processes and data structures consistently through Entity Relationship Diagrams (ERD) and Data Flow Diagrams (DFD Level 0, Level 1, and Level 2).
5. **Interactive OLAP & Data Mining BI:** Support Slice, Dice, Roll-up, Drill-down, and Pivot OLAP analysis alongside Descriptive, Predictive (OLS regression forecasting), and Prescriptive (executive approval workflow) Business Intelligence.

---

## 5. Scope & Limitations
### 5.1 Individual Organization Scope (Org 1–3)
*[To be completed by respective organization leads.]*

### 5.2 Super Administrator Scope
- **Centralized Executive & Operational Portal:** Covers Superadmin authentication, executive dashboard, organization & connector vault management, per-organization dashboards, product management (add/edit with configurable write-through proxy), inventory monitoring, transaction ledger, customer directory, staff RBAC, system governance settings, and logout.
- **Security, Privacy & Governance:** Enforces PostgreSQL Row-Level Security (`is_loxada_operator()`), AES-256-GCM server-side encryption for department API keys (`org_connectors`), PII email masking toggles, configurable retention policies, and immutable `admin_audit_logs`.
- **Central Data Warehouse & ETL:** Implements staging tables (`stg_products`, `stg_transactions`), ETL run/quality logging (`etl_runs`, `etl_data_quality_logs`), 7 grounded dimensions including SCD Type 2 on `dim_product`, and 4 Galaxy fact tables (`fact_sales`, `fact_subs`, `fact_inventory_snapshot`, `fact_engagement`).
- **OLAP & Business Intelligence:** Provides an interactive OLAP Cube Pivot Explorer, department-grounded mart summaries, CSV and Print/PDF report exports, RFM customer clustering, cross-org IP association rules, linear regression sales forecasting, and prescriptive decision tracking.

### 5.3 Super Administrator Limitations
- **RLS Privileges Under Publishable Keys:** All three departments are connected via live Supabase URLs and publishable keys. Public catalog tables (`products`, `product_variants`, `manga_series`, `chapters`, `novel_chapters`, `anime`, `episodes`, `genres`) extract live, while customer/order/subscription tables gated by remote RLS fall back to conformed staging fixtures until privileged service keys are added in the Connector Vault.
- **Strict Schema Grounding:** The Super Administrator system models only attributes that exist in the three department schemas (e.g., Anime provides ratings, episode counts, favorites, subscriptions, and payment requests; Manga & Light Novel provides product sales, series views, and chapters rather than subscriptions).
- **Write-Through Safety Boundaries:** Remote mutations to department databases occur only when `write_enabled` is explicitly toggled on with privileged credentials; otherwise updates persist safely in Superadmin staging.

---

## 6. Processes of every Organization
### 6.1–6.3 Organization 1, Organization 2 & Organization 3 Processes
*[To be completed by Organization 1, Organization 2, and Organization 3 leads.]*

### 6.4 Super Administrator / Company Owner Processes

| Process | Main Inputs / Activities | Outputs / Records |
|---|---|---|
| **1. Authentication & RBAC** | Superadmin submits credentials via Supabase Auth; system verifies `superadmin_profiles` role and status. | Authenticated session, role claim, access grant. |
| **2. Organization & Connector Vault** | Owner adds/edits/deactivates orgs, enters Supabase URL/API keys, sets Read-Only or Write-Enabled mode, and tests live connectivity. | `organizations` row, AES-256 encrypted `org_connectors`, connection test result. |
| **3. Federated ETL & DW Load** | Triggers manual or scheduled ETL: extracts from Manga, Anime, and Merch live REST APIs, normalizes PHP->USD and SKUs, updates SCD2 `dim_product`, loads 4 Galaxy facts. | `stg_*`, `dim_*`, `fact_*`, `etl_runs`, `etl_data_quality_logs`, reconciliation summary. |
| **4. Multi-Org Catalog, Inventory & Staff Ops** | Adds/edits products, adjusts stock thresholds, assigns staff roles, inspects customers/transactions; applies optional write-through proxy. | Updated `stg_products` / remote `products`, `superadmin_profiles`, `admin_audit_logs`. |
| **5. OLAP Cube Exploration** | Selects row/column dimensions (org, series, category, year/quarter/month), measure, and Slice/Dice filters. | Interactive OLAP pivot matrix and exported CSV. |
| **6. Descriptive, Predictive & Prescriptive BI** | Queries Central DW for revenue/engagement/subs KPIs, runs RFM clustering, OLS trend forecast, association rules, and approves/dismisses recommendations. | BI dashboards, forecast charts, `prescriptive_decisions` record. |
| **7. Report Generation & Governance** | Generates consolidated and org-specific mart reports; configures currency (PHP/USD), PII masking, and retention. | CSV / Printable PDF reports, updated `system_settings`. |

---

## 7. UX/UI Design of every Organization
### 7.1–7.3 Organization 1, Organization 2 & Organization 3 Interfaces
*[To be completed by Organization 1, Organization 2, and Organization 3 leads.]*

### 7.4 Super Administrator Interface
The Super Administrator user interface is implemented directly as a responsive, dark/light-themed web application (no separate Figma prototype artifact required). It organizes navigation into four groups: Executive & Organizations (`/dashboard`, `/orgs`, `/orgs/[slug]`), Multi-Org Operations (`/products`, `/inventory`, `/transactions`, `/customers`, `/users`), DW, OLAP & BI Suite (`/reports`, `/olap`, `/insights`, `/warehouse`), and Governance (`/settings`, `/logout`).

---

## 8. ERD of every Organization
### 8.1–8.3 Organization 1, Organization 2 & Organization 3 ERDs
*[To be completed by Organization 1, Organization 2, and Organization 3 leads.]*

### 8.4 Super Administrator Control Plane & Central Data Warehouse ERD

![Superadmin Control Plane & Staging Layer ERD](./images/01_superadmin_control_plane_erd.png)
*Figure 8.1: Super Administrator Control Plane, Encrypted Connector Vault & Staging Layer ERD*

![Central Data Warehouse ERD](./images/02_central_dw_erd_snowflake.png)
*Figure 8.2: Central Data Warehouse ERD (7 Grounded Dimensions + 4 Galaxy Fact Tables)*

| Relationship | Cardinality | Description |
|---|---|---|
| `organizations -> org_connectors` | 1 : 1 | Each registered organization owns one encrypted connector configuration (Manga, Anime, Merch). |
| `etl_runs -> etl_data_quality_logs` | 1 : N | Each ETL execution logs rule validation, currency normalization, and RLS guard notices. |
| `superadmin_profiles -> admin_audit_logs / prescriptive_decisions / etl_runs` | 1 : N | Tracks which operator triggered ETL, approved decisions, or executed CRUD actions. |
| `dim_title & dim_category -> dim_product` | 1 : N | Snowflake hierarchy normalizing shared IP titles and categories/genres into SCD Type 2 products. |
| `dim_organization, dim_time, dim_user, dim_supplier -> fact_*` | 1 : N | Conformed dimensions linking the four Galaxy fact tables via surrogate keys. |

---

## 9. DFD of every Organization
### 9.1–9.3 Organization 1, Organization 2 & Organization 3 DFDs
*[To be completed by Organization 1, Organization 2, and Organization 3 leads.]*

### 9.4 Super Administrator Data Flow Diagrams (Level 0, Level 1, & Level 2)

![Superadmin DFD Level 0](./images/03_superadmin_dfd_level0.png)
*Figure 9.1: Central Super Administrator — DFD Level 0 (Context Diagram)*

![Superadmin DFD Level 1](./images/04_superadmin_dfd_level1.png)
*Figure 9.2: Central Super Administrator — DFD Level 1 (Processes 1.0–9.0 & Data Stores D1–D6)*

![Superadmin DFD Level 2 ETL](./images/05_superadmin_dfd_level2_etl.png)
*Figure 9.3: DFD Level 2 Decomposition — Process 3.0 (Federated ETL & Central DW Load)*

| Store ID | Data Store Name | Processes Accessing Store |
|---|---|---|
| **D1** | `superadmin_profiles` & `system_settings` | Read/Updated by `1.0` (Auth), `4.0` (Staff RBAC), and `9.0` (Currency/Export Config). |
| **D2** | `organizations` & `org_connectors` | Written by `2.0` (Connector Vault); read by `3.0` (ETL Extraction) and `4.0` (Write-Through Proxy). |
| **D3** | `stg_products` & `stg_transactions` | Written by `3.0` (Extract & Cleanse); read by `3.3` (Transform) and `4.0` (Catalog Ops). |
| **D4** | `etl_runs` & `etl_data_quality_logs` | Written by `3.0` / `3.5` (ETL Run & Reconciliation); read by Dashboard & Warehouse monitoring. |
| **D5** | Central DW (`dim_*` & `fact_*`) | Written by `3.4` (Load Facts); queried by `5.0` (OLAP), `6.0` (Descriptive), `7.0` (Predictive), `8.0` (Prescriptive). |
| **D6** | `prescriptive_decisions` & `admin_audit_logs` | Written by `4.0` (CRUD Audit) and `8.0` (Decision Approvals); read by `9.0` (BI Reports) and Users/Audit view. |

---

## 10. Data Management of Every Organization
### 10.1–10.3 Organization 1, Organization 2 & Organization 3 Data Management
*[To be completed by Organization 1, Organization 2, and Organization 3 leads.]*

### 10.4 Super Administrator Data Management & Federated ETL

| Data Management Stage / Rule | Implementation in Superadmin System |
|---|---|
| **Extract (3 Live Supabase Adapters)** | Reads Manga (`products`, `product_variants`, `categories`, `suppliers`, `manga_series`, `chapters`, `novel_chapters`), Anime (`anime`, `episodes`, `genres`, `subscriptions`, `payment_requests`, `favorites`), and Merchandise (`products`, `product_variants`, `orders`, `order_items`, `profiles`). |
| **Cleanse & Quality Validation** | Normalizes PHP-denominated Manga prices into USD base (`CURRENCY_NORMALIZATION_TRANSFORM`), imputes missing SKUs (`SKU_NORMALIZATION_CLEANSING`), deduplicates `(orgSlug, externalId)`, clamps negative values to 0, and logs RLS notices (`RLS_PRIVILEGE_GUARD`). |
| **Transform & SCD Type 2** | Normalizes dates into integer `YYYYMMDD` keys (`dim_time`), resolves shared IP titles and categories/genres, and tracks historical price/category changes on `dim_product` using `effective_from`, `effective_to`, and `is_current`. |
| **Load Order & Reconciliation** | Loads all 7 dimension tables before dependent fact tables to preserve referential integrity, then reconciles source revenue totals against warehouse loaded totals inside `etl_runs`. |
| **Security, Privacy & Audit** | Enforces PostgreSQL RLS (`is_loxada_operator()`), optional PII email masking in customer/BI views, configurable retention days, and immutable `admin_audit_logs`. |

---

## 11. Fact and Dimension Tables — Snowflake and Galaxy Schemas
### 11.1–11.3 Organization 1, Organization 2 & Organization 3 Dimensional Models
*[To be completed by Organization 1, Organization 2, and Organization 3 leads.]*

### 11.4 Super Administrator Central Data Warehouse — Snowflake Schema
A Snowflake Schema normalizes hierarchical dimension attributes into parent-child dimension tables rather than repeating descriptive attributes redundantly. In the Central Data Warehouse, `dim_title` (shared series/IP) and `dim_category` (categories and genres across all three organizations) act as parent dimensions normalized into `dim_product` (with SCD Type 2 history). Conformed dimensions `dim_organization`, `dim_user`, `dim_supplier`, and `dim_time` remain flat.

![Central Data Warehouse Snowflake Schema](./images/06_central_dw_snowflake_schema.png)
*Figure 11.1: Central Data Warehouse — Snowflake Schema (Normalized `dim_title` & `dim_category` -> `dim_product`)*

### 11.5 Super Administrator Central Data Warehouse — Galaxy Schema (Fact Constellation)
A Galaxy Schema (Fact Constellation) connects multiple fact tables through shared conformed dimensions so executive BI queries can analyze sales, streaming subscriptions, inventory health, and content engagement together.

![Central Data Warehouse Galaxy Schema](./images/07_central_dw_galaxy_schema.png)
*Figure 11.2: Central Data Warehouse — Galaxy Schema (4 Fact Tables Sharing Conformed Dimensions)*

| Dimension Table | `fact_sales` | `fact_subs` | `fact_inventory_snapshot` | `fact_engagement` |
|---|---|---|---|---|
| `dim_organization` | Shared | Shared | Shared | Shared |
| `dim_time` | Shared | Shared | Shared | Shared |
| `dim_user` | Shared | Shared | — | — |
| `dim_title` (Snowflake Parent) | Shared | — | — | Shared |
| `dim_category` (Snowflake Parent) | Via `dim_product` | — | Via `dim_product` | Shared |
| `dim_product` (SCD Type 2) | Shared | — | Shared | — |
| `dim_supplier` | — | — | Shared | — |

### 11.6 Fact Grain & Measures Summary

| Fact Table | Fact Grain | Key Measures | Source Organizations |
|---|---|---|---|
| `fact_sales` | One row per order item or payment request | `quantity`, `unit_price`, `total_amount`, `subsystem` | ORG-A (Manga & LN), ORG-B (Anime `payment_requests`), ORG-C (Merchandise) |
| `fact_subs` | One row per subscription plan cohort | `subscription_type`, `subscription_status`, `subscription_count`, `active_count`, `mrr_amount` | ORG-B (Anime Streaming only) |
| `fact_inventory_snapshot` | One row per physical/print product per day | `stock_on_hand`, `reserved_stock`, `reorder_threshold`, `stockout_flag`, `inventory_value` | ORG-A (Manga Print), ORG-C (Merchandise) |
| `fact_engagement` | One row per IP title engagement snapshot | `views_count`, `follows_or_favorites`, `episode_or_chapter_count`, `rating` | ORG-A (Manga `series_views`/chapters/reviews), ORG-B (Anime episodes/favorites/rating) |
