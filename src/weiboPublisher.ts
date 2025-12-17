import { promises as fs } from "fs";
import path from "path";
import { Browser, BrowserContext, Page } from "@playwright/test";
import { launchBrowser } from "./browser";
import { BASE_URL, DEFAULT_TIMEOUT_MS } from "./config";
import { logger } from "./logger";
import type { AuthOptions, PostOptions } from "./types";
import { postStatusViaApi, extractCanonicalId, uploadImage, uploadVideo } from "./api";
import { WeiboPostResponse } from "./api/types";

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
    let picId: string | undefined;

    if (options.imagePaths && options.imagePaths.length > 0) {
      if (options.imagePaths.length > 9) {
        throw new Error("Weibo allows a maximum of 9 images per post.");
      }

      const uploadedPids: { type: string; pid: string }[] = [];

      for (const imgPath of options.imagePaths) {
        // Resolve absolute path if needed
        const absImgPath = path.resolve(imgPath);
        logger.info(`Uploading image: ${absImgPath}`);

        try {
          const pid = await uploadImage(absImgPath, options.cookiesPath);
          logger.info(`Uploaded image, pid=${pid}`);
          // Assuming JPEG type for simplicity, or we could detect extension. 
          // Weibo API usually accepts generic or specific types. 
          // The observation in curl was "image/jpeg".
          uploadedPids.push({ type: "image/jpeg", pid });
        } catch (err) {
          logger.error(`Failed to upload ${absImgPath}: ${err}`);
          throw err;
        }
      }

      if (uploadedPids.length > 0) {
        picId = JSON.stringify(uploadedPids);
      }
    }

    let mediaData: any | undefined;
    if (options.videoPath) {
      if (options.imagePaths && options.imagePaths.length > 0) {
        throw new Error("Cannot upload both video and images in the same post.");
      }

      const absVideoPath = path.resolve(options.videoPath);
      logger.info(`Uploading video: ${absVideoPath}`);

      // We need cookies to upload video
      const cookiesStr = await fs.readFile(path.resolve(options.cookiesPath), 'utf-8');
      const cookies = JSON.parse(cookiesStr);
      // Cookies in file are array of objects with name, value. Convert to "name=value".
      const cookieStrings = cookies.map((c: any) => `${c.name}=${c.value}`);

      try {
        const videoResult = await uploadVideo(absVideoPath, cookieStrings);
        logger.info(`Video uploaded. Media ID: ${videoResult.media_id}`);

        // Construct media JSON for statuses/update
        mediaData = {
          titles: [{ title: options.text.substring(0, 30), default: "true" }],
          covers: videoResult.cover_pid ? [{
            pid: videoResult.cover_pid,
            source: 11,
            width: videoResult.width,
            height: videoResult.height
          }] : [],
          free_duration: { start: 0, end: 30 },
          type: "video",
          media_id: videoResult.media_id,
          resource: { video_down: 1, allow_clip: 1 },
          homemade: { channel_ids: [], type: 0 },
          approval_reprint: "1"
        };

      } catch (err) {
        logger.error(`Failed to upload video: ${err}`);
        throw err;
      }
    }

    logger.info("Posting via Weibo AJAX API (no browser automation)...");
    const response = await postStatusViaApi({
      text: options.text,
      cookiesPath: options.cookiesPath,
      picId,
      media: mediaData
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
