import { Command } from "commander";
import { logger } from "../logger";
import {
    destroyStatusViaApi,
    showStatusViaApi,
    setLikeViaApi,
    cancelLikeViaApi,
    repostStatusViaApi,
    createCommentViaApi
} from "../api";
import { getGlobalOpts, ensureCookiesInit, output } from "../utils/cliHelpers";

export function registerStatusCommands(program: Command): void {
    const statusCmd = program
        .command("status")
        .description("Status operations (show, delete, like, unlike, repost, comment)");

    // status show <id>
    statusCmd
        .command("show")
        .description("Show a single Weibo status by mblogid or numeric id")
        .argument("<id>", "Weibo mblogid or numeric status id")
        .option("--locale <locale>", "Locale for server-side formatting", "en-US")
        .option("--no-longtext", "Do not request longText content")
        .action(async function (this: Command, id: string, opts: { locale?: string; longtext?: boolean }) {
            const globalOpts = getGlobalOpts(this);

            try {
                await ensureCookiesInit(globalOpts);
                const json = await showStatusViaApi({
                    id,
                    locale: opts.locale,
                    isGetLongText: opts.longtext !== false
                });

                if (globalOpts.json) {
                    output(json, globalOpts);
                } else {
                    const statusId = json.id ?? json.idstr ?? json.mid ?? json.mblogid ?? id;
                    const user = json.user;
                    const fullText = json.longText?.content ?? json.text_raw ?? json.text ?? "";
                    const snippet = typeof fullText === "string" ? fullText.slice(0, 120) : "";
                    logger.info(`Status: id=${String(statusId)}, user=${user?.screen_name ?? ""}, text=${snippet}`);
                    if (typeof fullText === "string") {
                        console.log(fullText);
                    } else {
                        logger.info("Use --json to inspect the full response payload.");
                    }
                }

                process.exitCode = 0;
            } catch (err) {
                logger.error(`Failed to show status: ${String(err)}`);
                process.exitCode = 1;
            }
        });

    // status delete <id>
    statusCmd
        .command("delete")
        .description("Delete a Weibo status by ID")
        .argument("<id>", "Weibo status ID to delete")
        .action(async function (this: Command, id: string) {
            const globalOpts = getGlobalOpts(this);

            try {
                await ensureCookiesInit(globalOpts);
                const json = await destroyStatusViaApi({
                    id
                });

                if (globalOpts.json) {
                    output(json, globalOpts);
                } else {
                    const destroyedId = (json as any).id ?? (json as any).idstr ?? (json as any).mid ?? id;
                    logger.info(`Post ${String(destroyedId)} destroyed successfully.`);
                    if ((json as any).text) {
                        const textSnippet = String((json as any).text).slice(0, 80);
                        logger.info(`Text snippet: ${textSnippet}`);
                    }
                }

                process.exitCode = 0;
            } catch (err) {
                logger.error(`Failed to destroy post: ${String(err)}`);
                process.exitCode = 1;
            }
        });

    // status like <id>
    statusCmd
        .command("like")
        .description("Like a Weibo status by ID")
        .argument("<id>", "Weibo status ID to like")
        .action(async function (this: Command, id: string) {
            const globalOpts = getGlobalOpts(this);

            try {
                await ensureCookiesInit(globalOpts);
                const json = await setLikeViaApi({
                    statusId: id
                });

                if (globalOpts.json) {
                    output(json, globalOpts);
                } else {
                    const liked = json.status?.liked ?? true;
                    const attitude = json.attitude ?? "like";
                    if (liked) {
                        logger.info(`Liked status ${id} successfully with attitude=${attitude}.`);
                    } else {
                        logger.info(`setLike call for status ${id} completed, but response did not indicate liked=true.`);
                    }
                }

                process.exitCode = 0;
            } catch (err) {
                logger.error(`Failed to like status: ${String(err)}`);
                process.exitCode = 1;
            }
        });

    // status unlike <id>
    statusCmd
        .command("unlike")
        .description("Unlike (cancel like) a Weibo status by ID")
        .argument("<id>", "Weibo status ID to unlike")
        .action(async function (this: Command, id: string) {
            const globalOpts = getGlobalOpts(this);

            try {
                await ensureCookiesInit(globalOpts);
                const json = await cancelLikeViaApi({
                    statusId: id
                });

                if (globalOpts.json) {
                    output(json, globalOpts);
                } else {
                    if (json.ok === 1 || json.result) {
                        logger.info(`Unliked status ${id} successfully.`);
                    } else {
                        logger.info(`cancelLike call for status ${id} completed.`);
                    }
                }

                process.exitCode = 0;
            } catch (err) {
                logger.error(`Failed to unlike status: ${String(err)}`);
                process.exitCode = 1;
            }
        });

    // status repost <id>
    statusCmd
        .command("repost")
        .description("Repost (retweet) a Weibo status")
        .argument("<id>", "Weibo status ID to repost")
        .option("-t, --text <text>", "Optional text to add when reposting")
        .action(async function (this: Command, id: string, opts: { text?: string }) {
            const globalOpts = getGlobalOpts(this);

            try {
                await ensureCookiesInit(globalOpts);
                const json = await repostStatusViaApi({
                    statusId: id,
                    comment: opts.text
                });

                if (globalOpts.json) {
                    output(json, globalOpts);
                } else {
                    const statuses = json.data?.statuses as { id?: string | number; idstr?: string; mid?: string | number; text?: string } | undefined;
                    const newId = statuses?.id ?? statuses?.idstr ?? statuses?.mid;
                    if (newId != null) {
                        const idStr = String(newId);
                        logger.info(`Repost created with id=${idStr}`);
                        if (statuses?.text) {
                            logger.info(`Repost text: ${statuses.text}`);
                        }
                        console.log(idStr);
                    } else {
                        logger.info("Repost succeeded but response did not include a new status id.");
                    }
                }

                process.exitCode = 0;
            } catch (err) {
                logger.error(`Failed to repost status: ${String(err)}`);
                process.exitCode = 1;
            }
        });

    // status comment <id> <text>
    statusCmd
        .command("comment")
        .description("Create a comment on a Weibo status")
        .argument("<id>", "Weibo status ID to comment on")
        .argument("<text>", "Comment text")
        .action(async function (this: Command, id: string, text: string) {
            const globalOpts = getGlobalOpts(this);

            try {
                if (!text || text.trim().length === 0) {
                    throw new Error("Comment text cannot be empty.");
                }

                await ensureCookiesInit(globalOpts);
                const json = await createCommentViaApi({
                    statusId: id,
                    comment: text
                });

                if (globalOpts.json) {
                    output(json, globalOpts);
                } else {
                    const data = json.data;
                    if (data) {
                        const commentId = data.id ?? data.rootid;
                        logger.info(`Comment created on status ${id}. commentId=${String(commentId ?? "")}, text=${data.text ?? ""}`);
                        if (commentId != null) {
                            console.log(String(commentId));
                        }
                    } else {
                        logger.info(`Comment created on status ${id}, but response data was empty.`);
                    }
                }

                process.exitCode = 0;
            } catch (err) {
                logger.error(`Failed to create comment: ${String(err)}`);
                process.exitCode = 1;
            }
        });
}
