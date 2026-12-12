# Loxada Entertainments — ETL, Security & BI Architecture

This document explains the federated multi-Supabase integration, cryptographic connector vault, configurable write-through proxy, ETL data quality rules, OLAP cube engine, and data mining / predictive BI algorithms implemented in `lib/` and `app/api/`.

---

## 1. Federated Multi-Supabase Architecture

Loxada Entertainments operates three independent business subsystems (**Org A: Manga & Light Novel**, **Org B: Anime Streaming**, **Org C: Merchandise / LOXADA ACM**), each capable of running on its own isolated Supabase project while reporting into a unified **Superadmin Control Plane & Central Data Warehouse**.

```mermaid
flowchart TB
    subgraph OrgProjects["Federated Source Supabase Projects"]
        S_MANGA["Org A: Manga & LN<br/>(manga_supabase / Sandbox)"]
        S_ANIME["Org B: Anime Streaming<br/>(anime_supabase / Sandbox)"]
        S_MERCH["Org C: Merchandise (LOXADA ACM)<br/>(merch_supabase Live REST)"]
    end

    subgraph ControlPlane["Superadmin Control Plane (Next.js App Router + Central Supabase)"]
        VAULT["AES-256-GCM Connector Vault<br/>(lib/crypto.ts + org_connectors)"]
        PROXY["Write-Through Proxy<br/>(/api/products + writeMerchProductThroughProxy)"]
        ETL["Federated ETL Engine<br/>(lib/dw/etl.ts + /api/etl/run)"]
        STG["Staging Zone<br/>(stg_products, stg_transactions)"]
        DW["Central DW<br/>(Snowflake + Galaxy + SCD2)"]
    end

    subgraph BISuite["OLAP & Analytics Suite"]
        OLAP["OLAP Cube Engine<br/>(lib/dw/olap.ts -> /olap)"]
        MINING["Data Mining Engine<br/>(lib/dw/mining.ts -> /insights)"]
        REPORTS["6-Mart BI & Exports<br/>(/reports, /dashboard)"]
    end

    S_MANGA -->|"Adapter Extract"| ETL
    S_ANIME -->|"Adapter Extract"| ETL
    S_MERCH -->|"REST Extract"| ETL
    VAULT -->|"Decrypt API Key"| ETL
    VAULT -->|"Decrypt API Key + write_enabled"| PROXY
    PROXY -->|"POST / PATCH /rest/v1/products"| S_MERCH
    PROXY -->|"Fallback / Mirror Upsert"| STG
    ETL --> STG
    STG --> DW
    DW --> OLAP
    DW --> MINING
    DW --> REPORTS
```

### Connector Adapter Modes (`org_connectors.adapter_type`)
- `merch_supabase`: Live REST extraction against Org C (`products`, `product_variants`, `orders`, `order_items`, `profiles`) via [`lib/connectors/merchandise.ts`](../lib/connectors/merchandise.ts).
- `anime_supabase` / `manga_supabase` / `custom_supabase`: Extensible REST adapters configured with custom `field_mapping` JSONB.
- `sandbox`: Deterministic high-fidelity datasets in [`lib/connectors/sandbox.ts`](../lib/connectors/sandbox.ts) allowing immediate demo/analytics execution prior to connecting live teammate Supabase projects.

---

## 2. AES-256-GCM Connector Vault (`lib/crypto.ts`)

Organization API keys (publishable or `service_role` keys) are never stored in plaintext in `org_connectors`. [`lib/crypto.ts`](../lib/crypto.ts) implements authenticated symmetric encryption using Node's `crypto` module:

