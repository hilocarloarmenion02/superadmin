import { requireAuthenticatedOperator } from "@/lib/audit";
import { BRONZE_SCHEMA_REGISTRY } from "@/lib/connectors/bronze";
import { NextResponse } from "next/server";

type BronzeSchemaName = "src_manga" | "src_anime" | "src_merch";

export async function GET(request: Request) {
  const { supabase, errorResponse } = await requireAuthenticatedOperator();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const schema = (searchParams.get("schema") || "src_merch") as BronzeSchemaName;
  const table = searchParams.get("table") || "products";
  const view = searchParams.get("view") || "rows";
  const offset = Math.max(0, Number(searchParams.get("offset") || 0) || 0);
  const limit = Math.min(100, Math.max(10, Number(searchParams.get("limit") || 50) || 50));
  const search = (searchParams.get("search") || "").trim();

  if (!(schema in BRONZE_SCHEMA_REGISTRY)) {
    return NextResponse.json({ error: "Invalid schema" }, { status: 400 });
  }

  const allowedTables = BRONZE_SCHEMA_REGISTRY[schema].tables.map(
    (t) => t.table,
  );
  if (!allowedTables.includes(table)) {
    return NextResponse.json(
      { error: `Table ${table} is not registered in ${schema}` },
      { status: 400 },
    );
  }

  if (view === "history") {
    let query = supabase
      .from("dw_raw_change_history")
      .select("history_id, etl_run_id, record_pk, row_hash, payload, recorded_at")
      .eq("source_schema", schema)
      .eq("table_name", table);

    if (search) {
      query = query.ilike("record_pk", `%${search}%`);
    }

    const { data, error } = await query
      .order("recorded_at", { ascending: false })
      .order("history_id", { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      view: "history",
      offset,
      limit,
      rows: data ?? [],
    });
  }

  const { data, error } = await supabase.rpc("read_bronze_table", {
    p_schema: schema,
    p_table: table,
    p_limit: limit,
    p_offset: offset,
    p_search: search || null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    view: "rows",
    offset,
    limit,
    rows: Array.isArray(data) ? data : [],
  });
}
