/**
 * Status-related Weibo API functions.
 */

import { buildWeiboDefaultHeaders } from "./http";
import { cookieManager } from "./cookieManager";
import { extractCanonicalId } from "./utils";
import type {
    WeiboApiPostOptions,
    WeiboPostResponse,
    WeiboDestroyOptions,
    WeiboDestroyResponse,
    WeiboShowStatusOptions,
    WeiboShowStatusResponse,
    WeiboSetLikeOptions,
    WeiboSetLikeResponse,
    WeiboRepostOptions,
    WeiboRepostResponse
} from "./types";

/**
 * Post a new status via the Weibo API.
 */
export async function postStatusViaApi(
    options: WeiboApiPostOptions
): Promise<WeiboPostResponse> {
    const { cookieHeader, xsrfToken } = cookieManager.getCredentials();

    const body = new URLSearchParams();
    body.set("content", options.text);
    body.set("visible", "0");
    body.set("share_id", "");
    body.set("vote", "");
    body.set("media", "");

    if (options.picId) {
        body.set("pic_id", options.picId);
    }

    if (options.media) {
        body.set("media", JSON.stringify(options.media));
    }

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

/**
 * Delete a status via the Weibo API.
 */
export async function destroyStatusViaApi(
    options: WeiboDestroyOptions
): Promise<WeiboDestroyResponse> {
    const { cookieHeader, xsrfToken } = cookieManager.getCredentials();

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

/**
 * Show a status via the Weibo API.
 */
export async function showStatusViaApi(
    options: WeiboShowStatusOptions
): Promise<WeiboShowStatusResponse> {
    const { cookieHeader, xsrfToken } = cookieManager.getCredentials();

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

/**
 * Internal helper for like/unlike actions.
 */
async function likeActionViaApi(
    options: WeiboSetLikeOptions,
    action: "setLike" | "cancelLike"
): Promise<WeiboSetLikeResponse> {
    const { cookieHeader, xsrfToken } = cookieManager.getCredentials();

    const headers = {
        ...buildWeiboDefaultHeaders(xsrfToken, cookieHeader),
        "content-type": "application/json"
    };

    const url = `https://weibo.com/ajax/statuses/${action}`;
    const res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({ id: options.statusId })
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(
            `Weibo ${action} API failed: ${res.status} ${res.statusText} - ${text}`
        );
    }

    const json = (await res.json()) as WeiboSetLikeResponse & {
        ok?: number;
        result?: boolean;
        msg?: string;
        message?: string;
    };

    if (json.ok !== undefined && json.ok !== 1) {
        throw new Error(`Weibo ${action} API responded with ok=${json.ok}${json.msg ? `, msg=${json.msg}` : ""}`);
    }

    if (json.result === false) {
        throw new Error(
            `Weibo ${action} API responded with result=false${json.msg ? `, msg=${json.msg}` : ""}`
        );
    }

    return json;
}

/**
 * Like a status via the Weibo API.
 */
export async function setLikeViaApi(
    options: WeiboSetLikeOptions
): Promise<WeiboSetLikeResponse> {
    return likeActionViaApi(options, "setLike");
}

/**
 * Cancel like (unlike) a status via the Weibo API.
 */
export async function cancelLikeViaApi(
    options: WeiboSetLikeOptions
): Promise<WeiboSetLikeResponse> {
    return likeActionViaApi(options, "cancelLike");
}

/**
 * Repost a status via the Weibo API.
 */
export async function repostStatusViaApi(
    options: WeiboRepostOptions
): Promise<WeiboRepostResponse> {
    const { cookieHeader, xsrfToken } = cookieManager.getCredentials();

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
