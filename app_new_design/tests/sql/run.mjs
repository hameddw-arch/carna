// Local SQL security tests on PGlite (no Docker / no production DDL — see DECISIONS.md).
// Loads docs/live-schema.sql (live baseline), simulates Supabase roles, auth.uid() and
// default privileges, applies supabase/migrations/14..19, then checks the rules.
// Run: node tests/sql/run.mjs
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = p => readFileSync(join(root, p), 'utf8')

const db = new PGlite()

const PRELUDE = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
create schema auth;
create table auth.users (id uuid primary key, phone text);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
create function public.uuid_generate_v4() returns uuid language sql as $$ select gen_random_uuid() $$;
`

// Supabase grants these by default on objects created later by postgres in public.
const SUPABASE_DEFAULTS = `
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`

const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
const ADMIN = '00000000-0000-0000-0000-0000000000ad'
const S = '00000000-0000-0000-0000-0000000000c1'
const L_ACTIVE = '00000000-0000-0000-0000-0000000000e1'
const L_PENDING = '00000000-0000-0000-0000-0000000000e2'

let passed = 0
const failures = []

/** Run sql as a role (anon | authenticated) with an optional user id, inside a rolled-back transaction unless keep. */
async function as(role, uid, sql, params = [], { keep = false } = {}) {
  await db.exec('begin')
  try {
    await db.query(`select set_config('role', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [role, uid ?? ''])
    const res = await db.query(sql, params)
    await db.exec(keep ? 'commit' : 'rollback')
    return res
  } catch (e) {
    await db.exec('rollback')
    throw e
  }
}

async function test(name, fn) {
  try {
    await fn()
    passed++
    console.log(`  ✓ ${name}`)
  } catch (e) {
    failures.push(name)
    console.log(`  ✗ ${name}\n      ${e.message}`)
  }
}

async function expectError(promise, pattern) {
  try {
    await promise
  } catch (e) {
    if (pattern && !new RegExp(pattern, 'i').test(e.message)) {
      throw new Error(`expected error /${pattern}/, got: ${e.message}`)
    }
    return
  }
  throw new Error(`expected error /${pattern ?? '.*'}/, but it succeeded`)
}

function eq(actual, expected, label = 'value') {
  if (String(actual) !== String(expected)) throw new Error(`${label}: expected ${expected}, got ${actual}`)
}

const scalar = async (...args) => {
  const r = await as(...args)
  return r.rows[0] ? Object.values(r.rows[0])[0] : undefined
}

// ---------------------------------------------------------------------------
console.log('Loading schema and migrations…')
await db.exec(PRELUDE)
await db.exec(read('docs/live-schema.sql'))
await db.exec(SUPABASE_DEFAULTS)
// docs/live-schema.sql predates migrations 24/28/29 and the rental tables;
// add only what listings_guard (as re-created in 46) and admin_broadcast read.
await db.exec(`
  alter table public.listings add column if not exists price_needs_review boolean not null default false;
  alter table public.listings add column if not exists price_legacy_old_syp numeric;
  alter table public.listings add column if not exists inspected_at timestamptz;
  alter table public.listings add column if not exists bumped_at timestamptz;
  create table if not exists public.rental_offices (id uuid primary key default gen_random_uuid(), owner_user_id uuid references public.users(id), status text not null default 'pending');
`)
for (const m of ['14_security_baseline.sql', '15_wallet_rpcs.sql', '16_listing_views.sql', '17_page_view_events.sql', '18_admin_revenue.sql', '19_search_filter_events.sql', '42_web_push.sql', '44_listing_reports.sql', '46_admin_listing_review_broadcast.sql']) {
  try {
    await db.exec(read(`supabase/migrations/${m}`))
    console.log(`  applied ${m}`)
  } catch (e) {
    console.error(`  FAILED ${m}: ${e.message}`)
    process.exit(1)
  }
}

