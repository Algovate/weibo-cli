/**
 * Utility functions for Weibo API responses.
 */

import type { StatusIdFields } from "./types";

/**
 * Type guard to check if response has an ok field.
 */
export function hasOkField(obj: unknown): obj is { ok: number } {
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
