/**
 * Feed/Timeline Weibo API functions.
 */

import { buildWeiboDefaultHeaders } from "./http";
import { cookieManager } from "./cookieManager";
import { DEFAULT_LIST_ID } from "../config";
import type {
    WeiboUnreadTimelineOptions,
    WeiboFeedTimelineOptions,
    TimelineCheckResult
} from "./types";

/**
 * Fetch the unread friends timeline.
 */
export async function fetchUnreadFriendsTimeline(
    options: WeiboUnreadTimelineOptions
): Promise<unknown> {
    const refresh = options.refresh ?? 4;
    const sinceId = options.sinceId ?? 0;
    const count = options.count ?? 15;
    const userProvidedListId = options.listId !== undefined;

    const attempts: (string | undefined)[] = [];
    const seen = new Set<string>();
    const addAttempt = (value: string | undefined) => {
        const key = value ?? "undefined";
        if (seen.has(key)) {
            return;
        }
        seen.add(key);
        attempts.push(value);
    };

    if (userProvidedListId) {
        addAttempt(options.listId);
    } else {
        addAttempt(DEFAULT_LIST_ID);
        addAttempt(undefined);
    }

    let lastError: Error | undefined;
    for (const listId of attempts) {
        try {
            return await requestUnreadFriendsTimeline({
                listId,
                refresh,
                sinceId,
                count
            });
        } catch (err) {
            lastError = err as Error;
            const status = (err as any)?.status;
            if (
                status !== 404 ||
                userProvidedListId ||
                listId === undefined
            ) {
                throw err;
            }
        }
    }

    throw lastError ?? new Error("Failed to fetch unread timeline.");
}

/**
 * Fetch the friends/home timeline.
 */
export async function fetchFriendsTimeline(
    options: WeiboFeedTimelineOptions
): Promise<unknown> {
    const refresh = options.refresh ?? 4;
    const sinceId = options.sinceId ?? 0;
    const count = options.count ?? 25;
    const userProvidedIds = options.listId !== undefined || options.fid !== undefined;

    type Attempt = { listId?: string; fid?: string };
    const attempts: Attempt[] = [];
    const seen = new Set<string>();
    const addAttempt = (attempt: Attempt) => {
        const key = `${attempt.listId ?? "undefined"}|${attempt.fid ?? "undefined"}`;
        if (seen.has(key)) {
            return;
        }
        seen.add(key);
        attempts.push(attempt);
    };

    if (userProvidedIds) {
        addAttempt({
            listId: options.listId,
            fid: options.fid ?? options.listId
        });
    } else {
        addAttempt({
            listId: DEFAULT_LIST_ID,
            fid: DEFAULT_LIST_ID
        });
        addAttempt({});
    }

    let lastError: Error | undefined;
    for (const attempt of attempts) {
        try {
            return await requestFriendsTimeline({
                listId: attempt.listId,
                fid: attempt.fid,
                refresh,
                sinceId,
                count
            });
        } catch (err) {
            lastError = err as Error;
            const status = (err as any)?.status;
            if (
                status !== 404 ||
                userProvidedIds ||
                attempt.listId === undefined
            ) {
                throw err;
            }
        }
    }

    throw lastError ?? new Error("Failed to fetch friends timeline.");
}

interface FriendsTimelineRequest {
    listId?: string;
    fid?: string;
    refresh: number;
    sinceId: number;
    count: number;
}

interface UnreadTimelineRequest {
    listId?: string;
    refresh: number;
    sinceId: number;
    count: number;
}

async function requestFriendsTimeline(params: FriendsTimelineRequest): Promise<unknown> {
    const url = new URL("https://weibo.com/ajax/statuses/friends/timeline");
    url.searchParams.set("refresh", String(params.refresh));
    url.searchParams.set("since_id", String(params.sinceId));
    url.searchParams.set("count", String(params.count));

    if (params.listId) {
        url.searchParams.set("list_id", params.listId);
    }
    if (params.fid) {
        url.searchParams.set("fid", params.fid);
    }

    return performTimelineRequest(url, "friends timeline");
}

async function requestUnreadFriendsTimeline(params: UnreadTimelineRequest): Promise<unknown> {
    const url = new URL("https://weibo.com/ajax/feed/unreadfriendstimeline");
    url.searchParams.set("refresh", String(params.refresh));
    url.searchParams.set("since_id", String(params.sinceId));
    url.searchParams.set("count", String(params.count));

    if (params.listId) {
        url.searchParams.set("list_id", params.listId);
    }

    return performTimelineRequest(url, "unread timeline");
}

async function performTimelineRequest(url: URL, label: string): Promise<unknown> {
    const { cookieHeader, xsrfToken } = cookieManager.getCredentials();
    const headers = buildWeiboDefaultHeaders(xsrfToken, cookieHeader);

    const res = await fetch(url.toString(), {
        method: "GET",
        headers
    });

    if (!res.ok) {
        const text = await res.text();
        const error: Error & { status?: number; body?: string } = new Error(
            `Weibo ${label} API failed: ${res.status} ${res.statusText} - ${text}`
        );
        error.status = res.status;
        error.body = text;
        throw error;
    }

    return res.json();
}

/**
 * Fetch all user groups/subscriptions.
 */
export async function fetchAllGroups(): Promise<unknown> {
    const { cookieHeader, xsrfToken } = cookieManager.getCredentials();
    const headers = buildWeiboDefaultHeaders(xsrfToken, cookieHeader);

    const url = "https://weibo.com/ajax/feed/allGroups";

    const res = await fetch(url, {
        method: "GET",
        headers
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(
            `Weibo allGroups API failed: ${res.status} ${res.statusText} - ${text}`
        );
    }

    return res.json();
}

/**
 * Fetch a group timeline.
 */
export async function fetchGroupsTimeline(
    options: WeiboFeedTimelineOptions
): Promise<unknown> {
    const { cookieHeader, xsrfToken } = cookieManager.getCredentials();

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

/**
 * Find a status in a timeline response by ID.
 */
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
