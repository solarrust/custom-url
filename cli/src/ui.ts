import { spawn } from "node:child_process";
import pc from "picocolors";

/** Output mode, set once from the global flags. */
export const output = { json: false };

/** Colors, spinners and questions only for a person at a terminal. */
export const isInteractive = () => !output.json && Boolean(process.stdout.isTTY) && !process.env.CI;

const colors = pc.createColors(!process.env.NO_COLOR && Boolean(process.stdout.isTTY));

export const c = {
  ...colors,
  // The fox orange from the website.
  accent: (text: string) => (colors.isColorSupported ? `\x1b[38;2;234;123;64m${text}\x1b[39m` : text),
};

export function printJson(data: unknown): void {
  process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
}

export const success = (text: string) => console.log(`${c.green("✔")} ${text}`);
export const info = (text: string) => console.log(`${c.blue("ℹ")} ${text}`);

export function printError(message: string, code: string): void {
  if (output.json) {
    printJson({ error: { code, message } });
  } else {
    console.error(`${c.red("✖")} ${message}`);
  }
}

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const formatDate = (iso: string) => dateFormat.format(new Date(iso));

export const stripProtocol = (url: string) => url.replace(/^https?:\/\//, "");

function truncate(text: string, width: number): string {
  if (width <= 1) return "";
  return text.length > width ? `${text.slice(0, width - 1)}…` : text;
}

type Column = {
  title: string;
  align?: "left" | "right";
  flexible?: boolean;
  /** The widest the column gets in a terminal. */
  max?: number;
  color?: (text: string) => string;
};

/**
 * A borderless table. In a terminal it fits the width: long cells are truncated.
 * Piped into a file or another program, it keeps every cell whole.
 */
export function printTable(columns: Column[], rows: string[][]): void {
  const gap = 3;
  const fit = Boolean(process.stdout.isTTY);
  const widths = columns.map((column, index) => {
    const width = Math.max(column.title.length, ...rows.map((row) => row[index].length));
    return fit && column.max ? Math.min(width, column.max) : width;
  });

  const flexible = columns.findIndex((column) => column.flexible);
  if (fit && flexible !== -1) {
    const terminal = process.stdout.columns || 100;
    const fixed = widths.reduce((sum, width, index) => (index === flexible ? sum : sum + width), 0);
    widths[flexible] = Math.max(10, Math.min(widths[flexible], terminal - fixed - gap * (columns.length - 1)));
  }

  const line = (cells: string[], header = false) =>
    cells
      .map((cell, index) => {
        const column = columns[index];
        const text = fit ? truncate(cell, widths[index]) : cell;
        const padded = column.align === "right" ? text.padStart(widths[index]) : text.padEnd(widths[index]);
        if (header) return c.dim(padded);
        return column.color ? column.color(padded) : padded;
      })
      .join(" ".repeat(gap))
      .trimEnd();

  console.log(line(columns.map((column) => column.title), true));
  for (const row of rows) console.log(line(row));
}

/** Copies text with the system clipboard tool. Returns false when there is none. */
export function copyToClipboard(text: string): Promise<boolean> {
  const commands: Record<string, [string, string[]][]> = {
    darwin: [["pbcopy", []]],
    win32: [["clip", []]],
    linux: [
      ["wl-copy", []],
      ["xclip", ["-selection", "clipboard"]],
    ],
  };

  const candidates = commands[process.platform] ?? [];

  const tryNext = (index: number): Promise<boolean> =>
    new Promise((resolve) => {
      const candidate = candidates[index];
      if (!candidate) return resolve(false);

      const child = spawn(candidate[0], candidate[1], { stdio: ["pipe", "ignore", "ignore"] });
      child.on("error", () => resolve(tryNext(index + 1)));
      child.on("close", (code) => resolve(code === 0 ? true : tryNext(index + 1)));
      child.stdin.end(text);
    });

  return tryNext(0);
}