// Seed (as postgres)
await db.exec(`
  insert into auth.users (id, phone) values ('${A}', '+963900000001'), ('${B}', '+963900000002'), ('${ADMIN}', '+963900000003');
  update public.users set is_admin = true where id = '${ADMIN}';
  update public.users set name = 'Alice' where id = '${A}';
  insert into public.services (id, name, city, user_id, status) values ('${S}', 'ورشة', 'دمشق', '${A}', 'active');
  insert into public.listings (id, user_id, title, price, city, status) values
    ('${L_ACTIVE}', '${A}', 'active car', 1000, 'دمشق', 'active'),
    ('${L_PENDING}', '${A}', 'pending car', 1000, 'دمشق', 'pending');
`)

console.log('\nusers / profiles')
await test('anon cannot read users', () => expectError(as('anon', null, 'select * from public.users'), 'permission denied'))
await test('anon reads public_profiles without phone', async () => {
  const r = await as('anon', null, 'select * from public.public_profiles')
  eq(r.rows.length, 3, 'rows')
  if ('phone' in r.rows[0] || 'wallet_balance' in r.rows[0]) throw new Error('private column exposed')
})
await test('anon cannot update via public_profiles', () =>
  expectError(as('anon', null, `update public.public_profiles set name = 'x'`), 'permission denied'))
await test('authenticated cannot update via public_profiles', () =>
  expectError(as('authenticated', B, `update public.public_profiles set name = 'x'`), 'permission denied'))
await test('user sees only own users row', async () => eq(await scalar('authenticated', B, 'select count(*) from public.users'), 1))
await test('user cannot change own wallet_balance', () =>
  expectError(as('authenticated', B, `update public.users set wallet_balance = 999 where id = '${B}'`), 'permission denied'))
await test('user cannot make self admin', () =>
  expectError(as('authenticated', B, `update public.users set is_admin = true where id = '${B}'`), 'permission denied'))
await test('user can change own name', async () => {
  const r = await as('authenticated', B, `update public.users set name = 'Bob' where id = '${B}' returning name`)
  eq(r.rows.length, 1, 'updated rows')
})
await test('user cannot call admin_set_user_admin', () =>
  expectError(as('authenticated', B, `select public.admin_set_user_admin('${B}', true)`), 'admin'))

console.log('\nlistings')
await test('anon sees only active listings', async () => eq(await scalar('anon', null, 'select count(*) from public.listings'), 1))
await test('owner sees own pending listing', async () => eq(await scalar('authenticated', A, 'select count(*) from public.listings'), 2))
await test('insert with status=active is forced to pending', async () =>
  eq(await scalar('authenticated', B, `insert into public.listings (user_id, title, price, city, status, views) values ('${B}', 't', 1, 'x', 'active', 500) returning status || ':' || views`), 'pending:0'))
await test('insert for another user is rejected', () =>
  expectError(as('authenticated', B, `insert into public.listings (user_id, title, price, city) values ('${A}', 't', 1, 'x')`), 'row-level security'))
await test('owner cannot self-approve listing', () =>
  expectError(as('authenticated', A, `update public.listings set status = 'active' where id = '${L_PENDING}'`)))
await test('other user cannot update listing', async () =>
  eq((await as('authenticated', B, `update public.listings set title = 'hacked' where id = '${L_ACTIVE}'`)).affectedRows, 0, 'affected'))
await test('admin can approve listing', async () =>
  eq((await as('authenticated', ADMIN, `update public.listings set status = 'active' where id = '${L_PENDING}'`)).affectedRows, 1, 'affected'))
await test('get_listing_contact returns phone for active listing', async () =>
  eq(await scalar('anon', null, `select public.get_listing_contact('${L_ACTIVE}')`), '+963900000001'))
