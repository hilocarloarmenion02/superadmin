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
