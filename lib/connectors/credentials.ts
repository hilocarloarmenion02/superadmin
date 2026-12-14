import { decryptSecret } from "@/lib/crypto";
import { SupabaseClient } from "@supabase/supabase-js";

const ENV_FALLBACKS: Record<string, { url?: string; key?: string }> = {
  manga: {
    url: process.env.MANGA_SUPABASE_URL,
    key: process.env.MANGA_SUPABASE_KEY,
  },
  anime: {
    url: process.env.ANIME_SUPABASE_URL,
    key: process.env.ANIME_SUPABASE_KEY,
  },
  merchandise: {
    url: process.env.MERCH_SUPABASE_URL,
    key: process.env.MERCH_SUPABASE_KEY,
  },
};

export interface OrgWriteCredentials {
  writeEnabled: boolean;
  targetUrl: string;
  targetKey: string;
}

export async function resolveOrgWriteCredentials(
  supabase: SupabaseClient,
  orgSlug: string,
): Promise<OrgWriteCredentials> {
  const envFallback = ENV_FALLBACKS[orgSlug];
  let writeEnabled = false;
  let targetUrl = envFallback?.url || "";
  let targetKey = envFallback?.key || "";

  try {
    const { data: orgRow } = await supabase
      .from("organizations")
      .select("id, org_connectors(supabase_url, encrypted_api_key, write_enabled)")
      .eq("slug", orgSlug)
      .maybeSingle();

    const connRaw = Array.isArray(orgRow?.org_connectors)
      ? orgRow.org_connectors[0]
      : orgRow?.org_connectors;

    if (connRaw) {
      writeEnabled = Boolean(connRaw.write_enabled);
      if (connRaw.supabase_url) targetUrl = connRaw.supabase_url;
      if (connRaw.encrypted_api_key) {
        try {
          targetKey = decryptSecret(connRaw.encrypted_api_key);
        } catch {
          // keep env key fallback
        }
      }
    }
  } catch {
    // Non-fatal if DB schema not migrated yet
  }

  return { writeEnabled, targetUrl, targetKey };
}
