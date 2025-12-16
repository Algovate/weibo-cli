import { Command } from "commander";
import { logger } from "../logger";
import { WeiboPublisher } from "../weiboPublisher";
import type { AuthOptions } from "../types";
import { getGlobalOpts } from "../utils/cliHelpers";

export function registerLoginCommand(program: Command): void {
    program
        .command("login")
        .description("Open a browser for manual Weibo login and save authenticated cookies")
        .option("-H, --headless", "Run browser in headless mode", false)
        .action(async function (this: Command, opts: { headless?: boolean }) {
            const globalOpts = getGlobalOpts(this);
            const publisher = new WeiboPublisher();
            const options: AuthOptions = {
                cookiesPath: globalOpts.cookies,
                headless: opts.headless ?? false
            };

            try {
                await publisher.openForAuth(options);

                await new Promise<void>((resolve) => {
                    process.stdin.setEncoding("utf-8");
                    logger.info(
                        "Press Enter here after you have successfully logged into Weibo in the browser..."
                    );
                    process.stdin.once("data", () => resolve());
                });

                await publisher.saveCookies(options.cookiesPath);
                await publisher.close();
                logger.info(`Cookies saved to ${options.cookiesPath}`);
                process.exitCode = 0;
            } catch (err) {
                logger.error(`Authentication flow failed: ${String(err)}`);
                await publisher.close();
                process.exitCode = 1;
            }
        });
}
