
import crypto from "crypto";
import { promises as fs } from "fs";

/**
 * Calculate CRC32 of a buffer.
 */
export function crc32(buffer: Buffer): number {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) {
            c = ((c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1));
        }
        table[i] = c >>> 0;
    }

    let crc = 0xFFFFFFFF;
    for (let i = 0; i < buffer.length; i++) {
        crc = (crc >>> 8) ^ table[(crc ^ buffer[i]) & 0xFF];
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
}

/**
 * Calculate MD5 hash of a file.
 */
export async function calculateFileMd5(filePath: string): Promise<string> {
    const fileBuffer = await fs.readFile(filePath);
    return crypto.createHash('md5').update(fileBuffer).digest('hex');
}

/**
 * Calculate MD5 hash of a buffer.
 */
export function calculateBufferMd5(buffer: Buffer): string {
    return crypto.createHash('md5').update(buffer).digest('hex');
}
