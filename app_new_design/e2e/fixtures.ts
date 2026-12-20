import { test as base, expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? ''
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? ''
const STAGING_REF = 'neinzmxukefpsegjizrs'
const PRODUCTION_REF = 'hofuxamyrdbtqzethagl'

if (!SUPABASE_URL.includes(STAGING_REF)) {
  throw new Error('E2E tests run against the staging Supabase project only (.env.staging.local).')
}

export type TestUser = 'seller' | 'buyer' | 'admin'

/** A tiny valid PNG, used for uploads and for the mocked image host. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

export function anonClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } })
}

/**
 * Blocks everything that is not staging: the production database, the
 * production image Worker and wa.me (answered with a stub page).
 */
export async function guardContext(context: BrowserContext) {
  await context.route(url => url.hostname.includes(PRODUCTION_REF), route => route.abort('blockedbyclient'))
  await context.route(url => url.hostname === 'api.carna.online', route => route.abort('blockedbyclient'))
  await context.route(url => url.hostname === 'wa.me' || url.hostname === 'api.whatsapp.com',
    route => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>wa stub</title>' }))
}

/**
 * Signs a staging test account in from Node (password from .env.staging.local)
 * and hands the session to the page the way supabase-js stores it.
 */
export async function signIn(context: BrowserContext, who: TestUser): Promise<{ client: SupabaseClient; user: User }> {
  const password = process.env.STAGING_TEST_PASSWORD
  if (!password) throw new Error('STAGING_TEST_PASSWORD is missing from .env.staging.local')
  const client = anonClient()
  const { data, error } = await client.auth.signInWithPassword({ email: `${who}@carna.test`, password })
  if (error || !data.session) throw new Error(`Sign-in failed for ${who}@carna.test: ${error?.message ?? 'no session'}`)
  const storageKey = `sb-${STAGING_REF}-auth-token`
  await context.addInitScript(([key, value]) => {
    if (!sessionStorage.getItem('e2e-session-set')) {
      localStorage.setItem(key, value)
      sessionStorage.setItem('e2e-session-set', '1')
    }
  }, [storageKey, JSON.stringify(data.session)] as const)
  return { client, user: data.user }
}

/** A fresh, guarded browser context for one test account. */
export async function contextFor(browser: Browser, who: TestUser) {
  const context = await browser.newContext()
  await guardContext(context)
  const auth = await signIn(context, who)
  const page = await context.newPage()
  acceptDialogs(page)
  return { context, page, ...auth }
}

/** Accepts confirm()/alert() and keeps their texts for assertions. */
export function acceptDialogs(page: Page): string[] {
  const seen: string[] = []
  page.on('dialog', d => { seen.push(d.message()); void d.accept() })
  return seen
}

export const test = base.extend<{ dialogs: string[] }>({
  context: async ({ context }, provide) => {
    await guardContext(context)
    await provide(context)
  },
  dialogs: async ({ page }, provide) => {
    await provide(acceptDialogs(page))
  },
})

/** The id of the first visible wallet top-up method (request_wallet_topup accepts only these). */
export async function topupMethod(client: SupabaseClient): Promise<string> {
  const { data } = await client.from('system_settings').select('value').eq('key', 'payment_methods').single()
  const m = ((data?.value ?? []) as { id?: string; hidden?: boolean }[]).find(x => x.id && !x.hidden)
  if (!m?.id) throw new Error('no visible payment method on staging')
  return m.id
}

export { expect }