await test('get_listing_contact honours hide_phone', async () => {
  await db.exec(`update public.listings set hide_phone = true where id = '${L_ACTIVE}'`)
  const v = await scalar('anon', null, `select public.get_listing_contact('${L_ACTIVE}')`)
  await db.exec(`update public.listings set hide_phone = false where id = '${L_ACTIVE}'`)
  eq(v, 'null')
})
await test('anon increments views once via RPC', async () => {
  await as('anon', null, `select public.increment_listing_views('${L_ACTIVE}')`, [], { keep: true })
  eq(await scalar('anon', null, `select views from public.listings where id = '${L_ACTIVE}'`), 1)
})
await test('views RPC ignores non-active listings', async () => {
  await as('anon', null, `select public.increment_listing_views('${L_PENDING}')`, [], { keep: true })
  eq((await db.query(`select views from public.listings where id = '${L_PENDING}'`)).rows[0].views, 0)
})

console.log('\nwallet')
await test('direct insert into wallet_transactions is denied', () =>
  expectError(as('authenticated', B, `insert into public.wallet_transactions (user_id, amount, type) values ('${B}', 100, 'credit')`), 'permission denied'))
await test('anon cannot request top-up', () =>
  expectError(as('anon', null, `select public.request_wallet_topup(20, 'syriatel')`), 'permission denied'))
await test('top-up below minimum is rejected', () =>
  expectError(as('authenticated', B, `select public.request_wallet_topup(2, 'syriatel')`), 'AMOUNT_OUT_OF_RANGE'))
let txB
await test('user requests top-up', async () => {
  txB = await scalar('authenticated', B, `select public.request_wallet_topup(20, 'syriatel', 'ref')`, [], { keep: true })
  if (!txB) throw new Error('no tx id')
})
await test('user cannot approve own top-up', () =>
  expectError(as('authenticated', B, `select public.approve_wallet_topup('${txB}')`), 'admin only'))
await test('admin approves top-up once', async () => {
  eq(await scalar('authenticated', ADMIN, `select public.approve_wallet_topup('${txB}')`, [], { keep: true }), '20.00', 'balance')
  await expectError(as('authenticated', ADMIN, `select public.approve_wallet_topup('${txB}')`), 'TX_NOT_PENDING')
})
await test('user notified of approval', async () =>
  eq(await scalar('authenticated', B, `select count(*) from public.notifications where type = 'wallet_topup_approved'`), 1))
await test('admin rejects a top-up', async () => {
  const tx = await scalar('authenticated', B, `select public.request_wallet_topup(50, 'mtn')`, [], { keep: true })
  await as('authenticated', ADMIN, `select public.reject_wallet_topup('${tx}', 'no transfer')`, [], { keep: true })
  eq(await scalar('authenticated', B, `select type || ':' || reject_reason from public.wallet_transactions where id = '${tx}'`), 'rejected:no transfer')
})
await test('balance cannot go negative', () =>
  expectError(db.query(`update public.users set wallet_balance = -1 where id = '${B}'`), 'users_wallet_balance_nonnegative'))

console.log('\nplans / purchase_plan')
const planId = async code => (await db.query(`select id from public.plans where code = $1`, [code])).rows[0].id
await test('anon reads plans', async () => eq(await scalar('anon', null, 'select count(*) from public.plans'), 8))
await test('anon cannot insert plans', () =>
  expectError(as('anon', null, `insert into public.plans (audience, code, name_ar, price_usd) values ('workshop','x','x',0)`), 'permission denied'))
await test('purchase with no balance fails', async () =>
  expectError(as('authenticated', A, `select public.purchase_plan('${await planId('ws_featured')}', 'workshop', '${S}')`), 'INSUFFICIENT_FUNDS'))
await test('non-owner cannot buy for a workshop', async () =>
  expectError(as('authenticated', B, `select public.purchase_plan('${await planId('ws_featured')}', 'workshop', '${S}')`), 'NOT_OWNER'))
