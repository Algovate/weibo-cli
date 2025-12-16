import { chromium, Browser, BrowserContext } from "@playwright/test";
import { DEFAULT_HEADLESS } from "./config";

export interface LaunchOptions {
  headless?: boolean;
  cookies?: any[];
}

export async function launchBrowser(
  options: LaunchOptions = {}
): Promise<{ browser: Browser; context: BrowserContext }> {
  const browser = await chromium.launch({
    headless: options.headless ?? DEFAULT_HEADLESS
  });

  const context = await browser.newContext();

  if (options.cookies && options.cookies.length > 0) {
    await context.addCookies(options.cookies);
  }

  return { browser, context };
}


