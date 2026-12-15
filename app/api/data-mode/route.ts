import { requireAuthenticatedOperator } from "@/lib/audit";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const { errorResponse } = await requireAuthenticatedOperator();
  if (errorResponse) return errorResponse;

  const body = (await request.json().catch(() => ({}))) as {
    mode?: "warehouse" | "live";
  };
  const nextMode = body.mode === "live" ? "live" : "warehouse";

  const response = NextResponse.json({ ok: true, mode: nextMode });
  response.cookies.set("loxada_data_mode", nextMode, {
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    sameSite: "lax",
  });
  return response;
}