await test('owner buys plan: charged from DB price, tier updated', async () => {
  const tx = await scalar('authenticated', A, `select public.request_wallet_topup(30, 'bank')`, [], { keep: true })
  await as('authenticated', ADMIN, `select public.approve_wallet_topup('${tx}')`, [], { keep: true })
  const res = await scalar('authenticated', A, `select public.purchase_plan('${await planId('ws_featured')}', 'workshop', '${S}')`, [], { keep: true })
  eq(Number(res.balance), 20, 'balance')
  eq((await db.query(`select subscription_tier from public.services where id = '${S}'`)).rows[0].subscription_tier, 'premium', 'tier')
  eq(await scalar('authenticated', A, `select count(*) from public.subscriptions where status = 'active'`), 1, 'active subs')
  eq(await scalar('authenticated', A, `select count(*) from public.wallet_transactions where type = 'debit' and amount = 10`), 1, 'debit rows')
})
await test('owner cannot set subscription_tier directly', async () => {
  await as('authenticated', A, `update public.services set subscription_tier = 'حصري', verified = true where id = '${S}'`, [], { keep: true })
  const r = (await db.query(`select subscription_tier, verified from public.services where id = '${S}'`)).rows[0]
  eq(`${r.subscription_tier}:${r.verified}`, 'premium:false', 'tier:verified')
})

console.log('\npage_view_events')
await test('anon records a page view', async () =>
  eq((await as('anon', null, `insert into public.page_view_events (page_path) values ('/browse')`, [], { keep: true })).affectedRows, 1, 'inserted'))
await test('authenticated records a page view', async () =>
  eq((await as('authenticated', A, `insert into public.page_view_events (page_path) values ('/browse')`, [], { keep: true })).affectedRows, 1, 'inserted'))
await test('anon cannot read page views', () => expectError(as('anon', null, 'select * from public.page_view_events'), 'permission denied'))
await test('user sees no page views', async () => eq(await scalar('authenticated', A, 'select count(*) from public.page_view_events'), 0))
await test('user cannot update or delete page views', async () => {
  await expectError(as('authenticated', A, `update public.page_view_events set page_path = '/x'`), 'permission denied')
  await expectError(as('anon', null, 'delete from public.page_view_events'), 'permission denied')
})
await test('anon cannot set created_at', () =>
  expectError(as('anon', null, `insert into public.page_view_events (page_path, created_at) values ('/a', now() - interval '1 year')`), 'permission denied'))
await test('invalid page_path is rejected', () =>
  expectError(as('anon', null, `insert into public.page_view_events (page_path) values ('javascript:x')`), 'check constraint'))
await test('user cannot call page_view_counts', () =>
  expectError(as('authenticated', A, 'select * from public.page_view_counts()'), 'admin only'))
await test('admin reads aggregated page views', async () => {
  const r = await as('authenticated', ADMIN, 'select * from public.page_view_counts()')
  eq(`${r.rows[0].page_path}:${r.rows[0].count}`, '/browse:2', 'path:count')
})

console.log('\nsearch_events / filter_events')
await test('anon records searches', async () => {
  await as('anon', null, `insert into public.search_events (search_term, results_count) values ('Kia', 3)`, [], { keep: true })
  await as('authenticated', A, `insert into public.search_events (search_term) values (' kia ')`, [], { keep: true })
})
await test('anon records filters', async () => {
  await as('anon', null, `insert into public.filter_events (filter_type, filter_value) values ('city', 'دمشق')`, [], { keep: true })
  await as('authenticated', B, `insert into public.filter_events (filter_type, filter_value) values ('city', 'دمشق')`, [], { keep: true })
})
await test('anon cannot read search/filter events', async () => {
  await expectError(as('anon', null, 'select * from public.search_events'), 'permission denied')
  await expectError(as('anon', null, 'select * from public.filter_events'), 'permission denied')
})
await test('user sees no search/filter rows', async () => {
  eq(await scalar('authenticated', A, 'select count(*) from public.search_events'), 0, 'search rows')
  eq(await scalar('authenticated', A, 'select count(*) from public.filter_events'), 0, 'filter rows')
})
await test('user cannot update or delete events', async () => {
  await expectError(as('authenticated', A, `update public.search_events set search_term = 'x'`), 'permission denied')
  await expectError(as('authenticated', A, 'delete from public.filter_events'), 'permission denied')
})
await test('anon cannot set created_at on events', () =>
  expectError(as('anon', null, `insert into public.search_events (search_term, created_at) values ('a', now())`), 'permission denied'))
