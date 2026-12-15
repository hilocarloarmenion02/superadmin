import { BRONZE_SCHEMA_REGISTRY } from "@/lib/connectors/bronze";

export interface DiscoveredTableSchema {
  table: string;
  columns: string[];
  isNew: boolean;
}

export interface OrgSchemaDiscoveryReport {
  orgSlug: "manga" | "anime" | "merchandise";
  schemaName: "src_manga" | "src_anime" | "src_merch";
  connected: boolean;
  liveTablesCount: number;
  registeredTablesCount: number;
  newTables: DiscoveredTableSchema[];
  missingFromLive: string[];
  tables: DiscoveredTableSchema[];
  error?: string;
}

export async function inspectDepartmentOpenApiSchema(params: {
  schemaName: "src_manga" | "src_anime" | "src_merch";
  sourceUrl?: string;
  sourceKey?: string;
}): Promise<OrgSchemaDiscoveryReport> {
  const { schemaName, sourceUrl, sourceKey } = params;
  const spec = BRONZE_SCHEMA_REGISTRY[schemaName];
  const registeredSet = new Set(spec.tables.map((t) => t.table));

  if (!sourceUrl || !sourceKey) {
    return {
      orgSlug: spec.orgSlug,
      schemaName,
      connected: false,
      liveTablesCount: 0,
      registeredTablesCount: registeredSet.size,
      newTables: [],
      missingFromLive: [],
      tables: [],
      error: "Missing connector URL or API key.",
    };
  }

  const cleanUrl = sourceUrl.replace(/\/rest\/v1\/?$/, "").replace(/\/$/, "");
  try {
    const res = await fetch(`${cleanUrl}/rest/v1/`, {
      headers: {
        apikey: sourceKey,
        Authorization: `Bearer ${sourceKey}`,
        Accept: "application/openapi+json",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return {
        orgSlug: spec.orgSlug,
        schemaName,
        connected: false,
        liveTablesCount: 0,
        registeredTablesCount: registeredSet.size,
        newTables: [],
        missingFromLive: [],
        tables: [],
        error: `OpenAPI schema fetch returned HTTP ${res.status}.`,
      };
    }

    const openapi = (await res.json()) as {
      definitions?: Record<string, { properties?: Record<string, unknown> }>;
      components?: {
        schemas?: Record<string, { properties?: Record<string, unknown> }>;
      };
    };
    const defs = openapi.definitions || openapi.components?.schemas || {};
    const liveNames = Object.keys(defs).sort();

    const tables: DiscoveredTableSchema[] = liveNames.map((tbl) => ({
      table: tbl,
      columns: Object.keys(defs[tbl]?.properties || {}),
      isNew: !registeredSet.has(tbl),
    }));

    const newTables = tables.filter((t) => t.isNew);
    const missingFromLive = Array.from(registeredSet).filter(
      (t) => !liveNames.includes(t),
    );

    return {
      orgSlug: spec.orgSlug,
      schemaName,
      connected: true,
      liveTablesCount: liveNames.length,
      registeredTablesCount: registeredSet.size,
      newTables,
      missingFromLive,
      tables,
    };
  } catch (err) {
    return {
      orgSlug: spec.orgSlug,
      schemaName,
      connected: false,
      liveTablesCount: 0,
      registeredTablesCount: registeredSet.size,
      newTables: [],
      missingFromLive: [],
      tables: [],
      error: err instanceof Error ? err.message : "Network error inspecting schema.",
    };
  }
}
