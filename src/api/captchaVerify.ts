/**
 * CAPTCHA verification for video uploads.
 * Handles the GeeTest CAPTCHA flow required when video upload init fails with error 20385.
 */

import { chromium, Browser, BrowserContext, Page } from "@playwright/test";
import { logger } from "../logger";
import { cookieManager } from "./cookieManager";
import { buildWeiboDefaultHeaders } from "./http";

export interface CaptchaVerifyResult {
    success: boolean;
    sessionId: string;
}

interface CaptchaTokens {
    captcha_id: string;
    lot_number: string;
    pass_token: string;
    gen_time: string;
    captcha_output: string;
}

/**
 * Handle CAPTCHA verification for video uploads.
 * Opens a browser window for the user to solve the CAPTCHA,
 * then calls initVerify API to complete verification.
 * 
 * @param sessionId The session_id from the failed init request
 * @returns Result indicating if verification was successful
 */
export async function verifyCaptchaForVideoUpload(sessionId: string): Promise<CaptchaVerifyResult> {
    logger.info("Video upload requires identity verification. Opening browser for CAPTCHA...");

    let browser: Browser | undefined;

    try {
        // Launch browser with cookies
        browser = await chromium.launch({
            headless: false // Must be visible for user to solve CAPTCHA
        });

        const context = await browser.newContext();

        // Add cookies from cookieManager
        const cookies = cookieManager.getCookies();
        if (cookies.length > 0) {
            await context.addCookies(cookies);
        }

        const page = await context.newPage();

        // Set up request interception to capture CAPTCHA tokens
        let captchaTokens: CaptchaTokens | undefined;

        // Listen for the initVerify request made by the page
        page.on("request", (request) => {
            if (request.url().includes("/ajax/multimedia/initVerify")) {
                try {
                    const postData = request.postData();
                    if (postData) {
                        const data = JSON.parse(postData);
                        captchaTokens = {
                            captcha_id: data.captcha_id,
                            lot_number: data.lot_number,
                            pass_token: data.pass_token,
                            gen_time: data.gen_time,
                            captcha_output: data.captcha_output
                        };
                        logger.debug("Captured CAPTCHA tokens from browser");
                    }
                } catch (e) {
                    // Ignore parse errors
                }
            }
        });

        // Navigate to video upload page to trigger CAPTCHA
        await page.goto("https://weibo.com/upload/channel", {
            waitUntil: "domcontentloaded",
            timeout: 30000
        });

        logger.info("Please solve the CAPTCHA in the browser window to continue video upload.");
        logger.info("The browser will close automatically after verification is complete.");

        // Wait for initVerify to complete or timeout
        const maxWaitTime = 120000; // 2 minutes
        const startTime = Date.now();

        while (!captchaTokens && Date.now() - startTime < maxWaitTime) {
            await new Promise(r => setTimeout(r, 500));
        }

        if (!captchaTokens) {
            // If we didn't capture tokens from request interception,
            // try to trigger CAPTCHA manually by uploading a small file
            logger.warn("CAPTCHA tokens not captured. Attempting manual verification...");

            // Wait for user to complete CAPTCHA manually
            // They can complete video upload in browser and we'll detect success
            await new Promise(r => setTimeout(r, 5000));

            // Call initVerify ourselves if we have tokens
            if (!captchaTokens) {
                logger.info("Please complete the CAPTCHA verification in the browser.");
                logger.info("Press Ctrl+C to cancel, or the browser will close after verification.");

                // Wait longer for user interaction
                while (Date.now() - startTime < maxWaitTime) {
                    // Check if page navigated away (indicating success)
                    const url = page.url();
                    if (url.includes("/upload/channel") && captchaTokens) {
                        break;
                    }
                    await new Promise(r => setTimeout(r, 1000));
                }
            }
        }

        if (captchaTokens) {
            // Call initVerify API with captured tokens
            const verifyResult = await callInitVerify(captchaTokens, sessionId);

            await browser.close();

            return {
                success: verifyResult,
                sessionId
            };
        }

        // If we couldn't capture tokens, check if user completed verification manually
        // by checking if session is now verified
        await browser.close();

        return {
            success: false,
            sessionId
        };

    } catch (error) {
        logger.error(`CAPTCHA verification failed: ${error}`);
        if (browser) {
            await browser.close();
        }
        return {
            success: false,
            sessionId
        };
    }
}

/**
 * Call the initVerify API to complete CAPTCHA verification.
 */
async function callInitVerify(tokens: CaptchaTokens, sessionId: string): Promise<boolean> {
    const { cookieHeader, xsrfToken } = cookieManager.getCredentials();

    const body = {
        ...tokens,
        session_id: sessionId
    };

    try {
        const res = await fetch("https://weibo.com/ajax/multimedia/initVerify", {
            method: "POST",
            headers: {
                ...buildWeiboDefaultHeaders(xsrfToken, cookieHeader),
                "Content-Type": "application/json"
            },
            body: JSON.stringify(body)
        });

        if (!res.ok) {
            const text = await res.text();
            logger.error(`initVerify failed: ${res.status} ${text}`);
            return false;
        }

        const data = await res.json() as { ok?: number; result?: boolean };

        if (data.ok === 1 && data.result === true) {
            logger.info("CAPTCHA verification completed successfully.");
            return true;
        }

        logger.error(`initVerify returned unexpected result: ${JSON.stringify(data)}`);
        return false;

    } catch (error) {
        logger.error(`Failed to call initVerify: ${error}`);
        return false;
    }
}

/**
 * Launch browser for interactive CAPTCHA solving.
 * This is a simpler approach - just opens the upload page and waits.
 */
export async function launchCaptchaBrowser(): Promise<{ browser: Browser; context: BrowserContext; page: Page }> {
    const browser = await chromium.launch({
        headless: false
    });

    const context = await browser.newContext();

    const cookies = cookieManager.getCookies();
    if (cookies.length > 0) {
        await context.addCookies(cookies);
    }

    const page = await context.newPage();

    return { browser, context, page };
}