- **Cipher**: `aes-256-gcm` (`ALGORITHM = "aes-256-gcm"`).
- **Key Derivation (`getEncryptionKey()`)**:
  1. Uses `process.env.CONNECTOR_ENCRYPTION_KEY` directly if formatted as a 64-character hex string (32 bytes / 256 bits).
  2. Otherwise derives a 32-byte key via `SHA-256` from `CONNECTOR_ENCRYPTION_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, or a dev fallback string.
- **Storage Format (`encryptSecret()`)**: Generates a fresh 12-byte random IV (`crypto.randomBytes(12)`) per write and stores `ivHex:authTagHex:cipherTextHex` in `org_connectors.encrypted_api_key`, while `maskSecret()` stores a non-sensitive preview (`xxxxxxxx••••xxxx`) in `org_connectors.key_hint`.
- **Integrity Verification (`decryptSecret()`)**: Splits the 3-part payload and verifies the GCM authentication tag (`decipher.setAuthTag`) before returning the plaintext key to `runLoxadaEtlPipeline()` or `/api/products`.

---

## 3. Configurable Write-Through Proxy (`/api/products`)

When an operator creates or updates a product from `/products/new` or `/products/[id]/edit`, [`app/api/products/route.ts`](../app/api/products/route.ts) routes the mutation through a **Configurable Write-Through Proxy**:

```mermaid
sequenceDiagram
    actor Admin as Superadmin
    participant UI as /products/new or [id]/edit
    participant API as POST /api/products
    participant DB as org_connectors & stg_products
    participant Merch as Merchandise Supabase

    Admin->>UI: Submit product create/update
    UI->>API: POST /api/products
    API->>DB: Query org_connectors (write_enabled, supabase_url, encrypted_api_key)
    alt write_enabled = true & orgSlug = "merchandise"
        API->>API: decryptSecret(encrypted_api_key)
        API->>Merch: POST or PATCH /rest/v1/products
        alt Remote RLS Allows Write
            Merch-->>API: 200/201 Representation
            Note over API: writeThroughApplied = true
        else Blocked by Remote RLS
            Merch-->>API: 401/403 Error
            Note over API: Graceful fallback to Superadmin Staging
        end
    else write_enabled = false (Read-Only Staging Mode)
        Note over API: Skip remote write; stage locally
    end
    API->>DB: Upsert stg_products
    API->>DB: recordAuditLog(write_through_applied)
    API-->>UI: { ok, externalId, writeThroughApplied, message }
```

- **Controlled Blast Radius**: Each organization independently toggles `org_connectors.write_enabled` (`false` by default).
- **Graceful RLS Fallback**: If the remote Merchandise Supabase project rejects a `POST`/`PATCH` due to `is_admin()` RLS on a publishable key, the proxy preserves the mutation in `stg_products` and records `write_through_applied: false` in `admin_audit_logs` with the HTTP status detail.

---

## 4. ETL Pipeline & Data Quality Rules (`lib/dw/etl.ts`)

`runLoxadaEtlPipeline()` executes in three stages (**Extract -> Cleanse & Validate -> Load**) and logs every rule check into `etl_data_quality_logs` and `etl_runs`.

### Data Quality Rules & Scoring

| Rule Name | Severity | Affected Tables | Behavior in Code |
| :--- | :--- | :--- | :--- |
| `CONNECTOR_CREDENTIALS_CHECK` | `warning` | `org_connectors` | Triggered when `MERCH_SUPABASE_URL` or key is absent; falls back to sandbox mode. |
| `SOURCE_REACHABILITY` | `error` | `products` | Triggered when Merchandise REST API returns non-2xx or network error. |
| `LIVE_CATALOG_EXTRACTION` | `info` | `products`, `product_variants` | Confirms live SKU + size-variant count extracted from Merchandise Supabase. |
| `SKU_NORMALIZATION_CLEANSING` | `info` | `products` | Imputes canonical `ACM-####` SKUs when source `products.sku` is `NULL`. |
| `LIVE_ORDERS_EXTRACTION` | `info` | `orders`, `order_items`, `profiles` | Confirms live order line-item and customer profile extraction. |
| `RLS_PRIVILEGE_GUARD` | `warning` | `orders`, `profiles` | Logged when `orders` or `profiles` are blocked by `is_admin()` RLS; attaches `buildMerchFallbackTransactions()` to live products. |
| `ADAPTER_STAGING_SYNC` | `info` | `stg_products`, `stg_transactions` | Reports Manga & Light Novel adapter sync counts. |
| `STREAMING_MART_SYNC` | `info` | `fact_views`, `fact_subs` | Reports Anime Streaming watch-fact and subscription-fact counts. |
| **Inline Dedupe & Bounds Cleansing** | *cleansed counter* | `stg_products`, `stg_transactions` | Drops duplicate `${orgSlug}:${externalId}` keys; clamps negative `priceUsd` and `stockQty` to `0`; recomputes `totalAmountUsd = quantity * unitPriceUsd` if `<= 0`; trims blank `seriesTitle` to `"Original IP"`. |

