# School Management System

A comprehensive school management system for a single school in Pakistan. Built with Next.js, TypeScript, Tailwind CSS, shadcn/ui, Supabase, and designed for Cloudflare Workers deployment.

## Features

- **Students**: Manage student records with roll numbers, SIS IDs, and session-wise enrollment
- **Teachers**: Teacher accounts with role-based access control
- **Academic Sessions**: Manage school years and terms
- **Classes & Sections**: Organize students into classes and sections
- **Subjects**: Manage subjects with teacher assignments
- **Attendance**: Daily attendance tracking (Present/Absent/Leave)
- **Examinations**: Create examinations with subjects and maximum marks
- **Marks**: Enter and manage examination marks per subject per student
- **Results**: View student results and report cards
- **Results**: View student results and report cards
- **Reports & Analytics**: School-wide analytics and reports
- **SIS Integration**: Secure APIs for Android app integration with Punjab School SIS

## Technology Stack

- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS, shadcn/ui
- **Database**: Supabase PostgreSQL
- **Authentication**: Supabase Auth
- **Security**: Supabase Row Level Security (RLS)
- **Hosting**: Cloudflare Workers

## Project Structure

```
app/
  (dashboard)/          # Protected dashboard routes
    layout.tsx          # Sidebar navigation layout
    dashboard/          # Dashboard overview
    students/           # Student management
    teachers/           # Teacher management
    classes/            # Class & section management
    sections/           # Section management
    subjects/           # Subject management
    teacher-assignments/# Teacher assignments
    attendance/         # Attendance tracking
    examinations/       # Examination management
    results/            # Results
    marks/              # Marks entry
    reports/            # Reports and analytics
    settings/           # System settings
  login/                # Login page
  api/health/           # Supabase connectivity health check
lib/
  supabase/             # Supabase client setup
    server.ts           # Server client (createServerClient + service client)
    client.ts           # Browser client (createBrowserClient)
    index.ts            # Re-export
components/
  ui/                   # shadcn/ui components
types/
  index.ts              # Shared TypeScript interfaces
hooks/
  index.ts              # Shared hooks
```

## Getting Started

### Prerequisites

- Node.js 18+
- npm
- Supabase account

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd school-management

# Install dependencies
npm install

# Copy environment variables
cp .env.example .env.local

# Edit .env.local with your Supabase credentials
```

### Environment Variables

Create a `.env.local` file with:

```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
```

### Database Setup

1. Create a new Supabase project
2. Run the database migrations (see DATABASE_SCHEMA.md)
3. Enable Row Level Security on all tables
4. Configure authentication providers if needed

### Development

```bash
npm run dev
```

Open http://localhost:3000

### Supabase Connection Test

Verify Supabase is reachable from the server without exposing credentials:

```bash
curl http://localhost:3000/api/health
```

Expected response:

```json
{ "status": "ok", "message": "Supabase reachable" }
```

### Production Build

```bash
npm run build
npm run start
```

### Cloudflare Pages Deployment

```bash
npm install -g wrangler
wrangler login
npm run build
npm run deploy:cf
```

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed instructions.

## User Roles

### Admin
Complete access to all system features including user management, system settings, and reports.

### Teacher
Limited access to assigned classes, subjects, attendance marking, and marks entry.

## Security

- All data access is protected by Supabase Row Level Security (RLS)
- Teachers can only access their assigned classes and subjects
- Admin can access all data
- Service role key is never exposed to client-side code
- Audit trails maintained for all data modifications

## License

MIT
