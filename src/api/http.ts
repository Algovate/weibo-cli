/**
 * HTTP utilities for Weibo API requests.
 * Handles cookie parsing, header construction, and XSRF token management.
 */

import { promises as fs } from "fs";
import path from "path";
import type { Cookie, CookieHeaderAndXsrf } from "./types";

/**
 * Default User-Agent string for Weibo API requests.
 */
export const USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";

/**
 * Build a cookie header string from an array of cookies.
 * Also extracts the XSRF token if present.
 */
export function buildCookieHeader(cookies: Cookie[]): { cookieHeader: string; xsrfToken?: string } {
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

/**
 * Resolve cookie header and XSRF token from environment variables or a cookies file.
 */
export async function resolveCookieHeaderAndXsrf(cookiesPath: string): Promise<CookieHeaderAndXsrf> {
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

/**
 * Build default headers for Weibo API requests.
 */
export function buildWeiboDefaultHeaders(xsrfToken: string, cookieHeader: string): Record<string, string> {
    return {
        accept: "application/json, text/plain, */*",
        "x-xsrf-token": xsrfToken,
        "x-requested-with": "XMLHttpRequest",
        cookie: cookieHeader,
        origin: "https://weibo.com",
        referer: "https://weibo.com/",
        "client-version": "v2.47.140",
        "server-version": "v2025.12.16.1",
        "user-agent": USER_AGENT
    };
}

/**
 * Build browser fingerprint headers for cross-origin requests.
 * These headers help match browser behavior for CORS requests.
 */
export function buildBrowserFingerprintHeaders(): Record<string, string> {
    return {
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
        "sec-ch-ua": '"Chromium";v="142", "Google Chrome";v="142", "Not_A Brand";v="99"',
        "sec-ch-ua-mobile": "?0",
        "sec-ch-ua-platform": '"macOS"'
    };
}
