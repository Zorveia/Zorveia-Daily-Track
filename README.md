# Zorveia Daily Purchase Log

A Next.js App Router + Tailwind CSS + Supabase PostgreSQL application for tracking daily e-commerce purchases, managing Suppliers & Products (including Excel/CSV bulk import), exporting CSV and Supplier-Wise PDF reports, and automatically backing up downloaded PDFs to Google Drive.

## 1. Environment Variables

Copy `.env.example` to `.env.local` (for local development) and set the same variables in **Vercel Project Settings → Environment Variables**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key

GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
GOOGLE_OAUTH_COOKIE_SECRET=optional-random-32-char-secret
```

> `GOOGLE_CLIENT_SECRET`, access tokens, and refresh tokens are strictly server-side (stored in an encrypted `httpOnly` cookie) and are never exposed to frontend code.

## 2. Supabase Setup

Run `supabase/schema.sql` in your Supabase project's **SQL Editor** to create the `purchases`, `suppliers`, and `products` tables and RLS policies.

## 3. Google Cloud OAuth & Drive API Setup

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Go to **APIs & Services → Library**, search for **Google Drive API**, and click **Enable**.
3. Go to **Google Auth Platform → Branding / Audience** (or **OAuth consent screen**):
   - Choose **External** (or Internal for Google Workspace) and fill in App Name (`Zorveia Daily Track`).
   - Add scopes: `https://www.googleapis.com/auth/drive.file`, `openid`, `email`.
   - If in **Testing** mode, add your Gmail address under **Test users**.
4. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Authorized JavaScript origins:
     - `http://localhost:3000`
     - `https://zorveia-daily-track.vercel.app`
   - Authorized redirect URIs:
     - `http://localhost:3000/api/google-drive/callback`
     - `https://zorveia-daily-track.vercel.app/api/google-drive/callback`
5. Copy the **Client ID** and **Client Secret** into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

### Using Google Drive Backup

- Open the **Settings** tab in the app and click **Connect Google Drive**.
- Choose or create your destination folder (note: under the minimal `drive.file` scope, Google Drive allows uploading to folders created by the app—use **Create App Folder** in Settings for guaranteed access, or paste any app-accessible Drive folder URL/ID).
- When you click **Download PDF**, the report downloads locally and automatically uploads as `Expense_Report_YYYY-MM-DD.pdf` (or `Expense_Report_YYYY-MM-DD_to_YYYY-MM-DD.pdf`) to your selected Drive folder. If an upload fails, the local PDF still downloads and a **Retry Upload** button is shown.
