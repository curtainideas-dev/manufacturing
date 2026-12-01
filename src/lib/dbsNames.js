/**
 * Product names for DBS (Drape and Blind Software), the quoting software.
 *
 * Every price-distinct track variant gets one name, built as
 *
 *   Profile/Heading/Fixing/Opening/Bracket/Control
 *
 *   Profile   TCO50, TCO51            first word of the product name
 *   Heading   WV  Wave                rest of the product name
 *             SF  S-Fold
 *   Fixing    FF  Face fix
 *             TF  Top fix
 *   Opening   CO  Centre open         (returns both ends)
 *             FH  Free hanging        (no returns)
 *             OW  One way             (left or right return: same price,
 *                                      so not part of the name)
 *   Bracket   Stnd  Standard          face fix
 *             Ext   Extended          face fix
 *             Ceil  Ceiling           top fix, which has no bracket choice
 *   Control   Wand                    every track is wand-drawn today
 *
 * e.g. TCO50/WV/FF/CO/Stnd/Wand, TCO51/SF/TF/OW/Ceil/Wand.
 * Agreed 2026-12-01.
 *
 * A code not in these maps (a new choice) is used as its own value, so a
 * new option choice gives a usable name rather than a broken one.
 *
 * Pure — no React, no Supabase.
 */

const HEADING = { 'wave': 'WV', 's-fold': 'SF' }
const FIXING  = { FACE: 'FF', TOP: 'TF' }
const OPENING = { CO: 'CO', FREE: 'FH', OW: 'OW' }
const BRACKET = { STD: 'Stnd', EXT: 'Ext' }
const CONTROL = 'Wand'

/** "TCO50 S-Fold" → ['TCO50', 'SF']; a product with no heading → ['TCO25']. */
export function dbsProfileParts(productName) {
  const [profile, ...rest] = String(productName || '').trim().split(/\s+/)
  const heading = rest.join(' ').toLowerCase()
  return [profile, heading ? (HEADING[heading] || heading.toUpperCase()) : null].filter(Boolean)
}

/** The DBS name for one product and one set of option answers. */
export function dbsName(productName, answers = {}) {
  const fixing  = answers.fixing
  const bracket = fixing === 'TOP' ? 'Ceil' : (BRACKET[answers.bracket] ?? answers.bracket)
  return [
    ...dbsProfileParts(productName),
    FIXING[fixing] ?? fixing,
    OPENING[answers.opening] ?? answers.opening,
    bracket,
    CONTROL,
  ].filter(Boolean).join('/')
}

/**
 * One DBS column per name for a product's priced combinations, in the
 * order the combinations come. Combinations that share a name (one way
 * left and right) share a column; if their prices ever differed, the
 * column takes the higher price at each width, so DBS never quotes under
 * cost, and the name is reported in `conflicts`.
 *
 * `groups` are computePricingGroups groups: { grid, combos: [{ answers }] }.
 * Returns { columns: [{ name, grid }], conflicts: [name] }.
 */
export function dbsColumns(productName, groups) {
  const byName = new Map()
  const conflicts = new Set()
  groups.forEach(g => g.combos.forEach(c => {
    const name = dbsName(productName, c.answers)
    const seen = byName.get(name)
    if (!seen) { byName.set(name, { name, grid: [...g.grid] }); return }
    if (seen.grid.some((v, i) => v !== g.grid[i])) {
      conflicts.add(name)
      seen.grid = seen.grid.map((v, i) => Math.max(v, g.grid[i]))
    }
  }))
  return { columns: [...byName.values()], conflicts: [...conflicts] }
}
