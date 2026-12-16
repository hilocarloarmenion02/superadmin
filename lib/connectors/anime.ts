import {
  fetchSupabaseAuthUsersAll,
  fetchSupabaseRestAll,
  SupabaseAuthAdminUser,
} from "@/lib/connectors/rest";
import {
  EngagementFactRecord,
  EtlQualityLog,
  SubscriptionFactRecord,
  UnifiedCustomer,
  UnifiedProduct,
  UnifiedTransaction,
} from "@/lib/types";

export interface AnimeTitleRow {
  id: number;
  title: string;
  slug: string;
  synopsis?: string | null;
  poster_url?: string | null;
  banner_url?: string | null;
  release_year?: number | null;
  rating?: number | string | null;
  featured?: boolean | null;
  created_at: string;
  api_id?: string | null;
}

export interface AnimeEpisodeRow {
  id: number;
  anime_id: number;
  episode_number: number;
  title: string;
  video_url?: string | null;
  created_at: string;
}

export interface AnimeGenreRow {
  id: number;
  name: string;
}

export interface AnimeGenreJoinRow {
  anime_id: number;
  genre_id: number;
}

export interface AnimeSubscriptionRow {
  id: string | number;
  user_id: string;
  plan?: string | null;
  status?: string | null;
  expires_at?: string | null;
  created_at: string;
}

export interface AnimePaymentRequestRow {
  id: string | number;
  user_id: string;
  plan?: string | null;
  amount?: number | string | null;
  payment_method?: string | null;
  reference_number?: string | null;
  status?: string | null;
  created_at: string;
}

export interface AnimeFavoriteRow {
  user_id: string;
  anime_id: string | number;
  created_at: string;
}

export interface AnimeExtractionResult {
  connected: boolean;
  titles: AnimeTitleRow[];
  episodes: AnimeEpisodeRow[];
  genres: AnimeGenreRow[];
  products: UnifiedProduct[];
  engagementFacts: EngagementFactRecord[];
  subscriptionFacts: SubscriptionFactRecord[];
  transactions: UnifiedTransaction[];
  customers: UnifiedCustomer[];
  subscriptionsLiveAccessible: boolean;
  paymentRequestsLiveAccessible: boolean;
  favoritesLiveAccessible: boolean;
  qualityLogs: EtlQualityLog[];
  error?: string;
}

