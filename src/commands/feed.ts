import { Command } from "commander";
import { logger } from "../logger";
import {
    fetchAllGroups,
    fetchFriendsTimeline,
    fetchGroupsTimeline,
    fetchUnreadFriendsTimeline
} from "../api";
import { getGlobalOpts, ensureCookiesInit, output, parseNumberOption } from "../utils/cliHelpers";

function extractStatuses(timeline: unknown): any[] {
    if (!timeline || typeof timeline !== "object") {
        return [];
    }

    const candidateCollections: unknown[] = [];
    const anyTimeline = timeline as any;

    if (Array.isArray(anyTimeline.statuses)) {
        candidateCollections.push(anyTimeline.statuses);
    }
    if (Array.isArray(anyTimeline.data)) {
        candidateCollections.push(anyTimeline.data);
    }
    if (
        anyTimeline.data &&
        typeof anyTimeline.data === "object" &&
        Array.isArray((anyTimeline.data as any).statuses)
    ) {
        candidateCollections.push((anyTimeline.data as any).statuses);
    }

    for (const collection of candidateCollections) {
        if (Array.isArray(collection) && collection.length && typeof collection[0] === "object") {
            return collection as any[];
        }
    }

    return [];
}

function logTimelineSummary(label: string, timeline: unknown): void {
    const statuses = extractStatuses(timeline);
    logger.info(`${label}: fetched ${statuses.length} statuses. Use --json for raw output.`);
    statuses.slice(0, 3).forEach((status, idx) => {
        const anyStatus = status as any;
        const id =
            anyStatus.id ??
            anyStatus.idstr ??
            anyStatus.mid ??
            anyStatus.mblogid ??
            "";
        const user = anyStatus.user?.screen_name ?? anyStatus.user?.name ?? "";
        const text = anyStatus.text_raw ?? anyStatus.text ?? "";
        const snippet = typeof text === "string" ? text.replace(/\s+/g, " ").slice(0, 80) : "";
        logger.info(
            `  #${idx + 1} ${String(id)}${user ? ` by ${user}` : ""}${snippet ? ` - ${snippet}` : ""}`
        );
    });
}

function logGroupsSummary(data: unknown): void {
    if (!data || typeof data !== "object") {
        logger.info("No groups data. Use --json for raw output.");
        return;
    }

    const anyData = data as any;
    const groups = anyData.groups ?? anyData;

    if (!Array.isArray(groups)) {
        logger.info("Unexpected groups format. Use --json for raw output.");
        return;
    }

    let totalCount = 0;
    for (const category of groups) {
        const title = category.title ?? "Unknown";
        const items = category.group ?? [];
        totalCount += items.length;
        logger.info(`\n${title} (${items.length} items):`);
        for (const item of items) {
            const gid = item.gid ?? "";
            const itemTitle = item.title ?? "Untitled";
            logger.info(`  - ${itemTitle} (gid: ${gid})`);
        }
    }
    logger.info(`\nTotal: ${groups.length} categories, ${totalCount} groups`);
}

export function registerFeedCommands(program: Command): void {
    const feedCmd = program
        .command("feed")
        .description("Feed operations (timeline, groups)")
        .action(async function (this: Command) {
            // Default action: show home timeline
            const globalOpts = getGlobalOpts(this);
            try {
                await ensureCookiesInit(globalOpts);
                const result = await fetchUnreadFriendsTimeline({
                    count: 25
                });

                if (globalOpts.json) {
                    output(result, globalOpts);
                } else {
                    logTimelineSummary("Home timeline", result);
                }
                process.exitCode = 0;
            } catch (err) {
                logger.error(`Failed to fetch home timeline: ${String(err)}`);
                process.exitCode = 1;
            }
        });

    // feed home
    feedCmd
        .command("home")
        .description("Fetch home/friends timeline")
        .option("-n, --count <n>", "Number of posts to fetch", "25")
        .option("--since <id>", "Fetch posts after this ID", "0")
        .option("--unread", "Only show unread posts")
        .action(async function (this: Command, opts: { count?: string; since?: string; unread?: boolean }) {
            const globalOpts = getGlobalOpts(this);

            try {
                await ensureCookiesInit(globalOpts);
                const count = parseNumberOption(opts.count, 25, "-n/--count");
                const sinceId = parseNumberOption(opts.since, 0, "--since");

                let result: unknown;
                let label: string;

                // Both use unread friends timeline - the regular one returns 404
                result = await fetchUnreadFriendsTimeline({
                    sinceId,
                    count
                });
                label = opts.unread ? "Unread timeline" : "Home timeline";

                if (globalOpts.json) {
                    output(result, globalOpts);
                } else {
                    logTimelineSummary(label, result);
                }
                process.exitCode = 0;
            } catch (err) {
                logger.error(`Failed to fetch timeline: ${String(err)}`);
                process.exitCode = 1;
            }
        });

    // feed list
    feedCmd
        .command("list")
        .description("List available groups and channels")
        .action(async function (this: Command) {
            const globalOpts = getGlobalOpts(this);

            try {
                await ensureCookiesInit(globalOpts);
                const result = await fetchAllGroups();

                if (globalOpts.json) {
                    output(result, globalOpts);
                } else {
                    logGroupsSummary(result);
                }
                process.exitCode = 0;
            } catch (err) {
                logger.error(`Failed to fetch groups: ${String(err)}`);
                process.exitCode = 1;
            }
        });

    // feed <group-id>
    feedCmd
        .command("group")
        .argument("<id>", "Group ID (use 'feed list' to see available IDs)")
        .description("Fetch timeline for a specific group")
        .option("-n, --count <n>", "Number of posts to fetch", "25")
        .option("--since <id>", "Fetch posts after this ID", "0")
        .action(async function (this: Command, groupId: string, opts: { count?: string; since?: string }) {
            const globalOpts = getGlobalOpts(this);

            try {
                await ensureCookiesInit(globalOpts);
                const count = parseNumberOption(opts.count, 25, "-n/--count");
                const sinceId = parseNumberOption(opts.since, 0, "--since");

                const result = await fetchGroupsTimeline({
                    listId: groupId,
                    sinceId,
                    count
                });

                if (globalOpts.json) {
                    output(result, globalOpts);
                } else {
                    logTimelineSummary("Group timeline", result);
                }
                process.exitCode = 0;
            } catch (err) {
                const errMsg = String(err);
                if (errMsg.includes("400") && errMsg.includes("列表不存在")) {
                    logger.error(`Group not found: '${groupId}' is not a valid custom group.`);
                    logger.error(`Hint: Only custom groups from '我的分组' work with this command.`);
                    logger.error(`      Run 'weibo feed list' to see available group IDs.`);
                } else {
                    logger.error(`Failed to fetch group timeline: ${errMsg}`);
                }
                process.exitCode = 1;
            }
        });
}
