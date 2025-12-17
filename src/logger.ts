/* Minimal logger to keep CLI output consistent. */

let verboseLoggingEnabled = Boolean(process.env.DEBUG);

export function setLoggerVerbose(enabled: boolean): void {
  verboseLoggingEnabled = enabled;
}

export const logger = {
  info(message: string) {
    console.log(`[INFO] ${message}`);
  },
  warn(message: string) {
    console.warn(`[WARN] ${message}`);
  },
  error(message: string) {
    console.error(`[ERROR] ${message}`);
  },
  debug(message: string) {
    if (verboseLoggingEnabled) {
      console.debug(`[DEBUG] ${message}`);
    }
  }
};
