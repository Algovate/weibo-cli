import { Command } from "commander";
import { DEFAULT_COOKIES_PATH } from "../config";
import { cookieManager } from "../api";

export interface GlobalOptions {
    cookies: string;
    json?: boolean;
    verbose?: boolean;
}

export function getGlobalOpts(cmd: Command): GlobalOptions {
    const opts = cmd.optsWithGlobals();
    return {
        cookies: opts.cookies ?? DEFAULT_COOKIES_PATH,
        json: opts.json ?? false,
        verbose: opts.verbose ?? false
    };
}

/**
 * Ensure CookieManager is initialized with cookies from the global option.
 * Call this at the start of each command that requires authentication.
 */
export async function ensureCookiesInit(globalOpts: GlobalOptions): Promise<void> {
    if (!cookieManager.isInitialized()) {
        await cookieManager.init(globalOpts.cookies);
    }
}

export function output(data: unknown, _globalOpts: GlobalOptions): void {
    console.log(JSON.stringify(data, null, 2));
}

