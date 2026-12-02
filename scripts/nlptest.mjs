// Checks the AI / NLP rules (migration 0009 + nlp-analyze) with the zz-ui test accounts.
// Run inside the project folder after: node scripts/uiseed.mjs --rich
import { createRequire } from 'node:module'
import { env, url, sql } from './sbenv.mjs'
const require = createRequire(process.cwd() + '/package.json')
const { createClient } = require('@supabase/supabase-js')
const sess = async (u) => {
  const c = createClient(url, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })
  const r = await c.auth.signInWithPassword({ email: `${u}@login.fyp360.app`, password: 'zz-ui-Test-2026' })
  if (r.error) throw r.error
  return c
}
let pass = 0, fail = 0
const ok = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`) }
const fnErr = async (c, body) => { const { error } = await c.functions.invoke('nlp-analyze', { body }); if (!error) return null; try { return (await error.context.json()).error } catch { return error.message } }

const [G, S, J, K] = await Promise.all(['zz-ui-grp', 'zz-ui-sup', 'zz-ui-jury', 'zz-ui-admin'].map(sess))
const [{ id: gid }] = await sql("select id from groups where name like 'ZZ UI%'")
const [{ id: other }] = await sql("select id from groups where name not like 'ZZ UI%' and status = 'active' limit 1")

ok('student cannot browse the archive', ((await G.from('project_archive').select('id').limit(5)).data ?? []).length === 0)
ok('staff can browse the archive', ((await S.from('project_archive').select('id').limit(5)).data ?? []).length === 5)
ok('student cannot add to the archive', !!(await G.from('project_archive').insert({ title: 'ZZ UI hack' })).error)
ok('supervisor cannot add to the archive', !!(await S.from('project_archive').insert({ title: 'ZZ UI hack 2' })).error)
ok('student sees only own analyses', ((await G.from('proposal_analysis').select('group_id')).data ?? []).every((r) => r.group_id === gid))
ok('student cannot analyse another group', /cannot analyse/i.test((await fnErr(G, { action: 'analyze_group', group_id: other })) ?? ''))
ok('student cannot embed the archive', /coordinator/i.test((await fnErr(G, { action: 'embed_archive' })) ?? ''))
ok('jury cannot embed the archive', /coordinator/i.test((await fnErr(J, { action: 'embed_archive' })) ?? ''))
ok('student cannot update staff profiles', /staff/i.test((await fnErr(G, { action: 'embed_staff' })) ?? ''))
ok('signed-out call is refused', /sign in/i.test((await fnErr(createClient(url, env.VITE_SUPABASE_ANON_KEY), { action: 'analyze_group', group_id: gid })) ?? ''))
ok('student cannot see recommendations', !!(await G.rpc('recommend_staff', { p_group_id: gid })).error)
ok('supervisor cannot see recommendations', !!(await S.rpc('recommend_staff', { p_group_id: gid })).error)
ok('coordinator sees recommendations', ((await K.rpc('recommend_staff', { p_group_id: gid })).data ?? []).length > 0)
ok('vectors cannot be read through the nearest-match function', !!(await G.rpc('nlp_neighbours', { p_embedding: '[0]', p_exclude_group: gid, p_k: 1 })).error)
ok('student cannot read staff vectors', ((await G.from('staff_embeddings').select('profile_id')).data ?? []).length === 0)

// Analysis results
ok('group analysis runs', !(await fnErr(G, { action: 'analyze_group', group_id: gid })))
const rows = await sql(`select max_score, jsonb_array_length(matches) m, jsonb_array_length(feedback) f, array_length(keywords,1) k from proposal_analysis where group_id='${gid}'`)
ok('each idea has a score, matches, feedback and key terms', rows.length >= 1 && rows.every((r) => r.max_score >= 0 && r.m > 0 && r.f > 0 && r.k > 0))

// High-similarity approval rule
await sql(`update groups set proposal_status = 'supervisor_endorsed' where id = '${gid}'`)
const [{ id: pid }] = await sql(`select id from proposals where group_id = '${gid}' order by slot limit 1`)
await sql(`update proposal_analysis set max_score = 90 where proposal_id = '${pid}'`)
ok('approving a 90% similar idea without a reason is refused', /similar/i.test((await K.rpc('coordinator_decide_proposals', { p_group_id: gid, p_decision: 'approve', p_proposal_id: pid, p_comment: '' })).error?.message ?? ''))
ok('approving it with a written reason works', !(await K.rpc('coordinator_decide_proposals', { p_group_id: gid, p_decision: 'approve', p_proposal_id: pid, p_comment: 'Different users and a new method.' })).error)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
