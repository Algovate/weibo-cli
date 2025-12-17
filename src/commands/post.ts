import { Command } from "commander";
import { promises as fs } from "fs";
import path from "path";
import { DEFAULT_HEADLESS } from "../config";
import { logger } from "../logger";
import { WeiboPublisher } from "../weiboPublisher";
import type { PostOptions } from "../types";
import { getGlobalOpts, ensureCookiesInit } from "../utils/cliHelpers";

export function registerPostCommand(program: Command): void {
    program
        .command("post")
        .description("Publish a new Weibo post")
        .argument("<text>", "Text content of the post")
        .option("-i, --image <path...>", "One or more image file paths to attach")
        .option("-v, --video <path>", "Video file path to attach")
        .option("-H, --headless", "Run browser in headless mode", DEFAULT_HEADLESS)
        .action(async function (this: Command, text: string, opts: { image?: string[]; video?: string; headless?: boolean }) {
            const globalOpts = getGlobalOpts(this);
            let publisher: WeiboPublisher | undefined;

            try {
                if (!text || text.trim().length === 0) {
                    throw new Error("Post text cannot be empty.");
                }

                await ensureCookiesInit(globalOpts);
                publisher = new WeiboPublisher();

                const imagePaths = opts.image ?? [];
                for (const img of imagePaths) {
                    const absPath = path.resolve(img);
                    try {
                        const stat = await fs.stat(absPath);
                        if (!stat.isFile()) {
                            throw new Error(`Image path is not a file: ${absPath}`);
                        }
                    } catch {
                        throw new Error(`Image file does not exist or is not accessible: ${absPath}`);
                    }
                }

                if (opts.video) {
                    const absPath = path.resolve(opts.video);
                    try {
                        const stat = await fs.stat(absPath);
                        if (!stat.isFile()) {
                            throw new Error(`Video path is not a file: ${absPath}`);
                        }
                    } catch {
                        throw new Error(`Video file does not exist or is not accessible: ${absPath}`);
                    }
                }

                const options: PostOptions = {
                    text,
                    imagePaths,
                    videoPath: opts.video,
                    headless: opts.headless ?? DEFAULT_HEADLESS
                };

                const result = await publisher.publishPost(options);

                if (globalOpts.json) {
                    console.log(JSON.stringify(result.raw, null, 2));
                } else if (result.id) {
                    logger.info(`Post published with id=${result.id}`);
                    console.log(result.id);
                } else {
                    logger.info("Post published but response did not include an id field.");
                }

                await publisher.close();
                process.exitCode = 0;
            } catch (err) {
                logger.error(`Failed to publish post: ${String(err)}`);
                if (publisher) {
                    await publisher.close();
                }
                process.exitCode = 1;
            }
        });
}
