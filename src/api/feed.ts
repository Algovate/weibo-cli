/**
 * Feed/Timeline Weibo API functions.
 */

import { resolveCookieHeaderAndXsrf, buildWeiboDefaultHeaders } from "./http";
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

/**
 * Fetch the friends/home timeline.
 */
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

/**
 * Fetch a group timeline.
 */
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