await test('empty or oversized values are rejected', async () => {
  await expectError(as('anon', null, `insert into public.search_events (search_term) values ('   ')`), 'check constraint')
  await expectError(as('anon', null, `insert into public.filter_events (filter_type, filter_value) values ('city', repeat('x', 201))`), 'check constraint')
})
await test('user cannot call search/filter aggregates', async () => {
  await expectError(as('authenticated', A, 'select * from public.search_term_counts()'), 'admin only')
  await expectError(as('authenticated', A, 'select * from public.filter_usage_counts()'), 'admin only')
})
await test('admin reads aggregated searches (case/space-insensitive)', async () => {
  const r = await as('authenticated', ADMIN, 'select * from public.search_term_counts()')
  eq(`${r.rows[0].search_term}:${r.rows[0].count}`, 'kia:2', 'term:count')
})
await test('admin reads aggregated filters', async () => {
  const r = await as('authenticated', ADMIN, 'select * from public.filter_usage_counts()')
  eq(`${r.rows[0].filter_type}:${r.rows[0].filter_value}:${r.rows[0].count}`, 'city:دمشق:2', 'type:value:count')
})

console.log('\nadmin revenue')
await test('user cannot read revenue', () => expectError(as('authenticated', A, 'select public.admin_revenue_usd()'), 'admin only'))
await test('anon cannot read revenue', () => expectError(as('anon', null, 'select public.admin_revenue_usd()'), 'permission denied'))
await test('revenue = sum of plan debits only (not top-ups)', async () =>
  eq(Number(await scalar('authenticated', ADMIN, 'select public.admin_revenue_usd()')), 10, 'revenue'))

console.log('\nother tables')
await test('anon cannot read otp_codes', () => expectError(as('anon', null, 'select * from public.otp_codes'), 'permission denied'))
await test('anon cannot truncate listings', () => expectError(as('anon', null, 'truncate public.listings'), 'permission denied'))
await test('authenticated cannot truncate users', () => expectError(as('authenticated', B, 'truncate public.users'), 'permission denied'))
await test('user cannot notify a stranger', () =>
  expectError(as('authenticated', B, `insert into public.notifications (user_id, type) values ('${A}', 'spam')`), 'row-level security'))
await test('review insert works and updates reviews_count', async () => {
  await as('authenticated', B, `insert into public.reviews (service_id, user_id, rating, content) values ('${S}', '${B}', 4, 'good')`, [], { keep: true })
  const r = (await db.query(`select rating, reviews_count from public.services where id = '${S}'`)).rows[0]
  eq(`${Number(r.rating)}:${r.reviews_count}`, '4:1', 'rating:count')
})
await test('review as another user is rejected', () =>
  expectError(as('authenticated', B, `insert into public.reviews (service_id, user_id, rating, content) values ('${S}', '${A}', 1, 'x')`), 'row-level security'))
await test('anon cannot insert featured_listings', () =>
  expectError(as('authenticated', A, `insert into public.featured_listings (listing_id) values ('${L_ACTIVE}')`), 'permission denied'))
await test('deactivate_my_account hides profile and blocks new listings', async () => {
  await as('authenticated', B, 'select public.deactivate_my_account()', [], { keep: true })
  eq(await scalar('anon', null, `select count(*) from public.public_profiles where id = '${B}'`), 0, 'profile visible')
  await expectError(as('authenticated', B, `insert into public.listings (user_id, title, price, city) values ('${B}', 't', 1, 'x')`), 'row-level security')
})

