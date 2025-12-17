import { Command } from "commander";
import { DEFAULT_LIST_ID } from "../config";
import { logger } from "../logger";
import {
    fetchFriendsTimeline,
    fetchGroupsTimeline,
    fetchUnreadFriendsTimeline
} from "../api";
import { getGlobalOpts, ensureCookiesInit, output } from "../utils/cliHelpers";

export function registerFeedCommands(program: Command): void {
    const feedCmd = program
        .command("feed")
        .description("Feed operations (home, group, unreads)");

    // feed home
    feedCmd
        .command("home")
        .description("Fetch friends/home timeline")
        .option("--list-id <id>", "Friends list_id to query", DEFAULT_LIST_ID)
        .option("--fid <id>", "Optional fid (defaults to list-id)")
        .option("--refresh <n>", "Refresh parameter", "4")
        .option("--since-id <id>", "since_id parameter", "0")
        .option("--count <n>", "Number of statuses to fetch", "25")
        .action(async function (this: Command, opts: { listId?: string; fid?: string; refresh?: string; sinceId?: string; count?: string }) {
            const globalOpts = getGlobalOpts(this);

            try {
                await ensureCookiesInit(globalOpts);
                const listId = opts.listId ?? DEFAULT_LIST_ID;
                const fid = opts.fid ?? listId;

                const result = await fetchFriendsTimeline({
                    listId,
                    fid,
                    refresh: Number(opts.refresh ?? "4"),
                    sinceId: Number(opts.sinceId ?? "0"),
                    count: Number(opts.count ?? "25")
                });

                output(result, globalOpts);
                process.exitCode = 0;
            } catch (err) {
                logger.error(`Failed to fetch friends timeline: ${String(err)}`);
                process.exitCode = 1;
            }
        });

    // feed group <id>
    feedCmd
        .command("group")
        .description("Fetch a custom group timeline")
        .argument("<list-id>", "Group list_id to query")
        .option("--refresh <n>", "Refresh parameter", "4")
        .option("--since-id <id>", "since_id parameter", "0")
        .option("--count <n>", "Number of statuses to fetch", "25")
        .option("--fast-refresh <0|1>", "fast_refresh flag", "1")
        .action(async function (this: Command, listId: string, opts: { refresh?: string; sinceId?: string; count?: string; fastRefresh?: string }) {
            const globalOpts = getGlobalOpts(this);

            try {
                await ensureCookiesInit(globalOpts);
                const fastRefresh = opts.fastRefresh !== undefined ? Boolean(Number(opts.fastRefresh)) : true;

                const result = await fetchGroupsTimeline({
                    listId,
                    refresh: Number(opts.refresh ?? "4"),
                    sinceId: Number(opts.sinceId ?? "0"),
                    count: Number(opts.count ?? "25"),
                    fastRefresh
                });

                output(result, globalOpts);
                process.exitCode = 0;
            } catch (err) {
                logger.error(`Failed to fetch group timeline: ${String(err)}`);
                process.exitCode = 1;
            }
        });

    // feed unreads
    feedCmd
        .command("unreads")
        .description("Fetch unread home/friends timeline")
        .option("--list-id <id>", "Weibo list_id to query", DEFAULT_LIST_ID)
        .option("--refresh <n>", "Refresh parameter", "4")
        .option("--since-id <id>", "since_id parameter", "0")
        .option("--count <n>", "Number of statuses to fetch", "15")
        .action(async function (this: Command, opts: { listId?: string; refresh?: string; sinceId?: string; count?: string }) {
            const globalOpts = getGlobalOpts(this);

            try {
                await ensureCookiesInit(globalOpts);
                const result = await fetchUnreadFriendsTimeline({
                    listId: opts.listId,
                    refresh: Number(opts.refresh ?? "4"),
                    sinceId: Number(opts.sinceId ?? "0"),
                    count: Number(opts.count ?? "15")
                });

                output(result, globalOpts);
                process.exitCode = 0;
            } catch (err) {
                logger.error(`Failed to fetch unread friends timeline: ${String(err)}`);
                process.exitCode = 1;
            }
        });
}
