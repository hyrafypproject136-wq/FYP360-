# How to test KIET FYP360

## 1. Open the app
```bash
cd /Users/talha/Desktop/0.111/FYP360-Final && npm run dev
```
Open **http://localhost:3002**. On the login card, first pick your role (Student, Supervisor, Jury Member, FYP Coordinator).

Tip: use one normal window and private (incognito) windows, so each role stays signed in.

## 2. Admin setup (normal window)
1. Sign in as **hajra** (password = `FIRST_ADMIN_PASSWORD` in `.env.local`).
2. **Staff accounts** → create 1 **Supervisor** and 1 **Jury**. Write down each password (shown once).
3. **Students** → add 2–3 students.
4. **Groups** → create a group, add the students, choose a **lead**, assign the supervisor and jury, then **create the group login** (write it down).
5. **Submissions** → **New deliverable** "FYP-1 report", deadline a few days ahead.
6. **Announcements** → post one test message.

## 3. Student (private window 1)
1. Sign in with the **group login**.
2. **Proposals** → write 3 ideas (abstract 200–250 words + "APIs used"), then submit.
3. **Submissions** → upload a PDF.
4. **Change requests** → send one.
5. **Announcements** → your message should be there.

## 4. Supervisor (private window 2)
1. **Proposal reviews** → recommend one idea.
2. **Submission reviews** → open the PDF → **Changes** with a comment.
3. **Class meetings** → record a meeting (present/absent + mark /100) → **Sign declaration**.

## 5. Student again
- Upload the file again (allowed because changes were requested).

## 6. Supervisor, then Jury
- Supervisor: **approve** the new upload.
- Jury: **Evaluation marks** → proposal (/10) + internal (/60). **Change requests** → approve with a comment.

## 6b. Jury portal (new KIET screens)
- **Assigned projects** → **View project** opens the dossier (overview, approved proposal, team, milestones, documents).
- **Evaluate** → give each student marks on the 4 rubric criteria (or tick *Absent*), use **Copy to all**, write comments, **Save draft**, then **Submit evaluation**.
- **My evaluations** lists them; you can **Submit changes** until results are published.
- **Declare conflict of interest** on the dossier → coordinator decides under **Jury conflicts**.

## 7. Admin again
- **Evaluation schedule** → set a date and venue for each group (shown on every dashboard).
1. **Proposals** → approve the recommended idea.
2. **Change requests** → final approval.
3. **Results** → check the numbers → **Publish FYP-1**.
4. Student window → **Results** shows marks and every step.

## 7b. AI features (NLP)
- **Student → Proposals:** press **Check originality**. Each idea gets a similarity badge; open an idea to see the closest projects, shared terms and suggestions. Copy a past project's title (e.g. "AI Medical Chatbot") to see a high score.
- **Supervisor → Proposal reviews** and **Coordinator → Proposals → a group:** the same AI panel, plus **Similarity report** (print / save as PDF).
- **Coordinator:** approving an idea at 70 %+ asks for a written reason.
- **Coordinator → Groups → a group → AI recommendation:** press **Update staff profiles**; staff are ranked by expertise match (staff add expertise in Settings).
- **Coordinator → AI insights → Risk monitor** and **Past projects** (CSV import, Generate AI vectors).

## 8. FYP-2 (optional)
- Admin → **Settings** → "Phase running now" = **FYP-2**.
- Repeat meetings + jury marks for FYP-2.
- Admin → **Results → your group** → enter **External** mark → publish FYP-2.
- **Final** tab shows Pass or Fail.

## Rules built in
- FYP-1 = Advisor 30 + Proposal 10 + Internal 60 → ×0.4 = /40
- FYP-2 = Advisor 10 + Internal 30 + External 20 = /60
- Pass = total ≥ 60 **and** FYP-2 ≥ 36
- Uploads: documents 20 MB, video 50 MB. Late uploads blocked (unless changes requested or the admin gives an extension).
- 2 absences allowed per student per phase; more flags the student for the admin.

## Developer scripts (run inside `V0.1`)
| Command | What it does |
|---|---|
| `node scripts/jurytest.mjs` | 28 checks for the jury portal (run after `uiseed.mjs --rich`) |
| `node scripts/nlptest.mjs` | 19 checks for the AI features (run after `uiseed.mjs --rich`) |
| `node scripts/import_archive.mjs` | Loads `data/fyp-archive.json` into the past projects archive |
| `node scripts/fulltest.mjs` | 55 automatic database checks, then cleans up after itself |
| `node scripts/uiseed.mjs --rich` | Loads ready-made test accounts (`zz-ui-…`) and a full dummy workflow |
| `node scripts/uiseed.mjs --clean` | Removes that test data |
| `node scripts/apply.mjs <file.sql>` | Applies a migration to Supabase |

Everything you create is saved in the real database. Delete test data when you are done.