console.log('\nweb push (42)')
const EP = 'https://push.example/sub/1'
const P256 = 'B' + 'a'.repeat(86)
const AUTH = 'abcdefghijklmnopqrstuv'
await db.exec(`update public.private_push_dispatch set key_sha256 = encode(sha256(convert_to('test-key', 'UTF8')), 'hex')`)
await test('anon cannot read push tables', async () => {
  await expectError(as('anon', null, 'select * from public.push_subscriptions'), 'permission denied')
  await expectError(as('anon', null, 'select * from public.push_queue'), 'permission denied')
  await expectError(as('anon', null, 'select * from public.private_push_dispatch'), 'permission denied')
})
await test('user cannot read the dispatch key hash', () =>
  expectError(as('authenticated', B, 'select * from public.private_push_dispatch'), 'permission denied'))
await test('anon cannot save a subscription', () =>
  expectError(as('anon', null, 'select public.save_push_subscription($1, $2, $3)', [EP, P256, AUTH]), 'permission denied'))
await test('user saves own subscription and sees only it', async () => {
  await as('authenticated', B, 'select public.save_push_subscription($1, $2, $3)', [EP, P256, AUTH], { keep: true })
  eq(await scalar('authenticated', B, 'select count(*) from public.push_subscriptions'), 1, 'own rows')
  eq(await scalar('authenticated', A, 'select count(*) from public.push_subscriptions'), 0, 'other user rows')
})
await test('user cannot insert a subscription directly', () =>
  expectError(as('authenticated', B, `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ('${B}', 'https://x/y', '${P256}', '${AUTH}')`), 'permission denied'))
await test('notification for subscribed user is queued, others are not', async () => {
  await db.exec(`insert into public.notifications (user_id, type, payload) values ('${B}', 'saved_search', '{"text":"سيارة جديدة","listingId":"${L_ACTIVE}"}'), ('${A}', 'general', '{"text":"x"}')`)
  eq((await db.query(`select count(*) c from public.push_queue where user_id = '${B}'`)).rows[0].c, 1, 'B queued')
  eq((await db.query(`select count(*) c from public.push_queue where user_id = '${A}'`)).rows[0].c, 0, 'A queued')
})
await test('claim with a wrong key is refused', () =>
  expectError(as('anon', null, `select public.push_claim_batch('nope')`), 'forbidden'))
await test('claim with the key returns the item once', async () => {
  const r = await as('anon', null, `select public.push_claim_batch('test-key') j`, [], { keep: true })
  const items = r.rows[0].j
  eq(items.length, 1, 'items')
  eq(items[0].endpoint, EP, 'endpoint')
  eq(items[0].url, `/listing/${L_ACTIVE}`, 'url')
  eq(items[0].body, 'سيارة جديدة', 'body')
  const again = await as('anon', null, `select public.push_claim_batch('test-key') j`, [], { keep: true })
  eq(again.rows[0].j.length, 0, 'second claim')
})
await test('gone subscription is disabled and gets nothing more', async () => {
  const id = (await db.query(`select id from public.push_subscriptions where endpoint = '${EP}'`)).rows[0].id
  await as('anon', null, `select public.push_report('test-key', '{}', array['${id}']::uuid[])`, [], { keep: true })
  await db.exec(`insert into public.notifications (user_id, type, payload) values ('${B}', 'general', '{"text":"y"}')`)
  eq((await db.query(`select count(*) c from public.push_queue where claimed_at is null`)).rows[0].c, 0, 'pending')
})
await test('re-subscribing the same browser enables it again', async () => {
  await as('authenticated', B, 'select public.save_push_subscription($1, $2, $3)', [EP, P256, AUTH], { keep: true })
  eq((await db.query(`select count(*) c from public.push_subscriptions where disabled_at is null`)).rows[0].c, 1, 'active')
})

console.log('\nlisting reports (44)')
await test('anon cannot report', () =>
  expectError(as('anon', null, `select public.submit_listing_report('${L_ACTIVE}', 'fake', null)`), 'permission denied'))