export async function extractAnimeLive(
  supabaseUrl?: string | null,
  apiKey?: string | null,
): Promise<AnimeExtractionResult> {
  const url = supabaseUrl || process.env.ANIME_SUPABASE_URL;
  const key = apiKey || process.env.ANIME_SUPABASE_KEY;
  const now = new Date().toISOString();
  const qualityLogs: EtlQualityLog[] = [];

  if (!url || !key) {
    return {
      connected: false,
      titles: [],
      episodes: [],
      genres: [],
      products: [],
      engagementFacts: [],
      subscriptionFacts: [],
      transactions: [],
      customers: [],
      subscriptionsLiveAccessible: false,
      paymentRequestsLiveAccessible: false,
      favoritesLiveAccessible: false,
      qualityLogs: [
        {
          id: "dq-anime-nokey",
          organizationSlug: "anime",
          severity: "warning",
          ruleName: "CONNECTOR_CREDENTIALS_CHECK",
          affectedTable: "org_connectors",
          recordsAffected: 0,
          message: "Anime Supabase URL or key missing.",
          createdAt: now,
        },
      ],
      error: "Missing Anime Supabase credentials",
    };
  }

  const [animeRes, episodesRes, genresRes, animeGenresRes] = await Promise.all([
    fetchSupabaseRestAll<AnimeTitleRow>(
      url,
      key,
      "anime?select=id,title,slug,synopsis,poster_url,banner_url,release_year,rating,featured,created_at,api_id&order=id.asc",
    ),
    fetchSupabaseRestAll<AnimeEpisodeRow>(
      url,
      key,
      "episodes?select=id,anime_id,episode_number,title,video_url,created_at&order=id.asc",
    ),
    fetchSupabaseRestAll<AnimeGenreRow>(
      url,
      key,
      "genres?select=id,name&order=id.asc",
    ),
    fetchSupabaseRestAll<AnimeGenreJoinRow>(
      url,
      key,
      "anime_genres?select=anime_id,genre_id&order=anime_id.asc,genre_id.asc",
    ),
  ]);

  if (!animeRes.ok || !animeRes.data) {
    return {
      connected: false,
      titles: [],
      episodes: [],
      genres: [],
      products: [],
      engagementFacts: [],
      subscriptionFacts: [],
      transactions: [],
      customers: [],
      subscriptionsLiveAccessible: false,
      paymentRequestsLiveAccessible: false,
      favoritesLiveAccessible: false,
      qualityLogs: [
        {
          id: "dq-anime-conn-err",
          organizationSlug: "anime",
          severity: "error",
          ruleName: "SOURCE_REACHABILITY",
          affectedTable: "anime",
          recordsAffected: 0,
          message: `Failed to query live Anime catalog (${animeRes.status}): ${animeRes.error ?? "Unknown error"}.`,
          createdAt: now,
        },
      ],
      error: animeRes.error,
    };
  }

  const titles = animeRes.data;
  const episodes = episodesRes.ok && episodesRes.data ? episodesRes.data : [];
  const genres = genresRes.ok && genresRes.data ? genresRes.data : [];
  const animeGenres =
    animeGenresRes.ok && animeGenresRes.data ? animeGenresRes.data : [];

  const genreById = new Map<number, string>();
  for (const g of genres) {
    genreById.set(g.id, g.name);
  }

  const genresByAnime = new Map<number, string[]>();
  for (const ag of animeGenres) {
    const gName = genreById.get(ag.genre_id);
    if (!gName) continue;
    const arr = genresByAnime.get(ag.anime_id) ?? [];
    arr.push(gName);
    genresByAnime.set(ag.anime_id, arr);
  }

  const episodesByAnime = new Map<number, AnimeEpisodeRow[]>();
  for (const ep of episodes) {
    const arr = episodesByAnime.get(ep.anime_id) ?? [];
    arr.push(ep);
    episodesByAnime.set(ep.anime_id, arr);
  }

  let incompleteMetadataCount = 0;
  const products: UnifiedProduct[] =
    titles.length > 0
      ? titles.map((a) => {
          const titleGenres = genresByAnime.get(a.id) ?? [];
          const titleEpisodes = episodesByAnime.get(a.id) ?? [];
          if (!a.synopsis || !a.release_year || titleGenres.length === 0) {
            incompleteMetadataCount += 1;
          }
          const ratingNum = Number(a.rating ?? 0);

          return {
            id: `anime-${a.id}`,
            externalId: String(a.id),
            orgSlug: "anime",
            orgName: "Anime",
            sku: `ANM-${String(a.id).padStart(4, "0")}`,
            name: a.title,
            seriesTitle: a.title,
            category:
              titleGenres.length > 0
                ? titleGenres.join(" / ")
                : a.featured
                  ? "Featured Streaming"
                  : "Streaming Series",
            formatOrSize:
              titleEpisodes.length > 0
                ? `${titleEpisodes.length} Ep${titleEpisodes.length === 1 ? "" : "s"} Live • ${a.release_year ?? "HD"}`
                : a.release_year
                  ? `HD Stream (${a.release_year})`
                  : "HD Stream",
            priceUsd: 0,
            stockQty: 0,
            reservedQty: 0,
            reorderThreshold: 0,
            isActive: true,
            source: "live_supabase",
            updatedAt: a.created_at || now,
            raw: {
              ...(a as unknown as Record<string, unknown>),
              genres: titleGenres,
              episodeCount: titleEpisodes.length,
              episodes: titleEpisodes,
              rating: Number.isFinite(ratingNum) ? ratingNum : 0,
            },
          };
        })
      : [];

  if (titles.length > 0) {
    qualityLogs.push({
      id: "dq-anime-catalog-ok",
      organizationSlug: "anime",
      severity: "info",
      ruleName: "LIVE_CATALOG_EXTRACTION",
      affectedTable: "anime, episodes, genres, anime_genres",
      recordsAffected:
        titles.length + episodes.length + genres.length + animeGenres.length,
      message: `Extracted ${titles.length} live anime titles, ${episodes.length} episode(s), and ${genres.length} genres from Anime Supabase.`,
      createdAt: now,
    });
  } else {
    qualityLogs.push({
      id: "dq-anime-catalog-empty",
      organizationSlug: "anime",
      severity: "warning",
      ruleName: "EMPTY_SOURCE_TABLE",
      affectedTable: "anime",
      recordsAffected: 0,
      message: "Anime catalog table returned 0 live rows.",
      createdAt: now,
    });
  }

  if (incompleteMetadataCount > 0) {
    qualityLogs.push({
      id: "dq-anime-metadata-cleanse",
      organizationSlug: "anime",
      severity: "info",
      ruleName: "METADATA_NORMALIZATION_CLEANSING",
      affectedTable: "anime, anime_genres",
      recordsAffected: incompleteMetadataCount,
      message: `Imputed default streaming category/format metadata during ETL Transform for ${incompleteMetadataCount} anime titles with null release_year, synopsis, or genre links.`,
      createdAt: now,
    });
  }

  // Probe user-scoped / RLS-guarded tables (subscriptions, payment_requests, favorites, admin_users) + Supabase Auth admin emails
  const [subsRes, payReqRes, favsRes, adminRes, authUsersRes] = await Promise.all([
    fetchSupabaseRestAll<AnimeSubscriptionRow>(
      url,
      key,
      "subscriptions?select=id,user_id,plan,status,expires_at,created_at&order=id.asc",
    ),
    fetchSupabaseRestAll<AnimePaymentRequestRow>(
      url,
      key,
      "payment_requests?select=id,user_id,plan,amount,payment_method,reference_number,status,created_at&order=created_at.desc",
    ),
    fetchSupabaseRestAll<AnimeFavoriteRow>(
      url,
      key,
      "favorites?select=user_id,anime_id,created_at&order=user_id.asc,anime_id.asc",
    ),
    fetchSupabaseRestAll<{ user_id: string }>(
      url,
      key,
      "admin_users?select=user_id",
    ),
    fetchSupabaseAuthUsersAll(url, key),
  ]);

  const adminUserIds = new Set(
    (adminRes.ok && adminRes.data ? adminRes.data : []).map((a) => a.user_id),
  );
  const authById = new Map<string, SupabaseAuthAdminUser>();
  if (authUsersRes.ok && authUsersRes.data) {
    for (const au of authUsersRes.data) authById.set(au.id, au);
  }

  const subscriptionsLiveAccessible = Boolean(
    subsRes.ok && subsRes.data && subsRes.data.length > 0,
  );
  const paymentRequestsLiveAccessible = Boolean(
    payReqRes.ok && payReqRes.data && payReqRes.data.length > 0,
  );
  const favoritesLiveAccessible = Boolean(
    favsRes.ok && favsRes.data && favsRes.data.length > 0,
  );

  // Build engagementFacts directly from live anime.rating, episodes.length, and favorites
  const favCountByAnime = new Map<number, number>();
  if (favoritesLiveAccessible && favsRes.data) {
    for (const f of favsRes.data) {
      const aid = Number(f.anime_id);
      if (Number.isFinite(aid)) {
        favCountByAnime.set(aid, (favCountByAnime.get(aid) ?? 0) + 1);
      }
    }
    qualityLogs.push({
      id: "dq-anime-favorites-ok",
      organizationSlug: "anime",
      severity: "info",
      ruleName: "LIVE_FAVORITES_EXTRACTION",
      affectedTable: "favorites",
      recordsAffected: favsRes.data.length,
      message: `Extracted ${favsRes.data.length} live favorite records from Anime Supabase.`,
      createdAt: now,
    });
  } else {
    qualityLogs.push({
      id: "dq-anime-favorites-rls",
      organizationSlug: "anime",
      severity: "warning",
      ruleName: "RLS_PRIVILEGE_GUARD",
      affectedTable: "favorites, admin_users",
      recordsAffected: 0,
      message:
        "Anime favorites/admin_users returned 0 rows under publishable key (RLS-scoped to auth.uid()). Computed live engagement facts from anime.rating and episodes count with favorites=0.",
      createdAt: now,
    });
  }

  const engagementFacts: EngagementFactRecord[] =
    titles.length > 0
      ? titles.map((a) => {
          const titleEpisodes = episodesByAnime.get(a.id) ?? [];
          const ratingNum = Number(a.rating ?? 0);
          return {
            id: `eng-anime-live-${a.id}`,
            orgSlug: "anime",
            titleSlug: a.slug,
            titleName: a.title,
            viewsCount: 0,
            followsOrFavorites: favCountByAnime.get(a.id) ?? 0,
            episodeOrChapterCount: titleEpisodes.length,
            rating: Number.isFinite(ratingNum) ? ratingNum : 0,
            recordedAt: a.created_at || now,
            source: "live_supabase",
          };
        })
      : [];

  let subscriptionFacts: SubscriptionFactRecord[] = [];

  if (subscriptionsLiveAccessible && subsRes.data) {
    const planGroups = new Map<
      string,
      {
        total: number;
        active: number;
        expiringSoon: number;
        latestAt: string;
        sampleUserId: string;
      }
    >();

    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    for (const sub of subsRes.data) {
      const planName = sub.plan || "Anime Streaming Plan";
      const existing = planGroups.get(planName) ?? {
        total: 0,
        active: 0,
        expiringSoon: 0,
        latestAt: sub.created_at || now,
        sampleUserId: sub.user_id,
      };
      existing.total += 1;
      const isActive = !sub.status || sub.status.toLowerCase() === "active";
      if (isActive) {
        existing.active += 1;
        if (sub.expires_at) {
          const expMs = new Date(sub.expires_at).getTime();
          if (expMs > nowMs && expMs - nowMs <= sevenDaysMs) {
            existing.expiringSoon += 1;
          }
        }
      }
      if (sub.created_at && sub.created_at > existing.latestAt) {
        existing.latestAt = sub.created_at;
      }
      planGroups.set(planName, existing);
    }

    const animePlanPricePhp = (plan: string) => {
      const norm = plan.toLowerCase();
      if (norm === "free") return 0;
      if (norm === "premium") return 199;
      if (norm === "standard") return 99;
      return 99;
    };

    subscriptionFacts = Array.from(planGroups.entries()).map(
      ([planName, stats], idx) => ({
        id: `anime-sub-live-${idx + 1}`,
        orgSlug: "anime",
        userId: stats.sampleUserId,
        subscriptionType: planName,
        subscriptionCount: stats.total,
        activeCount: stats.active,
        expiringSoonCount: stats.expiringSoon,
        mrrUsd: Number(
          ((stats.active * animePlanPricePhp(planName)) / 58).toFixed(2),
        ),
        startedAt: stats.latestAt,
        source: "live_supabase",
      }),
    );

    qualityLogs.push({
      id: "dq-anime-subs-ok",
      organizationSlug: "anime",
      severity: "info",
      ruleName: "LIVE_SUBSCRIPTIONS_EXTRACTION",
      affectedTable: "subscriptions",
      recordsAffected: subsRes.data.length,
      message: `Extracted ${subsRes.data.length} live Anime subscription rows into ${subscriptionFacts.length} plan cohorts.`,
      createdAt: now,
    });
  } else {
    qualityLogs.push({
      id: "dq-anime-subs-rls",
      organizationSlug: "anime",
      severity: "warning",
      ruleName: "RLS_PRIVILEGE_GUARD",
      affectedTable: "subscriptions",
      recordsAffected: 0,
      message: subsRes.ok
        ? "Anime subscriptions returned 0 rows under current key (RLS-scoped to auth.uid() or empty). Add a secret/service_role key to extract live subscription rows."
        : `Anime subscriptions blocked (${subsRes.status}).`,
      createdAt: now,
    });
  }

  let transactions: UnifiedTransaction[] = [];

  if (paymentRequestsLiveAccessible && payReqRes.data) {
    transactions = payReqRes.data.map((pr) => {
      const rawAmt = Number(pr.amount ?? 0);
      const amtUsd = !Number.isFinite(rawAmt) || rawAmt <= 0
        ? 0
        : rawAmt >= 40
          ? Number((rawAmt / 58).toFixed(2))
          : Number(rawAmt.toFixed(2));
      const normStatus = (pr.status || "").toLowerCase();
      const paymentStatus: UnifiedTransaction["paymentStatus"] =
        normStatus === "approved" || normStatus === "paid"
          ? "paid"
          : normStatus === "rejected" || normStatus === "failed"
            ? "failed"
            : "pending";
      const txStatus: UnifiedTransaction["txStatus"] =
        normStatus === "approved" || normStatus === "paid"
          ? "completed"
          : normStatus === "rejected" || normStatus === "cancelled"
            ? "cancelled"
            : "processing";
      const prIdStr = String(pr.id);
      const auth = authById.get(pr.user_id);
      const email = auth?.email || `${pr.user_id.slice(0, 8)}@anime.loxada.com`;
      const displayName =
        auth?.fullName ||
        (auth?.email ? auth.email.split("@")[0] : null) ||
        `Anime User ${pr.user_id.slice(0, 8)}`;

      return {
        id: `anime-pr-${prIdStr}`,
        externalTxId: pr.reference_number || `ANM-PR-${prIdStr.slice(0, 8)}`,
        orgSlug: "anime",
        orgName: "Anime",
        customerId: pr.user_id,
        customerName: displayName,
        customerEmail: email,
        titleName: pr.plan || "Anime Subscription",
        productName: `Anime Plan: ${pr.plan || "Premium"}`,
        quantity: 1,
        unitPriceUsd: amtUsd,
        totalAmountUsd: amtUsd,
        paymentMethod: pr.payment_method || "gcash",
        paymentStatus,
        txStatus,
        txDate: pr.created_at || now,
        source: "live_supabase",
      };
    });

    qualityLogs.push({
      id: "dq-anime-payreq-ok",
      organizationSlug: "anime",
      severity: "info",
      ruleName: "LIVE_PAYMENT_REQUESTS_EXTRACTION",
      affectedTable: "payment_requests",
      recordsAffected: transactions.length,
      message: `Extracted ${transactions.length} live payment_requests rows from Anime Supabase.`,
      createdAt: now,
    });
  } else {
    qualityLogs.push({
      id: "dq-anime-payreq-rls",
      organizationSlug: "anime",
      severity: "warning",
      ruleName: "RLS_PRIVILEGE_GUARD",
      affectedTable: "payment_requests",
      recordsAffected: 0,
      message: payReqRes.ok
        ? "Anime payment_requests returned 0 rows under current key (RLS-scoped to auth.uid() or empty). Add a secret/service_role key to extract live payment rows."
        : `Anime payment_requests blocked (${payReqRes.status}).`,
      createdAt: now,
    });
  }

  // Synthesize customer cohorts from subscriptions & payment_requests (Anime has no profiles table)
  const customers: UnifiedCustomer[] = [];
  const subByUser = new Map<string, AnimeSubscriptionRow>();
  if (subsRes.ok && subsRes.data) {
    for (const s of subsRes.data) subByUser.set(s.user_id, s);
  }
  const txByUser = new Map<string, UnifiedTransaction[]>();
  for (const tx of transactions) {
    const arr = txByUser.get(tx.customerId) ?? [];
    arr.push(tx);
    txByUser.set(tx.customerId, arr);
  }
  const animeUserIds = new Set([...subByUser.keys(), ...txByUser.keys()]);
  for (const au of authById.values()) {
    if (!adminUserIds.has(au.id)) animeUserIds.add(au.id);
  }
  for (const uid of animeUserIds) {
    const sub = subByUser.get(uid);
    const auth = authById.get(uid);
    const uTx = txByUser.get(uid) ?? [];
    const spent = uTx
      .filter((t) => t.paymentStatus === "paid")
      .reduce((s, t) => s + t.totalAmountUsd, 0);
    const email = auth?.email || `${uid.slice(0, 8)}@anime.loxada.com`;
    const displayName =
      auth?.fullName ||
      (auth?.email ? auth.email.split("@")[0] : null) ||
      `Anime Subscriber ${uid.slice(0, 8)}`;
    customers.push({
      id: uid,
      name: displayName,
      email,
      primaryOrgSlug: "anime",
      accountType: sub?.plan || "subscriber",
      accountStatus: sub?.status === "cancelled" ? "suspended" : "active",
      totalOrders: uTx.length,
      totalSpentUsd: Number(spent.toFixed(2)),
      createdAt: auth?.createdAt || sub?.created_at || undefined,
      lastSignInAt: auth?.lastSignInAt || undefined,
      lastActivityAt:
        uTx[0]?.txDate ||
        auth?.lastSignInAt ||
        sub?.created_at ||
        auth?.createdAt ||
        now,
      rfmSegment:
        spent > 40 ? "Champions" : spent > 15 ? "Loyal" : "Potential",
    });
  }

  return {
    connected: true,
    titles,
    episodes,
    genres,
    products,
    engagementFacts,
    subscriptionFacts,
    transactions,
    customers,
    subscriptionsLiveAccessible,
    paymentRequestsLiveAccessible,
    favoritesLiveAccessible,
    qualityLogs,
  };
}

