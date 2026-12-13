// P1-12: PostgREST errors that mean "this row does not exist (for you)", as opposed to
// a network or server failure. .single() with 0 rows → PGRST116; a malformed uuid → 22P02.
export function isMissingRowError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code
  return code === 'PGRST116' || code === '22P02'
}
