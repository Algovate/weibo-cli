import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';
import { logger } from '../logger';
import { VideoUploadInitResponse, VideoUploadChunkResponse, MultimediaBatchResponse } from '../types';
import { calculateBufferMd5 } from '../utils/crypto';
import { USER_AGENT, buildBrowserFingerprintHeaders } from './http';
import { cookieManager } from './cookieManager';
import { verifyCaptchaForVideoUpload } from './captchaVerify';

export interface UploadVideoResult {
    media_id: string;
    cover_pid?: string;
    width?: number;
    height?: number;
}

export async function uploadVideo(filePath: string): Promise<UploadVideoResult> {
    const { cookieHeader, xsrfToken } = cookieManager.getCredentials();

    // Base headers for same-origin requests (weibo.com)
    const baseHeaders = {
        'User-Agent': USER_AGENT,
        'Cookie': cookieHeader,
        'Origin': 'https://weibo.com',
        'Referer': 'https://weibo.com/',
        'X-XSRF-TOKEN': xsrfToken,
        'Accept': 'application/json, text/plain, */*'
    };

    // Headers for cross-origin requests (fileplatform/upload servers)
    // These are same-site (under weibo.com) so cookies are sent
    const crossOriginHeaders = {
        ...baseHeaders,
        ...buildBrowserFingerprintHeaders()
    };

    const stats = await fs.stat(filePath);
    const fileSize = stats.size;
    const fileName = path.basename(filePath);

    logger.info(`Starting video upload for ${fileName} (${fileSize} bytes)`);

    // Step 0: Dispatch
    const dispatchUrl = "https://weibo.com/ajax/multimedia/dispatch";
    const dispatchParams = {
        source: 339644097,
        types: "video",
        version: 4,
        auth_accept: "video",
        size: fileSize,
        timeout: 180000
    };

    logger.debug(`Dispatching video upload...`);
    const dispatchRes = await fetch(dispatchUrl, {
        method: "POST",
        headers: {
            ...baseHeaders,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(dispatchParams)
    });

    if (!dispatchRes.ok) {
        throw new Error(`Dispatch failed: ${dispatchRes.status} ${await dispatchRes.text()}`);
    }

    const dispatchData = await dispatchRes.json() as any;
    if (!dispatchData.ok || !dispatchData.data?.video?.init_url) {
        throw new Error(`Dispatch response invalid: ${JSON.stringify(dispatchData)}`);
    }

    // Use init_url from dispatch
    let initUrlStr = dispatchData.data.video.init_url;

    // Step 1: Init
    const source = "339644097";
    const lastModified = Math.floor(stats.mtimeMs); // File's last modified time in ms
    const sessionId = generateSessionId(fileName, fileSize, lastModified);

    const initUrl = new URL(initUrlStr);
    initUrl.searchParams.set("source", source);
    initUrl.searchParams.set("size", String(fileSize));
    initUrl.searchParams.set("name", fileName);
    initUrl.searchParams.set("type", "video");
    initUrl.searchParams.set("client", "web");
    initUrl.searchParams.set("session_id", sessionId);

    logger.debug(`Initializing upload with URL: ${initUrl.toString()}`);

    // Helper function to make init request
    const makeInitRequest = async (boundaryTs: number): Promise<Response> => {
        const boundary = `2067456weiboPro${boundaryTs}`;
        const bizFileContent = JSON.stringify({ mediaprops: JSON.stringify({ screenshot: 1 }) });
        const multipartBody =
            `--${boundary}\r\n` +
            `Content-Disposition: form-data; name="biz_file"\r\n\r\n` +
            `${bizFileContent}\r\n` +
            `--${boundary}--\r\n`;

        logger.debug(`Multipart Body:\n${multipartBody}`);

        return fetch(initUrl.toString(), {
            method: "POST",
            headers: {
                ...crossOriginHeaders,
                'Content-Type': `multipart/mixed; boundary=${boundary}`,
                'Content-Length': String(Buffer.byteLength(multipartBody))
            },
            body: multipartBody
        });
    };

    // First attempt at init
    let initRes = await makeInitRequest(Math.floor(Date.now() / 1000));

    // Check for CAPTCHA requirement (error 20385) or invalid params (20380 may also require verification)
    if (!initRes.ok && initRes.status === 400) {
        const errorText = await initRes.text();
        try {
            const errorJson = JSON.parse(errorText);
            // Both 20385 and 20380 may require identity verification
            if (errorJson.error_code === 20385 || errorJson.error_code === 20380) {
                logger.info(`Error ${errorJson.error_code}: ${errorJson.error}. Launching browser for CAPTCHA...`);

                // Trigger CAPTCHA verification flow
                const captchaResult = await verifyCaptchaForVideoUpload(sessionId);

                if (!captchaResult.success) {
                    throw new Error("CAPTCHA verification failed. Please try again.");
                }

                // Retry init request with new timestamp but same session_id
                logger.info("CAPTCHA verified. Retrying video upload init...");
                initRes = await makeInitRequest(Math.floor(Date.now() / 1000));
            } else {
                throw new Error(`Failed to initialize upload: ${initRes.status} ${errorText}`);
            }
        } catch (e) {
            if (e instanceof SyntaxError) {
                throw new Error(`Failed to initialize upload: ${initRes.status} ${errorText}`);
            }
            throw e;
        }
    }

    if (!initRes.ok) {
        const text = await initRes.text();
        throw new Error(`Failed to initialize upload: ${initRes.status} ${text}`);
    }

    const initData = await initRes.json() as VideoUploadInitResponse;
    if (!initData.upload_id) {
        throw new Error(`Failed to initialize upload (no upload_id): ${JSON.stringify(initData)}`);
    }

    const { upload_id, media_id, strategy, auth } = initData;
    logger.info(`Upload initialized. Upload ID: ${upload_id}, Media ID: ${media_id}`);

    // Step 2: Upload Chunks
    const uploadUrlBase = "https://up-cn2.video.weibocdn.com/2/fileplatform/upload.json";
    const chunkSize = strategy.chunk_size;
    const totalChunks = Math.ceil(fileSize / chunkSize);

    const fileHandle = await fs.open(filePath, 'r');

    try {
        for (let i = 0; i < totalChunks; i++) {
            const start = i * chunkSize;
            const end = Math.min(start + chunkSize, fileSize);
            const chunkLength = end - start;

            const buffer = Buffer.alloc(chunkLength);
            await fileHandle.read(buffer, 0, chunkLength, start);

            const check = calculateBufferMd5(buffer);

            const chunkUrl = new URL(uploadUrlBase);
            chunkUrl.searchParams.set("source", source);
            chunkUrl.searchParams.set("upload_id", upload_id);
            chunkUrl.searchParams.set("media_id", media_id);
            chunkUrl.searchParams.set("upload_protocol", "binary");
            chunkUrl.searchParams.set("type", "video");
            chunkUrl.searchParams.set("client", "web");
            chunkUrl.searchParams.set("check", check);
            chunkUrl.searchParams.set("index", String(i + 1));
            chunkUrl.searchParams.set("size", String(chunkLength));
            chunkUrl.searchParams.set("start_loc", String(start));
            chunkUrl.searchParams.set("count", String(totalChunks));

            logger.debug(`Uploading chunk ${i + 1}/${totalChunks} (${chunkLength} bytes)`);

            const chunkRes = await fetch(chunkUrl.toString(), {
                method: "POST",
                headers: {
                    ...crossOriginHeaders,
                    'Content-Type': 'application/octet-stream',
                    'X-Up-Auth': auth
                },
                body: buffer
            });

            if (!chunkRes.ok) {
                const text = await chunkRes.text();
                throw new Error(`Failed to upload chunk ${i + 1}: ${chunkRes.status} ${text}`);
            }
        }
    } finally {
        await fileHandle.close();
    }

    logger.info("All chunks uploaded.");

    // Step 3: Finish
    const finishUrl = new URL(uploadUrlBase);
    // Parameters in body as urlencoded
    const finishParams = new URLSearchParams();
    finishParams.set("source", source);
    finishParams.set("upload_id", upload_id);
    finishParams.set("media_id", media_id);
    finishParams.set("upload_protocol", "binary");
    finishParams.set("count", String(totalChunks));
    finishParams.set("action", "finish");
    finishParams.set("size", String(fileSize));
    finishParams.set("client", "web");
    finishParams.set("status", "");

    logger.info("Sending finish request...");
    const finishRes = await fetch(finishUrl.toString(), {
        method: "POST",
        headers: {
            ...crossOriginHeaders,
            'Content-Type': 'application/x-www-form-urlencoded',
            'X-Up-Auth': auth
        },
        body: finishParams.toString()
    });

    if (!finishRes.ok) {
        const text = await finishRes.text();
        throw new Error(`Failed to finish upload: ${finishRes.status} ${text}`);
    }

    // Check finish response?
    // HAR Line 16212 shows: {"result":true,"upload_id":"...","media_id":"..."}
    const finishData = await finishRes.json() as VideoUploadChunkResponse;
    if (!finishData.result) {
        throw new Error(`Finish request returned false: ${JSON.stringify(finishData)}`);
    }

    logger.info(`Video uploaded successfully. Media ID: ${media_id}. Polling for status...`);

    // Step 4: Poll for status
    const statusUrl = new URL("https://weibo.com/ajax/multimedia/batch");
    statusUrl.searchParams.set("ids", media_id);

    let attempts = 0;
    while (attempts < 30) {
        await new Promise(r => setTimeout(r, 2000));
        attempts++;

        const statusRes = await fetch(statusUrl.toString(), {
            headers: baseHeaders
        });

        if (!statusRes.ok) {
            logger.warn(`Poll status failed: ${statusRes.status}`);
            continue;
        }

        const statusData = await statusRes.json() as MultimediaBatchResponse;
        const info = statusData.data?.[media_id]?.screenshot;

        if (info && info.state === 1) { // 1 = success
            logger.info("Video processing complete.");

            let cover_pid = undefined;
            let width = info.file_detail_value?.width;
            let height = info.file_detail_value?.height;

            // Extract cover_pid from file_detail string if needed
            // Based on HAR, file_detail is a JSON string containing "files" array, and we need "pid" from first file.
            // But sometimes file_detail_value is already parsed? 
            // HAR shows file_detail_value has width/height but not files array.
            // The raw JSON has "file_detail" string property alongside file_detail_value.

            const rawInfo = info as any;
            if (rawInfo.file_detail) {
                try {
                    const details = JSON.parse(rawInfo.file_detail);
                    if (details.files && details.files.length > 0) {
                        cover_pid = details.files[0].pid;
                    }
                } catch (e) {
                    logger.warn("Failed to parse file_detail for video cover");
                }
            }

            return {
                media_id,
                cover_pid,
                width,
                height
            };
        }
    }

    throw new Error("Video processing timed out.");
}

function generateSessionId(fileName: string, fileSize: number, lastModified: number): string {
    // Match browser pattern: md5(lastModified|size|name|type|unixTimestamp)
    const unixTimestamp = Math.floor(Date.now() / 1000);
    const input = `${lastModified}|${fileSize}|${fileName}|video|${unixTimestamp}`;
    return crypto.createHash('md5').update(input).digest('hex');
}
