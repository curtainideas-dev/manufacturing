/**
 * What to tell the workshop when something fails.
 *
 * Database and network errors arrive in the database's own words ("duplicate
 * key value violates unique constraint…", "Failed to fetch") which say nothing
 * useful to whoever is standing at the bench. Those get the plain sentence the
 * caller supplies; the original goes to the console for whoever debugs it.
 *
 * Errors the app throws itself (a PDF that couldn't be built because a field
 * is missing, say) are already written for people, so they pass through.
 */
export function errText(err, fallback = 'Something went wrong. Try again.') {
  if (!err) return fallback
  console.error(err)
  const msg = typeof err === 'string' ? err : err.message
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(msg || '')) {
    return 'Couldn’t reach the database. Check the internet connection and try again.'
  }
  // Supabase / PostgREST / Postgres errors carry a code, details or hint.
  if (typeof err === 'object' && (err.code || err.details || err.hint || err.status)) return fallback
  return msg || fallback
}
