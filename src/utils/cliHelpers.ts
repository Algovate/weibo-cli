import { Command } from "commander";
import { DEFAULT_COOKIES_PATH } from "../config";
import { cookieManager } from "../api";
import { setLoggerVerbose } from "../logger";

export interface GlobalOptions {
    cookies: string;
    json?: boolean;
    verbose?: boolean;
}

export function getGlobalOpts(cmd: Command): GlobalOptions {
    const opts = cmd.optsWithGlobals();
    const verboseFlag = Boolean(opts.verbose ?? false) || Boolean(process.env.DEBUG);
    setLoggerVerbose(verboseFlag);

    return {
        cookies: opts.cookies ?? DEFAULT_COOKIES_PATH,
        json: opts.json ?? false,
        verbose: verboseFlag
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

export function parseNumberOption(
    rawValue: string | undefined,
    defaultValue: number,
    optionName: string
): number {
    if (rawValue === undefined) {
        return defaultValue;
    }

    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) {
        throw new Error(`Option ${optionName} must be a valid number (received "${rawValue}")`);
    }

    return parsed;
}
