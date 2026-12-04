---
name: surl
description: Create, list, find and delete short links on the owner's link shortener with the `surl` CLI. Use when the user asks to shorten a URL, make a short link, check how many visits a link has, or remove a short link.
---

# surl

`surl` manages short links like `https://s.alena.rocks/talk`. Only the site owner can use it.

`https://s.alena.rocks` is the author’s site and the default. For another deployment, set `SURL_API_URL` or log in with `surl login --api <url>`, and read that address in the examples below.

## Rules

- Add `--json` to every command. JSON goes to stdout, messages for people go to stderr.
- Check the exit code, not the text.
- Add `--yes` to `rm`. Without it, `rm` exits with code 2 when there is no terminal.
- Don't guess a slug for the user. Pass one only when the user named it, otherwise let the server pick.

## Log in

Run `surl whoami --json` first. Exit code 3 means you need to log in:

1. Run `surl login --no-browser --json` in the background.
2. Read the line on stderr: `Open <url> and confirm the code <code>. The code works for 10 minutes.`
3. Show the URL and the code to the user. Ask them to open the page and press «Allow access».
4. Wait for the command to finish. It prints `{"email": …, "apiUrl": …}`.

If the login fails, don’t start another one without asking the user: exit code 1 with `access_denied` means they pressed Deny.

The token is saved in `~/.config/surl/config.json`. A new login revokes the old token.

## Commands

| Task | Command | JSON on success |
| --- | --- | --- |
| Who is logged in | `surl whoami --json` | `{ email, apiUrl }` |
| Shorten a URL | `surl add <url> [slug] --json --no-copy` | `{ created, link }` |
| List links | `surl ls [query] --sort visits -n 20 --json` | `{ links: [link] }` |
| One link | `surl show <slug> --json` | `{ link }` |
| Delete a link | `surl rm <slug> --yes --json` | `{ deleted: slug }` |
| Log out | `surl logout --json` | `{ loggedOut: true }` |

A `link` looks like this:

```json
{
  "id": "6b12469ef7f032e79ea2cfe6",
  "slug": "talk",
  "originalUrl": "https://example.com/very/long/path",
  "shortUrl": "https://s.alena.rocks/talk",
  "visits": 0,
  "createdAt": "2026-12-04T04:50:38.399Z"
}
```

`add` returns `created: false` when the URL already has a short link and you passed no slug or the same slug. It is not an error.

`show` and `rm` take a slug in any form: `talk`, `/talk` or `https://s.alena.rocks/talk`. A URL on another site is not a slug: the command exits with code 2.

## Errors

On failure, stdout has `{"error": {"code": …, "message": …}}`.

| Exit code | Meaning | What to do |
| --- | --- | --- |
| 1 | Network or server error, or the user denied the login (`access_denied`) | Tell the user the message |
| 2 | Wrong arguments | Fix the command |
| 3 | Not logged in, token revoked, or the login code expired | Log in, see above |
| 4 | No such link | Check the slug with `surl ls <query>` |
| 5 | `slug_taken`: the slug belongs to another URL. `url_exists`: the URL already has another slug | Ask the user for another slug, or use the existing link from the message |

## Settings

- `SURL_TOKEN`: a token to use instead of the saved one. `surl logout` doesn’t touch it: unset it yourself.
- `SURL_API_URL`: the site address. The default is `https://s.alena.rocks`.
- `SURL_CONFIG`: the path of the config file. Without it, the file is `$XDG_CONFIG_HOME/surl/config.json` or `~/.config/surl/config.json`.
