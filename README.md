# Short URL

A personal link shortener: `https://your.domain/talk` → any long URL.
Short links work for everyone. Only the owner can create and delete them: on the site or with the `surl` command line tool.

## Features

- Custom endings (`/talk`) or random readable ones (`/k7m2qd`).
- Visit counter for every link.
- Search, sorting by visits, copy to clipboard, two-step delete.
- Login through Auth0. Access is checked on the server for one verified email.
- Light and dark themes, works on mobile.
- `surl` CLI with login in the browser and `--json` output for scripts and AI agents.

## Stack

- [Next.js 16](https://nextjs.org) (App Router, Server Actions, `proxy.ts`) and React 19.
- [Auth0 for Next.js](https://github.com/auth0/nextjs-auth0) v4: sessions in an encrypted cookie.
- MongoDB and Mongoose.
- Tailwind CSS 4 and daisyUI 5, icons from Lucide.
- Vitest, Testing Library and `mongodb-memory-server` for tests.

## How it works

```
src/
├── proxy.ts               Auth0 routes (/auth/login, /auth/logout, /auth/callback)
├── app/
│   ├── (home)/page.tsx    Landing for guests, dashboard for the owner
│   ├── [slug]/page.tsx    Counts a visit and redirects (HTTP 307)
│   ├── actions.ts         Server actions: create and delete links
│   ├── cli/page.tsx       Page where the owner allows a CLI login
│   ├── api/               REST API for the CLI (Bearer token)
│   └── not-found.tsx      Page for unknown short links
├── components/            UI
└── lib/
    ├── api.ts             Token check and JSON errors for the API
    ├── auth.ts            Who is the viewer: guest, stranger or owner
    ├── cli-auth.ts        CLI login codes and tokens
    ├── db.ts              One shared MongoDB connection
    ├── link-model.ts      Mongoose model
    ├── links.ts           Create, list, track and delete links
    └── validation.ts      URL and slug rules
```

The home page reads the session on the server. A guest gets the landing page and never receives the list of links. Every server action checks the session again: an action is a public HTTP endpoint, so hiding a button is not enough.

The short link page uses `findOneAndUpdate` with `$inc`, so parallel visits never lose a count. It answers with a temporary redirect (307): browsers don’t cache it, and every visit is counted.

A link can’t point at the shortener itself: it would redirect to itself forever. Endings can’t take the app’s own paths (`api`, `auth`, `cli`) or start with `_`, which Next.js keeps for itself.

## CLI

`surl` manages links from the terminal.

```bash
npm run build -w cli
npm link -w cli
surl login --api https://your.domain
```

Without `--api`, the CLI talks to the author’s site, `https://s.alena.rocks`. The `SURL_API_URL` variable works too.

`surl login` prints a code and opens `/cli` on the site. You log in with Auth0 there, check the code and press «Allow access». The terminal gets a token and saves it in `~/.config/surl/config.json`. `XDG_CONFIG_HOME` moves the folder, and `SURL_CONFIG` sets the whole path.

```bash
surl add https://example.com/very/long/path talk   # copies the short link
surl ls --sort visits -n 10
surl show talk
surl rm talk
```

Run `surl --help` for all commands. During development, run the CLI from sources against the local server:

```bash
SURL_API_URL=http://localhost:3000 npm run surl -- login
```

### How the login works

The login follows the [OAuth device flow](https://datatracker.ietf.org/doc/html/rfc8628), like `gh auth login`:

1. The CLI asks `POST /api/cli/device` for a pair of codes. The short one is for people, the long one stays in the terminal.
2. The owner opens the page, logs in and allows access. The page checks the session on the server, as the dashboard does.
3. The CLI asks `POST /api/cli/token` every 5 seconds. After the approval it gets a token once.

The page shows who asked for access, when and from which IP. The database stores only SHA-256 hashes of the long device codes and of tokens. The short code for people is stored as is: it works only together with the owner’s session. Codes expire in 10 minutes. One IP can have 3 requests waiting at once, and all clients together 200: a stranger can’t block the owner’s login. A new login and `surl logout` revoke the old token on the server.

### For AI agents

Every command takes `--json` and returns a stable exit code: 0 ok, 1 error, 2 usage, 3 not logged in, 4 not found, 5 slug taken or URL already shortened. [`cli/SKILL.md`](./cli/SKILL.md) is a ready skill for Claude Code and other agents: copy it to `~/.claude/skills/surl/SKILL.md`.

## Setup

You need Node.js 22.22 or 24.15 and newer, a MongoDB database (for example, a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster) and an [Auth0](https://auth0.com) account.

1. Install the dependencies:

   ```bash
   npm install
   ```

2. In Auth0, create an application of the **Regular Web Application** type. In its settings, add:

   - Allowed Callback URLs: `http://localhost:3000/auth/callback`
   - Allowed Logout URLs: `http://localhost:3000`

   Add the same addresses for your production domain.

3. Copy `.env.example` to `.env.local` and fill it in:

   ```bash
   cp .env.example .env.local
   ```

   | Variable              | What it is                                                     |
   | --------------------- | -------------------------------------------------------------- |
   | `MONGODB_URI`         | MongoDB connection string                                      |
   | `APP_BASE_URL`        | Public address of the app, for example `http://localhost:3000` |
   | `AUTH0_DOMAIN`        | Domain of your Auth0 tenant                                    |
   | `AUTH0_CLIENT_ID`     | Client ID of the Auth0 application                             |
   | `AUTH0_CLIENT_SECRET` | Client secret of the Auth0 application                         |
   | `AUTH0_SECRET`        | Key for the session cookie: `openssl rand -hex 32`             |
   | `ALLOWED_EMAIL`       | The only account that can manage links                         |

   The owner’s email must be verified in Auth0. Social logins such as Google verify it automatically.

4. Start the development server:

   ```bash
   npm run dev
   ```

## Scripts

| Command             | What it does                                  |
| ------------------- | --------------------------------------------- |
| `npm run dev`       | Development server on `http://localhost:3000` |
| `npm run build`     | Production build                              |
| `npm start`         | Runs the production build                     |
| `npm test`          | Tests in watch mode                           |
| `npm run check`     | Linter, type check and all tests once         |
| `npm run surl`      | Runs the CLI from sources                     |

The first test run downloads a MongoDB binary for `mongodb-memory-server`. It takes a minute.

## Deploy

The app runs on [Vercel](https://vercel.com) as is. Add the variables from `.env.example` in the project settings.

- `APP_BASE_URL` is optional there: without it, the app takes the address from the request. A preview deployment then works only after you add its address to the Allowed Callback and Logout URLs in Auth0.
- Vercel functions have no fixed IP. In MongoDB Atlas, open Network Access and allow `0.0.0.0/0`.

## License

MIT, see [LICENSE](./LICENSE).
