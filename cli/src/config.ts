import { chmod, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export const DEFAULT_API_URL = "https://s.alena.rocks";

type Config = { apiUrl?: string; token?: string; email?: string };

export function configPath(): string {
  if (process.env.SURL_CONFIG) return process.env.SURL_CONFIG;
  const base = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  return join(base, "surl", "config.json");
}

export async function readConfig(): Promise<Config> {
  try {
    return JSON.parse(await readFile(configPath(), "utf8")) as Config;
  } catch {
    return {};
  }
}

/** The token is a secret: only the current user can read the file. */
export async function writeConfig(config: Config): Promise<void> {
  const path = configPath();
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  // `mode` works only for a new file: tighten an old one too.
  await chmod(path, 0o600);
}

export async function clearConfig(): Promise<void> {
  await rm(configPath(), { force: true });
}

/**
 * Environment variables win over the config file: handy for CI and agents.
 * The saved token goes only to the site that issued it.
 */
export async function resolveSettings(): Promise<{ apiUrl: string; token: string | null; email: string | null }> {
  const config = await readConfig();
  const apiUrl = normalizeApiUrl(process.env.SURL_API_URL || config.apiUrl || DEFAULT_API_URL);
  const savedToken = config.token && config.apiUrl && normalizeApiUrl(config.apiUrl) === apiUrl ? config.token : null;
  return {
    apiUrl,
    token: process.env.SURL_TOKEN || savedToken,
    email: savedToken ? (config.email ?? null) : null,
  };
}

export function normalizeApiUrl(url: string): string {
  return url.replace(/\/+$/, "");
}