await test('owner cannot report own listing', () =>
  expectError(as('authenticated', A, `select public.submit_listing_report('${L_ACTIVE}', 'fake', null)`), 'OWN_LISTING'))
await test('pending listing cannot be reported', () =>
  expectError(as('authenticated', B, `select public.submit_listing_report('${L_PENDING}', 'fake', null)`), 'NOT_FOUND'))
await test('unknown reason is refused', () =>
  expectError(as('authenticated', B, `select public.submit_listing_report('${L_ACTIVE}', 'spam', null)`), 'INVALID_REASON'))
await test('«other» needs details', () =>
  expectError(as('authenticated', B, `select public.submit_listing_report('${L_ACTIVE}', 'other', '  ')`), 'INVALID_DETAILS'))
await test('users cannot insert reports directly', () =>
  expectError(as('authenticated', B, `insert into public.listing_reports (listing_id, reporter_id, reason) values ('${L_ACTIVE}', '${B}', 'fake')`), 'permission denied'))
await test('second report on same listing updates the open one', async () => {
  const r1 = await as('authenticated', B, `select public.submit_listing_report('${L_ACTIVE}', 'sold', null) id`, [], { keep: true })
  const r2 = await as('authenticated', B, `select public.submit_listing_report('${L_ACTIVE}', 'wrong_price', 'السعر غير صحيح') id`, [], { keep: true })
  eq(r2.rows[0].id, r1.rows[0].id, 'same id')
  eq((await db.query(`select count(*) c from public.listing_reports`)).rows[0].c, 1, 'rows')
  eq((await db.query(`select reason from public.listing_reports`)).rows[0].reason, 'wrong_price', 'reason')
})
await test('reporter sees own report, owner sees none', async () => {
  eq(await scalar('authenticated', B, 'select count(*) from public.listing_reports'), 1, 'reporter')
  eq(await scalar('authenticated', A, 'select count(*) from public.listing_reports'), 0, 'owner')
  eq(await scalar('authenticated', ADMIN, 'select count(*) from public.listing_reports'), 1, 'admin')
})
await test('reporter cannot change a report', async () => {
  await as('authenticated', B, `update public.listing_reports set status = 'dismissed'`).catch(() => {})
  eq((await db.query(`select status from public.listing_reports`)).rows[0].status, 'open', 'status')
  await expectError(as('authenticated', B, `select public.admin_update_listing_report((select id from public.listing_reports limit 1), 'resolved', null)`), 'admin only')
})
await test('admin resolves a report once', async () => {
  const id = (await db.query(`select id from public.listing_reports limit 1`)).rows[0].id
  await as('authenticated', ADMIN, `select public.admin_update_listing_report($1, 'resolved', 'تم التواصل مع البائع')`, [id], { keep: true })
  const r = (await db.query(`select status, handled_by, admin_note from public.listing_reports where id = $1`, [id])).rows[0]
  eq(r.status, 'resolved', 'status'); eq(r.handled_by, ADMIN, 'by'); eq(r.admin_note, 'تم التواصل مع البائع', 'note')
  await expectError(as('authenticated', ADMIN, `select public.admin_update_listing_report($1, 'dismissed', null)`, [id]), 'NOT_FOUND')
})
await test('after resolution the same person can report again', async () => {
  await as('authenticated', B, `select public.submit_listing_report('${L_ACTIVE}', 'scam', null)`, [], { keep: true })
  eq((await db.query(`select count(*) c from public.listing_reports`)).rows[0].c, 2, 'rows')
})

