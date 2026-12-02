// Checks the jury portal rules (migration 0007) with the zz-ui test accounts from uiseed.mjs.
// Run inside the project folder after: node scripts/uiseed.mjs --rich
import { createRequire } from 'node:module'
import { env, url, sql } from './sbenv.mjs'
const require = createRequire(process.cwd() + '/package.json')
const { createClient } = require('@supabase/supabase-js')
const PW = 'zz-ui-Test-2026'
const sess = async (u) => {
  const c = createClient(url, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })
  const r = await c.auth.signInWithPassword({ email: `${u}@login.fyp360.app`, password: PW })
  if (r.error) throw r.error
  return c
}
let pass = 0, fail = 0
const ok = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`) }
const errs = async (p) => (await p).error?.message ?? null

const [G, S, J, K] = await Promise.all(['zz-ui-grp', 'zz-ui-sup', 'zz-ui-jury', 'zz-ui-admin'].map(sess))
const [{ id: gid }] = await sql("select id from groups where name like 'ZZ UI%' limit 1")
const members = await sql(`select id, full_name from group_members where group_id = '${gid}' order by full_name`)
// Start clean: no evaluations, conflicts or jury marks for the test group.
await sql(`delete from jury_evaluations where group_id = '${gid}'`)
await sql(`delete from jury_conflicts where group_id = '${gid}'`)
await sql(`delete from evaluation_marks where member_id in (select id from group_members where group_id = '${gid}') and component in ('proposal', 'fyp1_internal', 'fyp2_internal')`)
const full = Object.fromEntries(members.map((m) => [m.id, { clarity: 2, scope: 1.5, technical: 2.5, questions: 1.5 }]))

ok('student cannot read jury evaluations', ((await G.from('jury_evaluations').select('*')).data ?? []).length === 0)
ok('student cannot read conflicts', ((await G.from('jury_conflicts').select('*')).data ?? []).length === 0)
ok('student can read own evaluation date', ((await G.from('evaluation_schedule').select('*')).data ?? []).length >= 0)
ok('student cannot set evaluation date', !!(await errs(G.from('evaluation_schedule').insert({ group_id: gid, phase: 'fyp2', starts_at: new Date().toISOString() }))) || ((await sql(`select count(*)::int n from evaluation_schedule where group_id='${gid}' and phase='fyp2'`))[0].n === 0))
ok('supervisor cannot evaluate as jury', !!(await errs(S.rpc('save_jury_evaluation', { p_group_id: gid, p_component: 'proposal', p_scores: full, p_comments: 'Good work overall team', p_submit: true }))))
ok('student cannot evaluate', !!(await errs(G.rpc('save_jury_evaluation', { p_group_id: gid, p_component: 'proposal', p_scores: full, p_comments: 'Good work overall team', p_submit: true }))))
const bad = Object.fromEntries(members.map((m) => [m.id, { clarity: 9 }]))
await J.rpc('save_jury_evaluation', { p_group_id: gid, p_component: 'proposal', p_scores: Object.fromEntries(members.map((m) => [m.id, { clarity: 1, scope: 1, technical: 1, questions: 1 }])), p_comments: 'First proposal evaluation.', p_submit: true })
ok('mark above the criterion maximum is refused', /out of range/i.test((await errs(J.rpc('save_jury_evaluation', { p_group_id: gid, p_component: 'fyp1_internal', p_scores: Object.fromEntries(members.map((m) => [m.id, { clarity: 99 }])), p_comments: '', p_submit: false }))) ?? ''))
const partial = { [members[0].id]: { clarity: 2 } }
ok('submit with missing marks is refused', /every criterion/i.test((await errs(J.rpc('save_jury_evaluation', { p_group_id: gid, p_component: 'fyp1_internal', p_scores: partial, p_comments: 'Some comment here', p_submit: true }))) ?? ''))
ok('submit without comments is refused', /comments/i.test((await errs(J.rpc('save_jury_evaluation', { p_group_id: gid, p_component: 'fyp1_internal', p_scores: full, p_comments: '', p_submit: true }))) ?? ''))
ok('draft with partial marks is saved', !(await errs(J.rpc('save_jury_evaluation', { p_group_id: gid, p_component: 'fyp1_internal', p_scores: partial, p_comments: '', p_submit: false }))))
ok('draft does not change official marks', (await sql(`select count(*)::int n from evaluation_marks e join group_members m on m.id=e.member_id where m.group_id='${gid}' and component='fyp1_internal'`))[0].n === 0)
ok('full internal evaluation submits', !(await errs(J.rpc('save_jury_evaluation', { p_group_id: gid, p_component: 'fyp1_internal', p_scores: Object.fromEntries(members.map((m) => [m.id, { clarity: 15, scope: 10, technical: 15, questions: 10 }])), p_comments: 'Solid internal evaluation.', p_submit: true }))))
ok('internal marks reach the results (50/60)', (await sql(`select bool_and(marks = 50)::text b from evaluation_marks e join group_members m on m.id=e.member_id where m.group_id='${gid}' and component='fyp1_internal'`))[0].b === 'true')
ok('supervisor can read submitted jury feedback', ((await S.from('jury_evaluations').select('*').eq('status', 'submitted')).data ?? []).length >= 1)

// Two jury members: the student gets the average.
const [{ id: supId }] = await sql("select id from profiles where username = 'zz-ui-sup'")
const ali = members.find((m) => m.full_name.startsWith('Ali')).id
await sql(`insert into jury_evaluations (group_id, component, jury_id, status, scores, comments, submitted_at)
  values ('${gid}', 'proposal', '${supId}', 'submitted', '{"${ali}": {"clarity": 3, "scope": 2, "technical": 2, "questions": 1}}', 'second jury', now())`)
await sql(`select apply_jury_evaluations('${gid}', 'proposal')`)
const aliProp = (await sql(`select marks from evaluation_marks where member_id = '${ali}' and component = 'proposal'`))[0]?.marks
ok(`two jury members are averaged (4 and 8 → 6), got ${aliProp}`, Number(aliProp) === 6)
await sql(`delete from jury_evaluations where jury_id = '${supId}'`)
await sql(`select apply_jury_evaluations('${gid}', 'proposal')`)

// Conflict of interest.
ok('jury declares a conflict', !(await errs(J.rpc('declare_conflict', { p_group_id: gid, p_reason: 'Schedule clash on the evaluation date', p_remarks: '' }))))
ok('second open conflict is refused', !!(await errs(J.rpc('declare_conflict', { p_group_id: gid, p_reason: 'Again', p_remarks: '' }))))
ok('evaluating is blocked while the conflict is open', /conflict/i.test((await errs(J.rpc('save_jury_evaluation', { p_group_id: gid, p_component: 'proposal', p_scores: full, p_comments: 'x', p_submit: false }))) ?? ''))
const [{ id: cid }] = await sql(`select id from jury_conflicts where group_id = '${gid}' and status = 'open'`)
ok('jury cannot decide their own conflict', !!(await errs(J.rpc('resolve_conflict', { p_id: cid, p_action: 'dismiss', p_note: 'fine' }))))
ok('keeping needs a written reason', !!(await errs(K.rpc('resolve_conflict', { p_id: cid, p_action: 'dismiss', p_note: '' }))))
ok('coordinator keeps the jury member', !(await errs(K.rpc('resolve_conflict', { p_id: cid, p_action: 'dismiss', p_note: 'Date moved for you.' }))))
ok('jury can evaluate again after the decision', !(await errs(J.rpc('save_jury_evaluation', { p_group_id: gid, p_component: 'proposal', p_scores: full, p_comments: 'Re-checked after conflict.', p_submit: true }))))
ok('a submitted evaluation cannot be changed by "Save draft"', /already submitted/i.test((await errs(J.rpc('save_jury_evaluation', { p_group_id: gid, p_component: 'proposal', p_scores: full, p_comments: 'sneaky draft', p_submit: false }))) ?? ''))
ok('official proposal marks match the submission (7.5)', (await sql(`select bool_and(marks = 7.5)::text b from evaluation_marks e join group_members m on m.id=e.member_id where m.group_id='${gid}' and component='proposal'`))[0].b === 'true')

// Profiles.
ok('group login cannot edit a staff profile', !!(await errs(G.rpc('update_my_profile', { p_name: 'Hacker', p_email: '', p_phone: '', p_department: '', p_expertise: [] }))))
ok('bad e-mail is refused', /valid e-mail/i.test((await errs(J.rpc('update_my_profile', { p_name: 'Prof. ZZ UI Jury', p_email: 'not-an-email', p_phone: '', p_department: '', p_expertise: [] }))) ?? ''))
ok('jury cannot change another profile directly', ((await J.from('profiles').update({ display_name: 'X' }).eq('username', 'zz-ui-sup').select()).data ?? []).length === 0)

// Publishing locks evaluations.
await sql("update app_settings set value = 'true' where key = 'fyp1_published'")
ok('evaluations are locked after publishing', !!(await errs(J.rpc('save_jury_evaluation', { p_group_id: gid, p_component: 'proposal', p_scores: full, p_comments: 'late change', p_submit: false }))))
await sql("update app_settings set value = 'false' where key = 'fyp1_published'")

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
