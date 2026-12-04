#!/usr/bin/env node
import { Command, CommanderError, Option } from "commander";
import pkg from "../package.json" with { type: "json" };
import { login, logout, whoami } from "./commands/auth.ts";
import { add, list, remove, show } from "./commands/links.ts";
import { CliError, ExitCode } from "./errors.ts";
import { output, printError } from "./ui.ts";

// Parse errors happen before any hook runs, so read --json from argv right away.
output.json = process.argv.includes("--json");

const program = new Command()
  .name("surl")
  .description("Short links from the terminal.")
  .version(pkg.version, "-v, --version")
  .option("--json", "print machine-readable JSON")
  .hook("preAction", (command) => {
    output.json = Boolean(command.optsWithGlobals().json);
  })
  .showHelpAfterError("(run surl --help for usage)")
  .configureHelp({ showGlobalOptions: true })
  .configureOutput({
    // With --json the catch below prints the error as JSON instead.
    writeErr: (text) => {
      if (!output.json) process.stderr.write(text);
    },
  })
  .exitOverride();

program
  .command("login")
  .description("connect the CLI to your account in the browser")
  .addOption(new Option("--api <url>", "site to log in to, for your own deployment (default: $SURL_API_URL or https://s.alena.rocks)"))
  .option("--no-browser", "don’t open the browser, only print the link")
  .action(login);

program.command("logout").description("forget and revoke the saved token").action(logout);
program.command("whoami").description("show the logged-in account").action(whoami);

program
  .command("add")
  .alias("new")
  .description("shorten a URL, optionally with your own slug")
  .argument("<url>", "the long URL, https:// is optional")
  .argument("[slug]", "your own slug, for example talk; random if left out")
  .option("--no-copy", "don’t copy the short link to the clipboard")
  .action(add);

program
  .command("list")
  .alias("ls")
  .description("list links, newest first")
  .argument("[query]", "search in URLs and slugs")
  .option("-s, --sort <order>", "newest or visits", "newest")
  .option("-n, --limit <count>", "show at most this many links")
  .action(list);

const SLUG_HELP = "the slug: talk, /talk or the full short link";

program.command("show").description("show one link").argument("<slug>", SLUG_HELP).action(show);

program
  .command("rm")
  .alias("delete")
  .description("delete a link for good: it can’t be restored")
  .argument("<slug>", SLUG_HELP)
  .option("-y, --yes", "don’t ask for confirmation", false)
  .action(remove);

program.addHelpText(
  "after",
  `
Examples:
  $ surl login
  $ surl add https://example.com/very/long/path talk
  $ surl ls --sort visits -n 10
  $ surl rm talk --yes --json

Environment:
  SURL_TOKEN     token to use instead of the saved one
  SURL_API_URL   site address (default https://s.alena.rocks)

Exit codes: 0 ok, 1 error, 2 usage, 3 not logged in, 4 not found, 5 slug taken or URL already shortened.`,
);

try {
  await program.parseAsync();
} catch (error) {
  if (error instanceof CommanderError) {
    // --help and --version end here with code 0.
    if (error.exitCode !== 0 && output.json) {
      printError(error.message.replace(/^error: /, ""), error.code.replace(/^commander\./, "").replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`));
    }
    process.exitCode = error.exitCode === 0 ? ExitCode.ok : ExitCode.usage;
  } else if (error instanceof CliError) {
    printError(error.message, error.code);
    process.exitCode = error.exitCode;
  } else {
    printError(error instanceof Error ? error.message : String(error), "internal_error");
    process.exitCode = ExitCode.failure;
  }
}
