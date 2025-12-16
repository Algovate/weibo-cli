/**
 * User-related Weibo API functions.
 */

import { resolveCookieHeaderAndXsrf, buildWeiboDefaultHeaders } from "./http";
import type { WeiboUserInfoResponse } from "./types";

/**
 * Fetch user popcard/info via the Weibo API.
 */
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
