/**
 * Centralized cookie management for Weibo API requests.
 * Provides a singleton that loads cookies once and caches credentials.
 */

import { promises as fs } from "fs";
import path from "path";
import type { Cookie, CookieHeaderAndXsrf } from "./types";

/**
 * CookieManager handles loading, caching, and providing cookie credentials.
 */
export class CookieManager {
    private cookieHeader?: string;
    private xsrfToken?: string;
    private cookies?: Cookie[];
    private initialized = false;

    /**
     * Initialize the manager from a cookies file or environment variables.
     */
    async init(cookiesPath: string): Promise<void> {
        // Check environment variables first
        const envCookieHeader = process.env.WEIBO_COOKIE;
        const envXsrfToken = process.env.WEIBO_XSRF_TOKEN;

        if (envCookieHeader && envXsrfToken) {
            this.cookieHeader = envCookieHeader;
            this.xsrfToken = envXsrfToken;
            this.cookies = [];
            this.initialized = true;
            return;
        }

        // Load from file
        const absPath = path.resolve(cookiesPath);
        const raw = await fs.readFile(absPath, "utf-8");
        this.cookies = JSON.parse(raw) as Cookie[];

        // Build cookie header and extract XSRF token
        const parts: string[] = [];
        for (const c of this.cookies) {
            if (!c.name) continue;
            parts.push(`${c.name}=${c.value}`);
            if (c.name === "XSRF-TOKEN") {
                this.xsrfToken = c.value;
            }
        }
        this.cookieHeader = parts.join("; ");

        if (!this.xsrfToken) {
            throw new Error(
                "XSRF token not found in cookies file. Set WEIBO_COOKIE/WEIBO_XSRF_TOKEN env vars or re-run login."
            );
        }

        this.initialized = true;
    }

    /**
     * Check if manager is initialized.
     */
    isInitialized(): boolean {
        return this.initialized;
    }

    /**
     * Get the cookie header string.
     */
    getCookieHeader(): string {
        this.ensureInitialized();
        return this.cookieHeader!;
    }

    /**
     * Get the XSRF token.
     */
    getXsrfToken(): string {
        this.ensureInitialized();
        return this.xsrfToken!;
    }

    /**
     * Get the raw cookies array.
     */
    getCookies(): Cookie[] {
        this.ensureInitialized();
        return this.cookies!;
    }

    /**
     * Get cookie strings in "name=value" format (for uploadVideo compatibility).
     */
    getCookieStrings(): string[] {
        this.ensureInitialized();
        return this.cookies!.map(c => `${c.name}=${c.value}`);
    }

    /**
     * Get credentials in the format expected by existing code.
     */
    getCredentials(): CookieHeaderAndXsrf {
        this.ensureInitialized();
        return {
            cookieHeader: this.cookieHeader!,
            xsrfToken: this.xsrfToken!
        };
    }

    private ensureInitialized(): void {
        if (!this.initialized) {
            throw new Error("CookieManager not initialized. Call init() first.");
        }
    }
}

/**
 * Global singleton instance.
 */
export const cookieManager = new CookieManager();
