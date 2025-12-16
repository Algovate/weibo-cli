/**
 * Comment-related Weibo API functions.
 */

import { resolveCookieHeaderAndXsrf, buildWeiboDefaultHeaders } from "./http";
import type {
    WeiboCreateCommentOptions,
    WeiboCreateCommentResponse
} from "./types";

/**
 * Create a comment on a status via the Weibo API.
 */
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
