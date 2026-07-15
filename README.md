# Date Logger

A private date journal built with Next.js, TypeScript, Supabase, and the Vercel platform.

## Run locally

```bash
npm install
npm run dev
```

Without environment variables, the app uses browser `localStorage`. See `.env.example` and the database setup below to enable private cloud sync.

## Free Supabase database setup

1. Create a project at https://supabase.com/dashboard.
2. Open **SQL Editor**, paste all of `supabase/schema.sql`, and click **Run**.
3. Open **Connect** and copy the Project URL and publishable key.
4. Copy `.env.example` to `.env.local` and fill in those two values.
5. In **Authentication → URL Configuration**, set the Site URL to `http://localhost:3000` while developing. Add your eventual Vercel URL under Redirect URLs.
6. Restart `npm run dev`. Create an account with an email and password, then sign in. Supabase persists the session in the browser, so the user stays signed in until they explicitly sign out.

By default, Supabase may ask a new user to confirm their email once during account creation. This is a one-time verification, not the sign-in method. You can change that behavior under **Authentication → Providers → Email** in the Supabase dashboard.

The public key is intentionally used in the browser. The SQL enables Row Level Security so every query is limited to the signed-in user's rows. Never put a Supabase service-role key in a `NEXT_PUBLIC_` variable.

## Deploy to Vercel

1. Push this folder to a Git repository.
2. Import that repository at https://vercel.com/new.
3. In the Vercel project settings, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to Production, Preview, and Development environments.
4. Deploy.
5. Add the deployed URL to Supabase **Authentication → URL Configuration** as the Site URL and an allowed Redirect URL.

Vercel detects Next.js automatically; the default build command is `npm run build`.
