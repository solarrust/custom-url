# Short URL

A personal link shortener: `https://your.domain/talk` → any long URL.
Short links work for everyone. Only the owner can create and delete them.

## Features

- Custom endings (`/talk`) or random readable ones (`/k7m2qd`).
- Visit counter for every link.
- Search, sorting by visits, copy to clipboard, two-step delete.
- Login through Auth0. Access is checked on the server for one verified email.
- Light and dark themes, works on mobile.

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
│   └── not-found.tsx      Page for unknown short links
├── components/            UI
└── lib/
    ├── auth.ts            Who is the viewer: guest, stranger or owner
    ├── db.ts              One shared MongoDB connection
    ├── link-model.ts      Mongoose model
    ├── links.ts           Create, list, track and delete links
    └── validation.ts      URL and slug rules
```

The home page reads the session on the server. A guest gets the landing page and never receives the list of links. Every server action checks the session again: an action is a public HTTP endpoint, so hiding a button is not enough.

The short link page uses `findOneAndUpdate` with `$inc`, so parallel visits never lose a count. It answers with a temporary redirect (307): browsers don’t cache it, and every visit is counted.

## Setup

You need Node.js 20.9 or newer, a MongoDB database (for example, a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster) and an [Auth0](https://auth0.com) account.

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

The first test run downloads a MongoDB binary for `mongodb-memory-server`. It takes a minute.

## Deploy

The app runs on [Vercel](https://vercel.com) as is. Add the variables from `.env.example` in the project settings. `APP_BASE_URL` is optional there: without it, the app takes the address from the request, so preview deployments work too.

## License

MIT, see [LICENSE](./LICENSE).
