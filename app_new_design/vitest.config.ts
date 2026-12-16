import { defineConfig } from 'vitest/config'

// Unit tests for pure helpers in src/lib (spec section 4). Separate from
// vite.config.ts so the PWA and Tailwind plugins are not loaded for tests.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // Some helpers import modules that create the Supabase client at load time.
    // The tests make no requests; these values only let createClient() start.
    env: { VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_ANON_KEY: 'test-anon-key' },
  },
})
