import { Command } from "commander";
import { DEFAULT_COOKIES_PATH } from "./config";
import { registerLoginCommand } from "./commands/login";
import { registerPostCommand } from "./commands/post";
import { registerStatusCommands } from "./commands/status";
import { registerFeedCommands } from "./commands/feed";

const program = new Command();

program
  .name("weibo")
  .description("CLI tool for Weibo - post, interact, and read feeds")
  .version("0.2.0")
  .option("-c, --cookies <path>", "Path to cookies JSON file", DEFAULT_COOKIES_PATH)
  .option("--json", "Output raw JSON instead of human-readable format")
  .option("-v, --verbose", "Enable verbose logging");

// Register all commands
registerLoginCommand(program);
registerPostCommand(program);
registerStatusCommands(program);
registerFeedCommands(program);

export function runCli(argv: string[]): void {
  program.parse(argv);
}
