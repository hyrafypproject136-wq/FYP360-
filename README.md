# KIET FYP360

Final Year Project management portal for KIET: coordinator, supervisor, jury and student-group portals, built with React + Vite and Supabase.
The look follows the KIET academic design (navy sidebar, orange accents, white cards). The backend and workflow come from FYP360 V0.1.

## Database ER diagram

[![FYP360 ER diagram](docs/erd.png)](docs/erd.png)

**Download:** [PNG image](docs/erd.png) · [SVG (sharp at any zoom)](docs/erd.svg) · [Table details](SCHEMA.md)

## Portals
- **FYP Coordinator:** dashboard with setup steps, groups (default 4 members, one shared login), students, staff accounts, supervisor and jury assignment, disqualify / dissolve, proposals, deliverables and deadlines, **evaluation schedule**, results and publishing, change requests, **jury conflicts**, password requests, announcements, activity log, settings.
- **Supervisor:** dashboard, my groups, proposal reviews, class meetings and attendance marks, declaration, submission reviews, project dossier with jury feedback, settings.
- **Jury member:** dashboard, assigned projects, **project dossier**, **rubric evaluation form** (draft → submit, marks per student), my evaluations, conflict-of-interest declaration, change requests, settings.
- **Student group:** dashboard and journey, 3 proposals (abstract 200–250 words + APIs), uploads (documents 20 MB, video 50 MB, late uploads blocked), meetings, change requests, results, announcements.

## Marks
| Phase | Parts | Total |
|---|---|---|
| FYP-1 | Advisor 30 + Proposal defence 10 + Internal 60, then ×0.4 | 40 |
| FYP-2 | Advisor 10 + Internal 30 + External 20 | 60 |

Pass = total ≥ 60 **and** FYP-2 ≥ 36. Jury rubric: clarity 30%, problem & scope 20%, technical 30%, questions 20% of each component; with several jury members each student gets the average.

## Run it
```bash
npm install
cp .env.example .env.local   # add your Supabase URL and anon key
npm run dev                  # http://localhost:3002
```
Testing steps: [TESTING.md](TESTING.md)

## Tech
React 19 · TypeScript · Vite · Tailwind CSS v4 · Supabase (PostgreSQL, Auth, Storage, Edge Functions, Row Level Security)
