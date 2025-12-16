import { promises as fs } from "fs";
import path from "path";

interface Cookie {
  name: string;
  value: string;
  domain?: string;
  path?: string;
}

export interface WeiboApiPostOptions {
  text: string;
  cookiesPath: string;
}

export interface WeiboUnreadTimelineOptions {
  cookiesPath: string;
  listId?: string;
  refresh?: number;
  sinceId?: number;
  count?: number;
}

export interface WeiboFeedTimelineOptions {
  cookiesPath: string;
  listId?: string;
  refresh?: number;
  sinceId?: number;
  count?: number;
  /**
   * Optional fid for friends timeline; defaults to listId when omitted.
   */
  fid?: string;
  /**
   * Optional fast_refresh flag for group timelines.
   */
  fastRefresh?: boolean;
}

export interface WeiboDestroyOptions {
  id: string;
  cookiesPath: string;
}

export interface WeiboDestroyResponse {
  ok?: number;
  id?: string | number;
  idstr?: string;
  mid?: string | number;
  [key: string]: unknown;
}

export interface WeiboUserInfoResponse {
  ok?: number;
  data?: {
    id?: string | number;
    idstr?: string;
    screen_name?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface WeiboCreateCommentOptions {
  statusId: string;
  comment: string;
  cookiesPath: string;
}

export interface WeiboCreateCommentResponse {
  ok?: number;
  data?: {
    id?: string | number;
    rootid?: string | number;
    text?: string;
    status?: {
      id?: string | number;
      idstr?: string;
      mid?: string | number;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
  msg?: string;
  [key: string]: unknown;
}

export interface WeiboRepostOptions {
  statusId: string;
  comment?: string;
  cookiesPath: string;
}

export interface WeiboRepostResponse {
  ok?: number;
  data?: {
    statuses?: {
      id?: string | number;
      idstr?: string;
      mid?: string | number;
      text?: string;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
  msg?: string;
  [key: string]: unknown;
}

export interface WeiboSetLikeOptions {
  statusId: string;
  cookiesPath: string;
}

export interface WeiboSetLikeResponse {
  id?: string | number;
  idStr?: string;
  attitude?: string;
  attitude_type?: number;
  status?: {
    id?: string | number;
    idstr?: string;
    mid?: string | number;
    liked?: boolean;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface WeiboShowStatusOptions {
  id: string;
  cookiesPath: string;
  locale?: string;
  isGetLongText?: boolean;
}

export interface WeiboShowStatusResponse {
  ok?: number;
  id?: string | number;
  idstr?: string;
  mid?: string | number;
  mblogid?: string;
  text?: string;
  text_raw?: string;
  longText?: {
    content?: string;
    [key: string]: unknown;
  };
  user?: {
    id?: string | number;
    screen_name?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

interface CookieHeaderAndXsrf {
  cookieHeader: string;
  xsrfToken: string;
}

interface StatusIdFields {
  id?: string | number;
  idstr?: string;
  mid?: string | number;
}

/**
 * Type guard to check if response has an ok field.
 */
function hasOkField(obj: unknown): obj is { ok: number } {
  return typeof obj === "object" && obj !== null && "ok" in obj;
}

/**
 * Extract a canonical string ID from various response shapes.
 */
export function extractCanonicalId(
  primary?: StatusIdFields,
  fallback?: StatusIdFields
): string | undefined {
  const rawId =
    primary?.id ?? primary?.idstr ?? primary?.mid ??
    fallback?.id ?? fallback?.idstr ?? fallback?.mid;
  return rawId != null ? String(rawId) : undefined;
}

function buildCookieHeader(cookies: Cookie[]): { cookieHeader: string; xsrfToken?: string } {
  const parts: string[] = [];
  let xsrfToken: string | undefined;

  for (const c of cookies) {
    if (!c.name) continue;
    parts.push(`${c.name}=${c.value}`);
    if (c.name === "XSRF-TOKEN") {
      xsrfToken = c.value;
    }
  }

  return { cookieHeader: parts.join("; "), xsrfToken };
}

async function resolveCookieHeaderAndXsrf(cookiesPath: string): Promise<CookieHeaderAndXsrf> {
  const envCookieHeader = process.env.WEIBO_COOKIE;
  const envXsrfToken = process.env.WEIBO_XSRF_TOKEN;

  if (envCookieHeader && envXsrfToken) {
    return {
      cookieHeader: envCookieHeader,
      xsrfToken: envXsrfToken
    };
  }

  const absPath = path.resolve(cookiesPath);
  const raw = await fs.readFile(absPath, "utf-8");
  const cookies: Cookie[] = JSON.parse(raw);

  const built = buildCookieHeader(cookies);
  if (!built.xsrfToken) {
    throw new Error(
      "XSRF token not found in cookies file. Either set WEIBO_COOKIE/WEIBO_XSRF_TOKEN env vars or re-run auth and ensure you are fully logged in."
    );
  }

  return {
    cookieHeader: built.cookieHeader,
    xsrfToken: built.xsrfToken
  };
}

function buildWeiboDefaultHeaders(xsrfToken: string, cookieHeader: string): Record<string, string> {
  return {
    accept: "application/json, text/plain, */*",
    "x-xsrf-token": xsrfToken,
    "x-requested-with": "XMLHttpRequest",
    cookie: cookieHeader,
    origin: "https://weibo.com",
    referer: "https://weibo.com/",
    "client-version": "v2.47.140",
    "server-version": "v2025.12.16.1",
    "user-agent":
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36"
  };
}

export interface WeiboPostResponse {
  ok?: number;
  id?: string | number;
  idstr?: string;
  data?: {
    id?: string | number;
    idstr?: string;
    mid?: string | number;
    [key: string]: unknown;
  };
  canonicalId?: string;
  [key: string]: unknown;
}

export async function postStatusViaApi(
  options: WeiboApiPostOptions
): Promise<WeiboPostResponse> {
  const { cookieHeader, xsrfToken } = await resolveCookieHeaderAndXsrf(
    options.cookiesPath
  );

  const body = new URLSearchParams();
  body.set("content", options.text);
  body.set("visible", "0");
  body.set("share_id", "");
  body.set("vote", "");
  body.set("media", "");

  const headers = {
    ...buildWeiboDefaultHeaders(xsrfToken, cookieHeader),
    "content-type": "application/x-www-form-urlencoded"
  };

  const res = await fetch("https://weibo.com/ajax/statuses/update", {
    method: "POST",
    headers,
    body: body.toString()
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Weibo API failed: ${res.status} ${res.statusText} - ${text}`);
  }

  const json = (await res.json()) as WeiboPostResponse;

  if (json.ok !== undefined && json.ok !== 1) {
    const urlField = (json as WeiboPostResponse & { url?: string }).url;
    throw new Error(
      `Weibo API responded with ok=${json.ok}${urlField ? `, url=${urlField}` : ""}`
    );
  }

  const canonicalId = extractCanonicalId(json.data, json);
  if (canonicalId) {
    json.canonicalId = canonicalId;
  }

  return json;
}

export async function fetchUnreadFriendsTimeline(
  options: WeiboUnreadTimelineOptions
): Promise<unknown> {
  const { cookieHeader, xsrfToken } = await resolveCookieHeaderAndXsrf(
    options.cookiesPath
  );

  const url = new URL("https://weibo.com/ajax/feed/unreadfriendstimeline");
  url.searchParams.set("list_id", options.listId ?? "100013940878405");
  url.searchParams.set("refresh", String(options.refresh ?? 4));
  url.searchParams.set("since_id", String(options.sinceId ?? 0));
  url.searchParams.set("count", String(options.count ?? 15));

  const headers = buildWeiboDefaultHeaders(xsrfToken, cookieHeader);

  const res = await fetch(url.toString(), {
    method: "GET",
    headers
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Weibo unread timeline API failed: ${res.status} ${res.statusText} - ${text}`
    );
  }

  return res.json();
}

export async function fetchFriendsTimeline(
  options: WeiboFeedTimelineOptions
): Promise<unknown> {
  const { cookieHeader, xsrfToken } = await resolveCookieHeaderAndXsrf(
    options.cookiesPath
  );

  const listId = options.listId ?? "100013940878405";
  const refresh = options.refresh ?? 4;
  const sinceId = options.sinceId ?? 0;
  const count = options.count ?? 25;
  const fid = options.fid ?? listId;

  const url = new URL("https://weibo.com/ajax/statuses/friends/timeline");
  url.searchParams.set("list_id", listId);
  url.searchParams.set("refresh", String(refresh));
  url.searchParams.set("since_id", String(sinceId));
  url.searchParams.set("count", String(count));
  url.searchParams.set("fid", fid);

  const headers = buildWeiboDefaultHeaders(xsrfToken, cookieHeader);

  const res = await fetch(url.toString(), {
    method: "GET",
    headers
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Weibo friends timeline API failed: ${res.status} ${res.statusText} - ${text}`
    );
  }

  return res.json();
}

export async function fetchGroupsTimeline(
  options: WeiboFeedTimelineOptions
): Promise<unknown> {
  const { cookieHeader, xsrfToken } = await resolveCookieHeaderAndXsrf(
    options.cookiesPath
  );

  if (!options.listId) {
    throw new Error("Weibo groups timeline requires a listId option.");
  }

  const refresh = options.refresh ?? 4;
  const sinceId = options.sinceId ?? 0;
  const count = options.count ?? 25;
  const fastRefresh = options.fastRefresh ?? true;

  const url = new URL("https://weibo.com/ajax/feed/groupstimeline");
  url.searchParams.set("list_id", options.listId);
  url.searchParams.set("refresh", String(refresh));
  url.searchParams.set("since_id", String(sinceId));
  url.searchParams.set("count", String(count));
  url.searchParams.set("fast_refresh", fastRefresh ? "1" : "0");

  const headers = buildWeiboDefaultHeaders(xsrfToken, cookieHeader);

  const res = await fetch(url.toString(), {
    method: "GET",
    headers
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Weibo groups timeline API failed: ${res.status} ${res.statusText} - ${text}`
    );
  }

  return res.json();
}

export async function fetchUserPopcard(options: {
  cookiesPath: string;
  userId: string;
}): Promise<WeiboUserInfoResponse> {
  const { cookieHeader, xsrfToken } = await resolveCookieHeaderAndXsrf(
    options.cookiesPath
  );

  const url = new URL("https://weibo.com/ajax/user/popcard/get");
  url.searchParams.set("id", options.userId);

  const headers = buildWeiboDefaultHeaders(xsrfToken, cookieHeader);

  const res = await fetch(url.toString(), {
    method: "GET",
    headers
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Weibo user popcard API failed: ${res.status} ${res.statusText} - ${text}`
    );
  }

  const json = (await res.json()) as WeiboUserInfoResponse;

  if (json && typeof json === "object" && "ok" in json && json.ok !== 1) {
    throw new Error(
      `Weibo user popcard API responded with ok=${json.ok}`
    );
  }

  return json;
}

export async function destroyStatusViaApi(
  options: WeiboDestroyOptions
): Promise<WeiboDestroyResponse> {
  const { cookieHeader, xsrfToken } = await resolveCookieHeaderAndXsrf(
    options.cookiesPath
  );

  const headers = {
    ...buildWeiboDefaultHeaders(xsrfToken, cookieHeader),
    "content-type": "application/json"
  };

  const res = await fetch("https://weibo.com/ajax/statuses/destroy", {
    method: "POST",
    headers,
    body: JSON.stringify({ id: options.id })
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Weibo destroy API failed: ${res.status} ${res.statusText} - ${text}`
    );
  }

  const json = (await res.json()) as WeiboDestroyResponse;

  if (json && typeof json === "object" && "ok" in json && json.ok !== 1) {
    throw new Error(
      `Weibo destroy API responded with ok=${json.ok}`
    );
  }

  return json;
}

export async function createCommentViaApi(
  options: WeiboCreateCommentOptions
): Promise<WeiboCreateCommentResponse> {
  const { cookieHeader, xsrfToken } = await resolveCookieHeaderAndXsrf(
    options.cookiesPath
  );

  const body = new URLSearchParams();
  body.set("id", options.statusId);
  body.set("comment", options.comment);
  body.set("pic_id", "");
  body.set("is_repost", "0");
  body.set("comment_ori", "0");
  body.set("is_comment", "0");

  const headers = {
    ...buildWeiboDefaultHeaders(xsrfToken, cookieHeader),
    "content-type": "application/x-www-form-urlencoded"
  };

  const res = await fetch("https://weibo.com/ajax/comments/create", {
    method: "POST",
    headers,
    body: body.toString()
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Weibo create comment API failed: ${res.status} ${res.statusText} - ${text}`
    );
  }

  const json = (await res.json()) as WeiboCreateCommentResponse;

  if (json && typeof json === "object" && "ok" in json && json.ok !== 1) {
    throw new Error(
      `Weibo create comment API responded with ok=${json.ok}${json.msg ? `, msg=${json.msg}` : ""
      }`
    );
  }

  return json;
}

export async function repostStatusViaApi(
  options: WeiboRepostOptions
): Promise<WeiboRepostResponse> {
  const { cookieHeader, xsrfToken } = await resolveCookieHeaderAndXsrf(
    options.cookiesPath
  );

  const body = new URLSearchParams();
  body.set("id", options.statusId);
  body.set("comment", options.comment ?? "");
  body.set("pic_id", "");
  body.set("is_repost", "0");
  body.set("comment_ori", "0");
  body.set("is_comment", "0");
  body.set("visible", "0");
  body.set("share_id", "");

  const headers = {
    ...buildWeiboDefaultHeaders(xsrfToken, cookieHeader),
    "content-type": "application/x-www-form-urlencoded"
  };

  const res = await fetch("https://weibo.com/ajax/statuses/normal_repost", {
    method: "POST",
    headers,
    body: body.toString()
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Weibo repost API failed: ${res.status} ${res.statusText} - ${text}`
    );
  }

  const json = (await res.json()) as WeiboRepostResponse;

  if (json && typeof json === "object" && "ok" in json && json.ok !== 1) {
    throw new Error(
      `Weibo repost API responded with ok=${json.ok}${json.msg ? `, msg=${json.msg}` : ""
      }`
    );
  }

  return json;
}

export async function setLikeViaApi(
  options: WeiboSetLikeOptions
): Promise<WeiboSetLikeResponse> {
  const { cookieHeader, xsrfToken } = await resolveCookieHeaderAndXsrf(
    options.cookiesPath
  );

  const headers = {
    ...buildWeiboDefaultHeaders(xsrfToken, cookieHeader),
    "content-type": "application/json"
  };

  const res = await fetch("https://weibo.com/ajax/statuses/setLike", {
    method: "POST",
    headers,
    body: JSON.stringify({ id: options.statusId })
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Weibo setLike API failed: ${res.status} ${res.statusText} - ${text}`
    );
  }

  const json = (await res.json()) as WeiboSetLikeResponse;

  return json;
}

export async function showStatusViaApi(
  options: WeiboShowStatusOptions
): Promise<WeiboShowStatusResponse> {
  const { cookieHeader, xsrfToken } = await resolveCookieHeaderAndXsrf(
    options.cookiesPath
  );

  const url = new URL("https://weibo.com/ajax/statuses/show");
  url.searchParams.set("id", options.id);
  url.searchParams.set("locale", options.locale ?? "en-US");
  url.searchParams.set(
    "isGetLongText",
    (options.isGetLongText ?? true) ? "true" : "false"
  );

  const headers = buildWeiboDefaultHeaders(xsrfToken, cookieHeader);

  const res = await fetch(url.toString(), {
    method: "GET",
    headers
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Weibo show API failed: ${res.status} ${res.statusText} - ${text}`
    );
  }

  const json = (await res.json()) as WeiboShowStatusResponse;

  if (json && typeof json === "object" && "ok" in json && json.ok !== 1) {
    throw new Error(
      `Weibo show API responded with ok=${json.ok}`
    );
  }

  return json;
}

export interface TimelineCheckResult {
  found: boolean;
  status?: unknown;
}

export function findStatusInTimelineById(
  timelineJson: any,
  id: string
): TimelineCheckResult {
  if (!timelineJson || typeof timelineJson !== "object") {
    return { found: false };
  }

  const candidateCollections: unknown[] = [];

  if (Array.isArray((timelineJson as any).statuses)) {
    candidateCollections.push((timelineJson as any).statuses);
  }
  if (Array.isArray((timelineJson as any).data)) {
    candidateCollections.push((timelineJson as any).data);
  }
  if (
    timelineJson.data &&
    typeof timelineJson.data === "object" &&
    Array.isArray((timelineJson.data as any).statuses)
  ) {
    candidateCollections.push((timelineJson.data as any).statuses);
  }

  for (const collection of candidateCollections) {
    const arr = collection as any[];
    for (const status of arr) {
      if (!status || typeof status !== "object") continue;
      const statusId = (status as any).id ?? (status as any).idstr;
      if (statusId && String(statusId) === id) {
        return { found: true, status };
      }
    }
  }

  return { found: false };
}

