# Alderbrook University — Academic & Administrative Portal

A full-stack University Management System built with **Next.js 16 (App Router)**, **TypeScript**, **Prisma 7 + PostgreSQL (`@prisma/adapter-pg`)**, and **Mantine 9 (`@mantine/core`, `@mantine/notifications`, `@tabler/icons-react`)**.

## Core Modules

- **Role-Based Authentication & Access Control**: Scrypt password hashing, signed `HttpOnly` JWT session cookies (`jose`), Next.js 16 `proxy.ts` route protection, and server-side RBAC on every page and API route for **Admin (Registrar)**, **Faculty**, and **Student** portals.
- **Departments & Campus Facilities**: Departmental management with offices/budgets and campus classrooms/labs with seating capacity and accessibility flags.
- **People Directory**: Student admissions, faculty appointments, advisor assignment, academic standing tracking, and search/department filters.
- **Courses, Semesters & Sections**: Multi-term academic calendar, course catalog with prerequisite DAG cycle validation, and conflict-checked section scheduling (prevents room double-booking, instructor overlaps, and room over-capacity).
- **Course Enrollment & Add/Drop**: Real-time eligibility engine enforcing registration windows, seat capacity inside transactions, credit-load limits, prerequisite minimum grades, and student timetable conflicts — with automatic tuition invoice synchronization.
- **Weekly Timetable**: Mon–Sat class schedule view tailored per role (personal schedule for students/faculty, filterable master timetable by room/instructor for admins).
- **Gradebook, GPA & Official Transcripts**: Weighted assessment builder, live batch score entry, final grade posting with automatic academic standing recalculation, credit-weighted term & cumulative GPA (retake-aware), and print-ready official transcripts (`@media print`).
- **Attendance Tracking**: Session-based class attendance (`Present`, `Late`, `Absent`, `Excused` + remarks) with automated attendance rate calculation and <75% at-risk alerts.
- **Tuition, Financial Aid & Payments**: Automated per-credit tuition billing synced to enrollments, scholarships/fees/adjustments, overpayment-guarded payment recording (admin or student self-service), and itemized payment receipts.

## Quick Start (Local Development)

1. Copy `.env.example` to `.env` and set your PostgreSQL `DATABASE_URL` and `AUTH_SECRET`:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies, push schema, seed demo records, and start the dev server:
   ```bash
   npm install
   npm run db:push
   npm run db:seed
   npm run dev
   ```
3. Open [http://localhost:3000](http://localhost:3000).

## Deploying to Vercel

1. Connect `MossaJehad/Uni-system` in Vercel (or run `npx vercel --prod`).
2. Attach a PostgreSQL database from the Vercel Marketplace (Neon, Prisma Postgres, or Supabase) — or set `DATABASE_URL` and `AUTH_SECRET` in Vercel Project Environment Variables.
3. Push the schema and seed initial demo accounts against your production database:
   ```bash
   DATABASE_URL="<your-production-postgres-url>" npm run db:push
   DATABASE_URL="<your-production-postgres-url>" npm run db:seed
   ```

## Seeded Demo Accounts

All seeded accounts use password: `Password123!`

| Role | Email | Notes |
| --- | --- | --- |
| **Registrar Admin** | `admin@alderbrook.edu` | Full administrative access across all modules |
| **Faculty (CS)** | `d.chen@alderbrook.edu` | CS gradebooks, attendance sessions, rosters, advisees |
| **Student (Junior CS)** | `maya.lin@alderbrook.edu` | Dean's List, 3.8+ GPA, Fall 2026 schedule, scholarship & partial payment |
| **Student (Sophomore CS)** | `liam.carter@alderbrook.edu` | Demonstrates live prerequisite enforcement on upper-level CS courses |

## Verification Scripts

```bash
npm run typecheck   # Strict TypeScript check
npm test            # Vitest domain & auth unit tests
npm run build       # Prisma generate + Next.js production build
```