- **Quality Score Formula**: `100.0` if no warnings/errors; `94.0` if any `warning` is logged; `82.5` if any `error` is logged.
- **Financial Reconciliation**: `etl_runs.summary` tracks `sourceTotalUsd`, `warehouseLoadedUsd`, `varianceUsd`, and `merchLiveProductsCount`.

---

## 5. OLAP Cube Engine (`lib/dw/olap.ts`)

[`lib/dw/olap.ts`](../lib/dw/olap.ts) powers `/olap` (`OlapExplorerPage`) with in-memory multi-dimensional aggregation over `fact_sales` / unified transactions and `dim_product`:

- **Dimensions**:
  - Row Dimensions (`OlapRowDim`): `organization`, `series`, `category`, `year`, `quarter`, `month`, `payment_method`.
  - Column Dimensions (`OlapColDim`): `none`, `organization`, `quarter`, `month`.
- **Measures (`OlapMeasure`)**: `revenue_usd`, `units_sold`, `tx_count`, `avg_order_usd`.
- **Supported OLAP Operations**:
  1. **Slice**: Fix a single dimension member (`filters.orgSlug` or `filters.year`).
  2. **Dice**: Filter a sub-cube across multiple dimensions (`orgSlug + year + quarter + series`).
  3. **Roll-Up**: Climb time hierarchy (`month -> quarter -> year`) via `handleRollUp()`.
  4. **Drill-Down**: Descend time hierarchy (`year -> quarter -> month`) via `handleDrillDown()`.
  5. **Pivot**: Swap `rowDim` and `colDim` cross-tab axes dynamically with `rowTotals`, `colTotals`, `grandTotal`, and CSV export.

---

## 6. Data Mining & Predictive / Prescriptive BI (`lib/dw/mining.ts`)

[`lib/dw/mining.ts`](../lib/dw/mining.ts) drives `/insights` and the Predictive/Prescriptive tabs of `/reports`:

1. **RFM Customer Segmentation (`computeRfmClusters()`)**:
   - Groups customers across organizations into 4 segments: `Champions`, `Loyal`, `Potential`, `At-Risk`.
   - Outputs segment count, average spend (`avgSpendUsd`), total spend (`totalSpendUsd`), and portfolio share (`sharePct`).
2. **Ordinary Least Squares (OLS) Revenue Forecast (`computeSalesForecast()`)**:
   - Aggregates monthly revenue from `transactions` (`totalAmountUsd`) + `subscriptionFacts` (`mrrUsd`).
   - Fits linear regression $y = \text{intercept} + \text{slope} \cdot x$ across ordered months (`slope = (n*sumXY - sumX*sumY) / (n*sumXX - sumX^2)`).
   - Projects the next 3 months with widening confidence bands (`lowerBoundUsd` / `upperBoundUsd` using `±8% * step`), falling back to `DEFAULT_FORECAST` if fewer than 3 historical months exist.
3. **Cross-Org Association Rule Mining (`computeAssociationRules()`)**:
   - Measures customer co-occurrence across organizations (`supportPct`, `confidencePct`, `lift`)—for example, Manga & Light Novel buyers converting into Merchandise (LOXADA ACM) buyers or Anime Simulcast 4K subscribers.
4. **Prescriptive Decision Queue (`/api/decisions`)**:
   - Surfaces actionable recommendations (`anime_license`, `inventory_restock`, `merchandise_drop`, `pricing_promo`) backed by Galaxy metrics (`supportingMetrics`) that operators can `approve` or `dismiss` with persisted audit logging.