console.log('\nlisting review & broadcast (46)')
await test('non-admin cannot review or broadcast', async () => {
  await expectError(as('authenticated', A, `select public.admin_review_listing('${L_PENDING}', true, null)`), 'admin only')
  await expectError(as('authenticated', A, `select public.admin_broadcast('all', 'رسالة تجريبية')`), 'admin only')
  await expectError(as('anon', null, `select public.admin_broadcast('all', 'رسالة تجريبية')`), 'permission denied')
})
await test('reject needs a reason of 3..300 chars', async () => {
  await expectError(as('authenticated', ADMIN, `select public.admin_review_listing('${L_PENDING}', false, ' x ')`), 'REASON_REQUIRED')
  await expectError(as('authenticated', ADMIN, `select public.admin_review_listing('${L_PENDING}', false, repeat('a', 301))`), 'REASON_TOO_LONG')
})
await test('reject stores the reason and notifies the seller', async () => {
  await as('authenticated', ADMIN, `select public.admin_review_listing('${L_PENDING}', false, 'الصور غير واضحة')`, [], { keep: true })
  const r = (await db.query(`select status, reject_reason, user_id from public.listings where id = '${L_PENDING}'`)).rows[0]
  eq(r.status, 'rejected', 'status'); eq(r.reject_reason, 'الصور غير واضحة', 'reason')
  eq((await db.query(`select count(*) c from public.notifications where type = 'listing_rejected' and user_id = $1 and payload->>'reason' = 'الصور غير واضحة'`, [r.user_id])).rows[0].c, 1, 'notification')
  await expectError(as('authenticated', ADMIN, `select public.admin_review_listing('${L_PENDING}', false, 'مرة ثانية')`), 'BAD_STATUS')
})
await test('seller cannot re-activate, but an edit sends it back to review', async () => {
  const owner = (await db.query(`select user_id from public.listings where id = '${L_PENDING}'`)).rows[0].user_id
  await expectError(as('authenticated', owner, `update public.listings set status = 'active' where id = '${L_PENDING}'`), 'only admins')
  await as('authenticated', owner, `update public.listings set title = 'عنوان معدل' where id = '${L_PENDING}'`, [], { keep: true })
  const r = (await db.query(`select status, reject_reason from public.listings where id = '${L_PENDING}'`)).rows[0]
  eq(r.status, 'pending', 'status'); eq(r.reject_reason, 'الصور غير واضحة', 'kept reason')
})
await test('approve publishes, clears the reason and notifies', async () => {
  await as('authenticated', ADMIN, `select public.admin_review_listing('${L_PENDING}', true, null)`, [], { keep: true })
  const r = (await db.query(`select status, reject_reason from public.listings where id = '${L_PENDING}'`)).rows[0]
  eq(r.status, 'active', 'status'); eq(r.reject_reason, null, 'reason')
  eq((await db.query(`select count(*) c from public.notifications where type = 'listing_approved'`)).rows[0].c, 1, 'notification')
  await expectError(as('authenticated', ADMIN, `select public.admin_review_listing('${L_PENDING}', true, null)`), 'BAD_STATUS')
})
await test('broadcast validates, records history and is rate-limited', async () => {
  await expectError(as('authenticated', ADMIN, `select public.admin_broadcast('everyone', 'رسالة تجريبية')`), 'INVALID_AUDIENCE')
  await expectError(as('authenticated', ADMIN, `select public.admin_broadcast('all', ' قصير ')`), 'INVALID_TEXT')
  const before = (await db.query(`select count(*) c from public.notifications where type = 'general'`)).rows[0].c
  const r = await as('authenticated', ADMIN, `select public.admin_broadcast('all', '  صيانة الموقع الليلة  ') res`, [], { keep: true })
  const n = r.rows[0].res.recipients
  eq((await db.query(`select count(*) c from public.notifications where type = 'general'`)).rows[0].c, before + n, 'notifications')
  eq((await db.query(`select body from public.admin_broadcasts`)).rows[0].body, 'صيانة الموقع الليلة', 'trimmed body')
  eq(await scalar('authenticated', A, 'select count(*) from public.admin_broadcasts'), 0, 'user sees no history')
  await expectError(as('authenticated', ADMIN, `select public.admin_broadcast('all', 'رسالة ثانية')`), 'TOO_SOON')
})

console.log(`\n${passed} passed, ${failures.length} failed`)
process.exit(failures.length ? 1 : 0)
