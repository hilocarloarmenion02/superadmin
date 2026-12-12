# Loxada Entertainments — 15-Screen Figma UI/UX Design Spec & Design Tokens

This specification maps the **Loxada Superadmin & Central Data Warehouse** design system, layout tokens, and 15-screen blueprint directly to the live Next.js App Router routes and navigation structure in [`components/loxada/admin-shell.tsx`](../components/loxada/admin-shell.tsx).

---

## 1. Design Tokens (`app/globals.css` & `admin-shell.tsx`)

### Color & Surface Tokens (Light & Dark Mode via CSS Variables)

| Token | Light Mode (`:root`) | Dark Mode (`.dark`) | Usage |
| :--- | :--- | :--- | :--- |
| `--background` | `0 0% 100%` | `0 0% 3.9%` | Page canvas |
| `--card` | `0 0% 100%` | `0 0% 3.9%` | Metric cards, panels, sticky sidebar & header |
| `--primary` | `0 0% 9%` | `0 0% 98%` | Active nav pill, primary CTA buttons, currency toggle |
| `--muted` / `--muted-foreground` | `0 0% 96.1%` / `0 0% 45.1%` | `0 0% 14.9%` / `0 0% 63.9%` | Sub-headers, table captions, secondary metadata |
| `--border` / `--input` | `0 0% 89.8%` | `0 0% 14.9%` | 1px hairline card borders & form inputs |
| `--destructive` | `0 84.2% 60.2%` | `0 62.8% 30.6%` | Error badges, stockout alerts, failed ETL runs |
| `--chart-1` .. `--chart-5` | Warm coral, teal, slate, amber, orange | Cobalt, emerald, amber, violet, rose | SVG bar & OLS forecast charts (`components/loxada/charts.tsx`) |
| `--radius` | `0.5rem` (`8px`) | `0.5rem` (`8px`) | Base border radius (`rounded-xl` cards, `rounded-md` buttons) |

### Organization Accent Palette (`organizations.accent_color`)

| Organization | Code | Accent Hex | Role in IP Pipeline |
| :--- | :--- | :--- | :--- |
| **Manga & Light Novel** | `ORG-A` | `#d97706` (Amber 600) | Stage 1 — Source IP, Print & Digital Volumes |
| **Anime Streaming** | `ORG-B` | `#6366f1` (Indigo 500) | Stage 2 — Episodic Streaming Adaptation |
| **Merchandise (LOXADA ACM)** | `ORG-C` | `#10b981` (Emerald 500) | Stage 3 — Physical Apparel & Collectibles |

### Layout Shell & Typography Grid
- **Sidebar (`<aside>`)**: Fixed desktop width `w-64` (`256px`), `sticky top-0 h-screen`, grouped into 4 navigation sections (*Executive & Organizations*, *Multi-Org Operations*, *DW, OLAP & BI Suite*, *Governance & Docs*), collapsible to a mobile drawer on `< lg`.
- **Top Bar (`<header>`)**: `h-14` (`56px`) sticky backdrop-blur bar containing live Merch SKU counter, `PHP ₱` / `USD $` FX toggle (`1 USD = 58.00 PHP`), **Run ETL** button (`POST /api/etl/run`), Warehouse & Stock Alerts bell, and Theme Switcher.
- **Content Container (`<main>`)**: `max-w-7xl w-full mx-auto p-4 sm:p-6`.
- **Print Mode (`@media print`)**: Automatically hides `aside`, `header`, and `.no-print` elements for clean executive PDF export on `/reports`.

---

## 2. 15-Screen Blueprint Mapped to Application Routes

