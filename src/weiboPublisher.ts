import { promises as fs } from "fs";
import path from "path";
import { Browser, BrowserContext, Page } from "@playwright/test";
import { launchBrowser } from "./browser";
import { BASE_URL, DEFAULT_TIMEOUT_MS } from "./config";
import { logger } from "./logger";
import type { AuthOptions, PostOptions } from "./types";
import { postStatusViaApi, extractCanonicalId, WeiboPostResponse } from "./weiboApi";

export class WeiboPublisher {
  private browser?: Browser;
  private context?: BrowserContext;
  private page?: Page;

  async openForAuth(options: AuthOptions): Promise<void> {
    const cookiesPath = path.resolve(options.cookiesPath);

    logger.info(
      `Launching browser for manual login. Cookies will be saved to: ${cookiesPath}`
    );

    const { browser, context } = await launchBrowser({
      headless: options.headless ?? false
    });

    this.browser = browser;
    this.context = context;
    const page = await context.newPage();
    this.page = page;

    await page.goto(BASE_URL, { waitUntil: "load", timeout: DEFAULT_TIMEOUT_MS });

    logger.info(
      "Please complete the login flow in the opened browser window.\n" +
      "When you are finished and can see your feed/home timeline, return to the terminal and press Enter."
    );
  }

  async saveCookies(cookiesPath: string): Promise<void> {
    if (!this.context) {
      throw new Error("Browser context not initialized; call openForAuth() first.");
    }

    const cookies = await this.context.cookies();
    const absPath = path.resolve(cookiesPath);
    await fs.writeFile(absPath, JSON.stringify(cookies, null, 2), "utf-8");
    logger.info(`Saved ${cookies.length} cookies to ${absPath}`);
  }

  async publishPost(options: PostOptions): Promise<{ id?: string; raw: WeiboPostResponse }> {
    if (options.imagePaths && options.imagePaths.length > 0) {
      throw new Error(
        "Image uploads are not yet supported via the direct API path. Please post text-only for now."
      );
    }

    logger.info("Posting via Weibo AJAX API (no browser automation)...");
    const response = await postStatusViaApi({
      text: options.text,
      cookiesPath: options.cookiesPath
    });

    const id = response.canonicalId ?? extractCanonicalId(response.data, response);

    if (id) {
      logger.info(`Weibo API call succeeded; your post should now be live. id=${id}`);
      return { id, raw: response };
    }

    logger.info("Weibo API call succeeded; your post should now be live (no id field found).");
    return { id: undefined, raw: response };
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = undefined;
      this.context = undefined;
      this.page = undefined;
    }
  }
}


