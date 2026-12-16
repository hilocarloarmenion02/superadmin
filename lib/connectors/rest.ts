export interface RestQueryResult<T> {
  ok: boolean;
  status: number;
  data: T[] | null;
  error?: string;
}

export async function fetchSupabaseRest<T>(
  baseUrl: string,
  apiKey: string,
  path: string,
): Promise<RestQueryResult<T>> {
  try {
    const cleanBase = baseUrl.replace(/\/+$/, "");
    const res = await fetch(`${cleanBase}/rest/v1/${path}`, {
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      const text = await res.text();
      return { ok: false, status: res.status, data: null, error: text };
    }
    const json = (await res.json()) as T[];
    return { ok: true, status: res.status, data: json };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}

export async function fetchSupabaseRestAll<T>(
  baseUrl: string,
  apiKey: string,
  basePath: string,
  pageSize = 1000,
  maxRows = 100000,
): Promise<RestQueryResult<T>> {
  const all: T[] = [];
  let offset = 0;
  let lastStatus = 200;

  while (offset < maxRows) {
    const sep = basePath.includes("?") ? "&" : "?";
    const res = await fetchSupabaseRest<T>(
      baseUrl,
      apiKey,
      `${basePath}${sep}limit=${pageSize}&offset=${offset}`,
    );
    if (!res.ok || !res.data) {
      if (offset === 0) return res;
      break;
    }
    lastStatus = res.status;
    all.push(...res.data);
    if (res.data.length < pageSize) break;
    offset += pageSize;
  }

  return { ok: true, status: lastStatus, data: all };
}

export interface SupabaseAuthAdminUser {
  id: string;
  email: string | null;
  fullName: string | null;
  role: string | null;
  createdAt: string | null;
  lastSignInAt: string | null;
  emailConfirmedAt: string | null;
}

export async function fetchSupabaseAuthUsersAll(
  baseUrl: string,
  apiKey: string,
  perPage = 1000,
  maxPages = 50,
): Promise<RestQueryResult<SupabaseAuthAdminUser>> {
  const all: SupabaseAuthAdminUser[] = [];
  const cleanBase = baseUrl.replace(/\/+$/, "");
  let lastStatus = 200;

  try {
    for (let page = 1; page <= maxPages; page++) {
      const res = await fetch(
        `${cleanBase}/auth/v1/admin/users?page=${page}&per_page=${perPage}`,
        {
          headers: {
            apikey: apiKey,
            Authorization: `Bearer ${apiKey}`,
            Accept: "application/json",
          },
          cache: "no-store",
        },
      );
      lastStatus = res.status;
      if (!res.ok) {
        if (page === 1) {
          const text = await res.text().catch(() => "");
          return { ok: false, status: res.status, data: null, error: text };
        }
        break;
      }
      const json = (await res.json()) as {
        users?: Array<{
          id?: string;
          email?: string | null;
          role?: string | null;
          created_at?: string | null;
          last_sign_in_at?: string | null;
          email_confirmed_at?: string | null;
          confirmed_at?: string | null;
          app_metadata?: { role?: string | null } | null;
          user_metadata?: {
            full_name?: string | null;
            name?: string | null;
            display_name?: string | null;
            username?: string | null;
          } | null;
        }>;
      };
      const users = Array.isArray(json?.users) ? json.users : [];
      for (const u of users) {
        if (!u.id) continue;
        const meta = u.user_metadata;
        const fullName =
          meta?.full_name ||
          meta?.name ||
          meta?.display_name ||
          meta?.username ||
          null;
        all.push({
          id: u.id,
          email: u.email ?? null,
          fullName: fullName ? String(fullName) : null,
          role: u.app_metadata?.role ?? u.role ?? null,
          createdAt: u.created_at ?? null,
          lastSignInAt: u.last_sign_in_at ?? null,
          emailConfirmedAt: u.email_confirmed_at ?? u.confirmed_at ?? null,
        });
      }
      if (users.length < perPage) break;
    }
    return { ok: true, status: lastStatus, data: all };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}
