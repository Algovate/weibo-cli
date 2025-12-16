import { Command } from "commander";
import { DEFAULT_COOKIES_PATH } from "../config";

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

export function output(data: unknown, _globalOpts: GlobalOptions): void {
    console.log(JSON.stringify(data, null, 2));
}
