
import { promises as fs } from "fs";
import { resolveCookieHeaderAndXsrf, buildWeiboDefaultHeaders } from "./http";
import { crc32, calculateBufferMd5 } from "../utils/crypto";

interface WeiboUploadResponse {
    ret: boolean;
    pic: {
        pid: string;
        width: number;
        height: number;
        size: number;
        [key: string]: unknown;
    };
    [key: string]: unknown;
}

/**
 * Upload an image to Weibo.
 * 
 * @param filePath Absolute path to the image file.
 * @param cookiesPath Path to the cookies JSON file.
 * @returns The PID of the uploaded image.
 */
export async function uploadImage(filePath: string, cookiesPath: string): Promise<string> {
    const { cookieHeader, xsrfToken } = await resolveCookieHeaderAndXsrf(cookiesPath);
    const fileBuffer = await fs.readFile(filePath);

    // Calculate checksums
    const md5 = calculateBufferMd5(fileBuffer);
    const crc = crc32(fileBuffer);

    const url = new URL("https://picupload.weibo.com/interface/upload.php");
    url.searchParams.set("file_source", "1");
    url.searchParams.set("cs", String(crc));
    url.searchParams.set("ent", "miniblog");
    url.searchParams.set("appid", "339644097");

    url.searchParams.set("raw_md5", md5);
    url.searchParams.set("ori", "1");
    url.searchParams.set("mpos", "1");
    url.searchParams.set("nick", "");
    url.searchParams.set("pri", "0");
    url.searchParams.set("request_id", String(Date.now()));
    url.searchParams.set("file_size", String(fileBuffer.length));

    const headers = {
        ...buildWeiboDefaultHeaders(xsrfToken, cookieHeader),
        "content-type": "application/octet-stream"
    };

    const res = await fetch(url.toString(), {
        method: "POST",
        headers,
        body: fileBuffer
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`Weibo image upload failed: ${res.status} ${res.statusText} - ${text}`);
    }

    const text = await res.text();
    let json: WeiboUploadResponse;
    try {
        if (!text.trim().startsWith('{')) {
            const w = Buffer.from(text, 'base64').toString('utf-8');
            json = JSON.parse(w);
        } else {
            json = JSON.parse(text);
        }
    } catch (e) {
        throw new Error(`Failed to parse upload response: ${text}`);
    }

    if (json.ret && json.pic && json.pic.pid) {
        return json.pic.pid;
    }

    throw new Error(`Upload response did not contain PID: ${text}`);
}
