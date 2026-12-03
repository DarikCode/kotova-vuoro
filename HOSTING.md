# Hosting Vuorokone

How the live demo is put together, how to publish changes, and how to look after it.

| Part | Service | Name | Address |
| --- | --- | --- | --- |
| The app (React, built by Vite) | Cloudflare Pages | `vuorokone-app` | https://vuorokone-app.pages.dev |
| Database, sign-in, photos, sign-in function, nightly jobs | Supabase (EU, free plan) | `Kotova_vuoro` (`ighloohhmnvoisbyclxh`) | https://ighloohhmnvoisbyclxh.supabase.co |
| Project site: presentation and system design (`docs/`) | Cloudflare Pages | `vuorokone` | https://vuorokone.pages.dev |

The app is static files. Everything that matters happens in Supabase: row-level security, the rule gate, sign-in and the nightly jobs. `.env.production` tells the build which Supabase project to use. Both values in it are public by design.

## First-time setup on a new computer

You need Node.js 22.12 or newer. Docker is only needed for the local database.

1. Sign in to Cloudflare. This opens the browser once.

   ```bash
   npx wrangler login
   ```

2. Sign in to Supabase and link this folder to the hosted project.

   ```bash
   npx supabase@3.4.0 login
   npx supabase@3.4.0 link --project-ref ighloohhmnvoisbyclxh
   ```

3. Check that both work. Each command lists your projects.

   ```bash
   npx wrangler pages project list
   npx supabase@3.4.0 projects list
   ```

## Publish a change to the app

Do this after any change under `src/` or `public/`.

```bash
npm run typecheck && npm test
npm run build
npx wrangler pages deploy dist --project-name vuorokone-app --branch main
```

The new version is live within a minute. Cloudflare keeps every earlier version: under **Workers & Pages → vuorokone-app → Deployments** you can roll back with one click.

## Publish a change to the database

Do this after adding a file to `supabase/migrations/`. Test it locally first with `npm run db:reset` and `npm run test:db`.

```bash
npx supabase@3.4.0 migration list --remote    # what the hosted database has and lacks
npx supabase@3.4.0 db push --remote           # applies only the missing migrations, keeps the data
```

`db push` never touches the data that is already there. Ship a migration before (or together with) the app version that needs it.

## Publish a change to the sign-in function

```bash
npx supabase@3.4.0 functions deploy sign-in --use-api
```

The function only accepts calls from the addresses in its `ALLOWED_ORIGINS` secret. If the app gets a new address (a custom domain, for example), add it, comma-separated:

```bash
npx supabase@3.4.0 secrets set ALLOWED_ORIGINS=https://vuorokone-app.pages.dev
```

## Publish the project site

```bash
npx wrangler pages deploy docs --project-name vuorokone --branch main
```

The presentation in `docs/presentation/` (slides, pictures and PDF) was exported from the Claude deck. To change it, edit the deck and export it again into that folder.

## Reset the demo data

Changes people make on the live demo stay there. Visits are made four weeks ahead every night at 01:15 UTC. The seed publishes only the first two weeks, so after a couple of weeks the cleaners' phones run empty unless someone publishes more weeks.

To put everything back as it was on day one:

```bash
npx supabase@3.4.0 db reset --remote          # drops all data, reapplies every migration and supabase/seed.sql
npx supabase@3.4.0 seed buckets --remote      # uploads the demo team's photos again
```

> **Warning:** `db reset --remote` deletes every row in the hosted database, accounts included. It is for the demo only. Never run it once real people or real customers are in the app.

## Sign-in settings

Supabase's sign-in settings live in `supabase/config.jsonc` and are pushed with `config push`. They include:

- the invite-only `before_user_created` hook, so only invited addresses can create an account;
- the allowed redirect addresses;
- the password length;
- the rate limits.

In the file, `site_url` is the local address (`http://localhost:5174`), because local development needs that. On the hosted project it must be `https://vuorokone-app.pages.dev`. So when you push the config:

1. Temporarily set `"site_url": "https://vuorokone-app.pages.dev"` in `supabase/config.jsonc`.
2. Preview the change and push it:

   ```bash
   npx supabase@3.4.0 config diff
   npx supabase@3.4.0 config push
   ```

3. Put `site_url` back to `http://localhost:5174`, and don't commit the temporary change.

You can also change single settings in the Supabase dashboard, under **Authentication**.

## Change the demo password

Every seeded account shares one password, set near the end of `supabase/seed.sql`. To change it on the live demo without resetting the data, open **SQL Editor** in the Supabase dashboard and run:

```sql
update auth.users
set encrypted_password = extensions.crypt('NEW-PASSWORD-HERE', extensions.gen_salt('bf'))
where email like '%@vuorokone.example';
```

Change it in `supabase/seed.sql` and in the README's login table too, so a reset keeps the new one.

## When something goes wrong

| What you see | Why | Fix |
| --- | --- | --- |
| "Database connection missing" | The build had no Supabase address | Check that `.env.production` exists, then build and publish again |
| "Wrong email or password" | The account or password doesn't match, or the data was reset with another seed | Check the README's login table; reset the demo data if needed |
| Phone sign-in or QR code fails with a network error | The sign-in function doesn't accept the app's address | Set `ALLOWED_ORIGINS` (see the sign-in function section above) |
| The email link never arrives | The demo has no email service, and the addresses are made up | Sign in with the password. Real email needs custom SMTP (below) |
| A cleaner's phone shows no visits | That week isn't published, or it's a weekend | As the owner, open **Week plan** and press **Publish** |
| Photos are missing | The storage bucket is empty after a reset | `npx supabase@3.4.0 seed buckets --remote` |
| An old version shows after publishing | The browser cached the app | Reload once; the app updates itself on the next visit |

Supabase logs are in the dashboard under **Logs** (Auth, API, Edge Functions). Cloudflare shows each deployment and its build log under **Workers & Pages**.

## Before real people use it

The live demo is for showing the app. Before Kotova's real staff or customers go in:

1. **Use a separate project.** Create a new Supabase project for production, and never seed it.
2. **Retire the shared password.** Invite real people by email instead.
3. **Set up email.** Add a free transactional email service as custom SMTP: Supabase → **Authentication → Emails → SMTP**. Supabase's built-in email is for testing only.
4. **Turn on Google and X sign-in, if you want them.** Put the keys in the project's environment (see the comment in `supabase/config.jsonc`).
5. **Give it a proper address.** Add a custom domain in Cloudflare. Then add that address to `site_url`, `additional_redirect_urls` and `ALLOWED_ORIGINS`.
6. **Sign the paperwork.** Kotova signs a data processing agreement (see [PLAN.md](PLAN.md)).
