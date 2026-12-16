# Deployment Guide - School Management System

## Target Platform: Cloudflare Workers / Cloudflare Pages

This application is designed for deployment on Cloudflare Pages using Next.js 16 with OpenNext adapter.

## Prerequisites

- Cloudflare account
- Supabase project (PostgreSQL)
- Node.js 18+
- Wrangler CLI (`npm install -g wrangler`)

## Supported Deployment Approaches

### Option 1: Cloudflare Pages (Recommended)

Deploy via Wrangler CLI to Cloudflare Pages:

```bash
# 1. Install Wrangler
npm install -g wrangler

# 2. Authenticate with Cloudflare
wrangler login

# 3. Link your Cloudflare Pages project
wrangler pages project create school-management --production-branch main

# 4. Build the project
npm run build

# 5. Deploy to Cloudflare Pages
npm run deploy:cf
# or for production branch:
npm run deploy:cf:prod
```

### Option 2: Cloudflare Workers with OpenNext

For Workers-specific deployment (not Pages), use `@opennextjs/cloudflare`:

```bash
# Install OpenNext adapter
npm install --save-dev @opennextjs/cloudflare

# Build for Cloudflare
npx opennextjs-cloudflare build

# Deploy
wrangler deploy
```

## Build Configuration

`next.config.ts` is configured for Cloudflare compatibility:
- `cacheComponents` and `partialPrefetching` are **disabled** (not supported on Cloudflare edge runtime)
- `turbopack` is used for CSS processing with Tailwind CSS v4
- `agentFeedback` experimental flag is enabled

## Environment Variables

Set these in your Cloudflare Pages project settings (Settings > Environment variables):

| Variable | Description | Required | Visibility |
|----------|-------------|----------|------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | Yes | Public (client-side) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous key | Yes | Public (client-side) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key | Yes | **Secret** (server-side only) |

### Setting secrets via Wrangler:

```bash
wrangler secret put SUPABASE_SERVICE_ROLE_KEY
wrangler secret put NEXT_PUBLIC_SUPABASE_ANON_KEY
wrangler secret put NEXT_PUBLIC_SUPABASE_URL
```

Or set them in the Cloudflare Pages dashboard.

## Database Migration Instructions

All database schema is managed via Supabase migrations in `supabase/migrations/`:

| Migration | Description |
|-----------|-------------|
| `001_profiles_and_teacher_assignments.sql` | Profiles table, teacher assignments, RLS |
| `002_academic_structure.sql` | Academic sessions, classes, sections, subjects, class_subjects |
| `003_students.sql` | Students table with RLS |
| `004_attendance.sql` | Attendance, attendance_audit, correction_rules |
| `005_examinations.sql` | Examinations, examination_classes, examination_subjects |
| `006_sis_integration.sql` | SIS devices, sync logs for Android integration |
| `007_marks.sql` | Marks entry table with RLS |

### Applying Migrations

**Via Supabase CLI:**

```bash
# Install Supabase CLI
npm install -g supabase

# Login
supabase login

# Link to your project
supabase link --project-ref <your-project-ref>

# Run migrations
supabase db push
```

**Via Supabase Dashboard:**

1. Go to your Supabase project dashboard
2. Navigate to SQL Editor
3. Run each migration file in order (001 through 007)
4. Verify RLS is enabled on all tables

## Production Checklist

- [ ] Supabase project created and configured
- [ ] All 7 migrations applied in order
- [ ] RLS enabled on all tables
- [ ] Environment variables set in Cloudflare Pages
- [ ] `SUPABASE_SERVICE_ROLE_KEY` set as secret (not plain text)
- [ ] Admin account created in Supabase Auth
- [ ] Build succeeds (`npm run build`)
- [ ] Deploy succeeds (`npm run deploy:cf`)
- [ ] Health check passes (`GET /api/health`)

## Troubleshooting

### Build fails on prerendering

Next.js 16 attempts to prerender routes at build time. Routes that access Supabase during prerendering (e.g., `/students`, `/academic-sessions`) will fail because `cookies()` is called outside `<Suspense>`. This is a known Next.js 16 limitation. Workarounds:

1. Set `export const dynamic = "force-dynamic"` on affected pages
2. Wrap data access in `<Suspense>` boundaries
3. Use `export const revalidate = 0` for dynamic routes

### Environment variable not found

Ensure all three variables are set in Cloudflare Pages settings, not just in `.env.local` (which is gitignored and only used locally).

### Service role key exposed

The `SUPABASE_SERVICE_ROLE_KEY` must never be set as `NEXT_PUBLIC_*` variable. It should only be set as a regular (secret) environment variable accessible only to server-side code.

## Rollback

Cloudflare Pages keeps previous deployments. To rollback:

```bash
wrangler pages deployment rollback <deployment-id> --project-name school-management
```

Or use the Cloudflare Pages dashboard to select a previous deployment.

## Backup and Recovery

### Important: Supabase Free Tier Does NOT Include Automatic Backups

The Supabase free tier does not provide automatic database backups. You must configure your own backup strategy.

### Backing Up the Supabase Database

**Option 1: Supabase CLI (Recommended)**

```bash
# Install Supabase CLI
npm install -g supabase

# Login
supabase login

# Link to your project
supabase link --project-ref <your-project-ref>

# Create a backup
supabase db dump --file backup_$(date +%Y%m%d).sql
```

**Option 2: Supabase Dashboard**

1. Go to your Supabase project dashboard
2. Navigate to Settings > Database
3. Scroll to the backups section
4. Enable point-in-time recovery (paid tiers only)
5. For free tier, manually export via SQL Editor:
   - Run `pg_dump` equivalent queries or use the backup/restore UI

**Option 3: pg_dump via connection string**

```bash
pg_dump -h <db-host> -U postgres -d postgres -f backup.sql
```

### What to Back Up

| Data | Frequency | Method |
|------|-----------|--------|
| All tables (students, marks, attendance, etc.) | Daily | `supabase db dump` |
| Supabase Auth users | Weekly | Supabase dashboard export |
| Environment variables | On change | Secure password manager |
| Migration files | On change | Git version control |

### Restoring School Records

**Full database restore:**

```bash
supabase db reset --file backup_20261210.sql
```

**Selective restore (specific tables):**

```bash
# Restore only students table
psql -h <db-host> -U postgres -d postgres -f students_backup.sql --table=students
```

### Exporting Important Data

**Student data export:**

```sql
COPY students TO '/tmp/students_export.csv' WITH CSV HEADER;
```

**Marks data export:**

```sql
COPY marks TO '/tmp/marks_export.csv' WITH CSV HEADER;
```

**Attendance data export:**

```sql
COPY attendance TO '/tmp/attendance_export.csv' WITH CSV HEADER;
```

Or use the application's built-in Excel export feature for students.

### Recovering from Accidental Data Changes

1. **Accidental deletion**: Use `audit_logs` table to identify what was changed and by whom. Restore from backup if needed.
2. **Incorrect marks entry**: Use `audit_logs` to see previous values. Correct via the marks entry interface.
3. **Wrong attendance status**: Use `attendance_audit` table to see change history. Revert via attendance interface.
4. **Corrupted data**: Restore from the most recent backup using `supabase db reset`.

### Disaster Recovery Plan

| Scenario | Recovery Action | RTO (Recovery Time Objective) |
|----------|----------------|-------------------------------|
| Accidental row deletion | Restore from audit_logs or backup | < 1 hour |
| Database corruption | Full restore from backup | < 4 hours |
| Lost environment variables | Re-create in Cloudflare Pages dashboard | < 30 minutes |
| Supabase account compromise | Rotate all keys, re-create service role key | < 2 hours |
| Deployment failure | Rollback to previous Pages deployment | < 15 minutes |

### Backup Schedule Recommendation

- **Daily**: Automated `supabase db dump` via cron job
- **Weekly**: Verify backup integrity by restoring to test project
- **Monthly**: Full disaster recovery drill
- **Before major changes**: Full backup before migrations or deployments