export async function writeAnimeTitleThroughProxy(
  supabaseUrl: string,
  apiKey: string,
  mode: "create" | "update",
  payload: {
    externalId?: string;
    title: string;
    slug: string;
    synopsis?: string | null;
    posterUrl?: string | null;
    bannerUrl?: string | null;
    releaseYear?: number | null;
    rating?: number | null;
    featured?: boolean;
    apiId?: string | null;
  },
): Promise<{ ok: boolean; status: number; error?: string; data?: unknown }> {
  const cleanBase = supabaseUrl.replace(/\/+$/, "");

  try {
    if (mode === "create") {
      const res = await fetch(`${cleanBase}/rest/v1/anime`, {
        method: "POST",
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          title: payload.title,
          slug: payload.slug,
          synopsis: payload.synopsis ?? "Managed via Loxada Superadmin",
          poster_url: payload.posterUrl ?? null,
          banner_url: payload.bannerUrl ?? null,
          release_year: payload.releaseYear ?? new Date().getUTCFullYear(),
          rating: payload.rating ?? 0,
          featured: payload.featured ?? false,
          api_id: payload.apiId ?? null,
        }),
      });
      if (!res.ok) {
        return { ok: false, status: res.status, error: await res.text() };
      }
      return { ok: true, status: res.status, data: await res.json() };
    }

    const res = await fetch(
      `${cleanBase}/rest/v1/anime?id=eq.${encodeURIComponent(payload.externalId || "")}`,
      {
        method: "PATCH",
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          title: payload.title,
          slug: payload.slug,
          ...(payload.synopsis !== undefined
            ? { synopsis: payload.synopsis }
            : {}),
          ...(payload.releaseYear !== undefined
            ? { release_year: payload.releaseYear }
            : {}),
          ...(payload.rating !== undefined ? { rating: payload.rating } : {}),
          ...(payload.featured !== undefined
            ? { featured: payload.featured }
            : {}),
        }),
      },
    );
    if (!res.ok) {
      return { ok: false, status: res.status, error: await res.text() };
    }
    return { ok: true, status: res.status, data: await res.json() };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}