| # | Screen Name | App Route | Implementation Status | Key UI Modules & Data Bindings |
| :-: | :--- | :--- | :--- | :--- |
| **01** | **Portal Landing & Entry** | [`/`](../app/page.tsx) | **Live** | Brand hero (`LX`), platform overview across Org A/B/C, theme toggle, direct login CTA; auto-redirects authenticated operators to `/dashboard`. |
| **02** | **Superadmin Auth & Login** | [`/auth/login`](../app/auth/login/page.tsx) | **Live** | Email/password Supabase Auth form, sign-up (`/auth/sign-up`), password reset (`/auth/forgot-password`), triggers `handle_new_superadmin_user()`. |
| **03** | **Executive Admin Dashboard** | [`/dashboard`](../app/(admin)/dashboard/page.tsx) | **Live** | Consolidated revenue KPIs (`summarizeGalaxyFacts`), revenue-by-org bar chart, OLS forecast preview, low-stock alerts, quick-launch links to ETL & OLAP. |
| **04** | **Organizations & Connector Vault** | [`/orgs`](../app/(admin)/orgs/page.tsx) | **Live** | 3-Org cards (`ORG-A`, `ORG-B`, `ORG-C`), create/toggle org status, AES-256-GCM Connector Vault modal, `write_enabled` toggle, live connection tester (`POST /api/orgs`). |
| **05** | **Organization Detail & Mart View** | [`/orgs/[slug]`](../app/(admin)/orgs/[slug]/page.tsx) | **Live** | Scoped views for `/orgs/manga`, `/orgs/anime`, and `/orgs/merchandise` showing org-specific SKUs, variants, watch/subscription marts, and transactions. |
| **06** | **Multi-Org Product Catalog** | [`/products`](../app/(admin)/products/page.tsx) | **Live** | Unified SKU table across all 3 orgs, source badges (`live_supabase` vs `sandbox`), search/org filters, inline navigation to create/edit. |
| **07** | **Create Product (Write-Through)** | [`/products/new`](../app/(admin)/products/new/page.tsx) | **Live** | `ProductForm` creating SKUs via `POST /api/products` with live Merchandise Write-Through Proxy status & staging fallback feedback. |
| **08** | **Edit Product (Write-Through + SCD2)** | [`/products/[id]/edit`](../app/(admin)/products/[id]/edit/page.tsx) | **Live** | Pre-populated `ProductForm` patching live Merchandise products (when `write_enabled`) and recording audit + SCD2 price updates. |
| **09** | **Executive BI Reports (6 Marts)** | [`/reports`](../app/(admin)/reports/page.tsx) | **Live** | 5-tab suite (*Consolidated Executive*, *Org Reports (6 Marts)*, *Descriptive BI*, *Predictive BI*, *Prescriptive BI*), CSV download & Print-to-PDF. |
| **10** | **OLAP Cube Explorer** | [`/olap`](../app/(admin)/olap/page.tsx) | **Live** | Interactive Row/Col dimension pivot selectors, measure picker, Slice/Dice filters (`orgSlug`, `year`, `quarter`, `series`), Roll-Up / Drill-Down buttons, CSV export. |
| **11** | **Data Mining & Prescriptive Insights** | [`/insights`](../app/(admin)/insights/page.tsx) | **Live** | RFM cluster breakdown (`Champions`, `Loyal`, `Potential`, `At-Risk`), OLS 3-month revenue forecast chart, Association Rules table, Approve/Dismiss decision cards (`/api/decisions`). |
| **12** | **ETL & Central Data Warehouse** | [`/warehouse`](../app/(admin)/warehouse/page.tsx) | **Live** | Manual ETL trigger (`POST /api/etl/run`), source-vs-warehouse reconciliation card, `etl_data_quality_logs` stream, 11-table DW schema explorer, SQL migration setup guide (`#setup`). |
| **13** | **Documentation & Diagram Hub** | [`/docs`](../app/(admin)/docs/page.tsx) | **Live** | Tabbed viewer for ERD, DFD (L0/L1/L2), Snowflake/Galaxy/SCD2, ETL/BI Architecture, and this 15-Screen Figma Spec with copyable Mermaid blocks. |
| **14** | **Inventory & Transactions Ops** | `/inventory` & `/transactions` | **API Ready / Nav Route** | Operational stock adjustment (`POST /api/inventory`) and cross-org order ledger views; API endpoints and `admin-shell.tsx` nav links are wired. |
| **15** | **Governance, Users & Settings** | `/customers`, `/users`, `/settings` | **API Ready / Nav Route** | Customer RFM directory, RBAC operator management (`POST /api/users`), global FX/retention/PII configuration (`POST /api/settings`). |

---

## 3. Navigation & Screen Flow Diagram

```mermaid
flowchart LR
    LAND["01. Landing (/)"] --> AUTH["02. Auth (/auth/login)"]
    AUTH --> DASH["03. Dashboard (/dashboard)"]

    DASH --> ORGS["04. Organizations (/orgs)"]
    ORGS --> ORGDET["05. Org Detail (/orgs/[slug])"]

    DASH --> PROD["06. Products (/products)"]
    PROD --> PNEW["07. New Product (/products/new)"]
    PROD --> PEDIT["08. Edit Product (/products/[id]/edit)"]

    DASH --> REP["09. BI Reports (/reports)"]
    DASH --> OLAP["10. OLAP Explorer (/olap)"]
    DASH --> INS["11. Insights & Mining (/insights)"]
    DASH --> WH["12. ETL & Warehouse (/warehouse)"]
    DASH --> DOCS["13. Docs Hub (/docs)"]

    DASH -.->|"Planned Ops Views"| OPS["14. /inventory & /transactions"]
    DASH -.->|"Planned Governance Views"| GOV["15. /customers, /users & /settings"]
```
