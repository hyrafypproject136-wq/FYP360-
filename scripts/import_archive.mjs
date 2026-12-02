// Loads data/fyp-archive.json into project_archive (skips titles already there).
// Then the coordinator presses "Generate AI vectors" on the Past projects page (or pass --embed with a coordinator login).
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { env, url, sql } from './sbenv.mjs'
const rows = JSON.parse(fs.readFileSync('data/fyp-archive.json', 'utf8'))
const q = (s) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`)
const arr = (a) => `array[${(a ?? []).map(q).join(',')}]::text[]`
let added = 0
for (let i = 0; i < rows.length; i += 50) {
  const values = rows.slice(i, i + 50).map((r) => `(${q(r.title)}, ${q(r.summary ?? '')}, ${q(r.domain ?? '')}, ${arr(r.tech)}, ${r.year ?? 'null'}, ${q(r.institution ?? '')}, ${q(r.source_url)})`).join(',\n')
  const res = await sql(`insert into project_archive (title, summary, domain, tech, year, institution, source_url) values ${values}
    on conflict ((lower(title))) do nothing returning id`)
  added += res.length
}
console.log(`added ${added} of ${rows.length} past projects`)
const login = process.argv.indexOf('--embed')
if (login > -1) {
  const [user, pass] = [process.argv[login + 1], process.argv[login + 2]]
  const require = createRequire(process.cwd() + '/package.json')
  const { createClient } = require('@supabase/supabase-js')
  const c = createClient(url, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })
  const s = await c.auth.signInWithPassword({ email: `${user}@login.fyp360.app`, password: pass })
  if (s.error) throw s.error
  for (;;) {
    const { data, error } = await c.functions.invoke('nlp-analyze', { body: { action: 'embed_archive', limit: 6 } })
    if (error) throw new Error((await error.context?.text?.()) ?? error.message)
    console.log(`vectors: +${data.done}, ${data.remaining} left`)
    if (!data.remaining || !data.done) break
  }
}
