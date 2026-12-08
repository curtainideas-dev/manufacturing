/**
 * Addresses for the workshop screens.
 *
 * Every screen inside /manufacturing has its own path, so the browser's Back
 * button, a refresh and a bookmark all land where you were:
 *
 *   /manufacturing/jobs                         the jobs list
 *   /manufacturing/jobs/<jobId>                 one job
 *   /manufacturing/jobs/<jobId>/windows/<winId> one window on it
 *   /manufacturing/orders/<poId>                one purchase order
 *   /manufacturing/products/<id>, /suppliers/<id>
 *   /manufacturing/components, /stock, /to-order, /statistics
 *   /manufacturing/setup/<section>              options, fabric-categories, …
 *
 * Still no router library: App keeps its screen state, and this module only
 * converts between that state and a path.
 */

export const BASE = '/manufacturing'

// App's tab ids → the path segment people see. 'bom' predates the Jobs label.
const TAB_TO_SEG = {
  components: 'components', suppliers: 'suppliers', products: 'products',
  bom: 'jobs', stats: 'statistics', stock: 'stock', orders: 'orders', reorder: 'to-order', admin: 'setup',
}
const SEG_TO_TAB = Object.fromEntries(Object.entries(TAB_TO_SEG).map(([t, s]) => [s, t]))

export const SETUP_SECTIONS = ['options', 'fabric_categories', 'component_kinds', 'company_details', 'deleted_records']
export const DEFAULT_TAB = 'bom'

const sectionToSeg = s => s.replace(/_/g, '-')
const segToSection = s => s.replace(/-/g, '_')

/** The path for a given screen state. */
export function buildPath({ tab, section, id, winId }) {
  const seg = TAB_TO_SEG[tab] || TAB_TO_SEG[DEFAULT_TAB]
  if (tab === 'admin') return `${BASE}/${seg}/${sectionToSeg(section || SETUP_SECTIONS[0])}`
  let path = `${BASE}/${seg}`
  if (id) path += `/${id}`
  if (id && winId && tab === 'bom') path += `/windows/${winId}`
  return path
}

/**
 * The screen state for a path. Unknown paths fall back to the jobs list.
 * The old standalone /admin address opens setup.
 */
export function parsePath(pathname) {
  const parts = pathname.replace(/\/+$/, '').split('/').filter(Boolean)
  if (parts[0] === 'admin') return { tab: 'admin', section: SETUP_SECTIONS[0] }
  if (parts[0] !== 'manufacturing') return { tab: DEFAULT_TAB }

  const tab = SEG_TO_TAB[parts[1]] || DEFAULT_TAB
  if (tab === 'admin') {
    const section = segToSection(parts[2] || '')
    return { tab, section: SETUP_SECTIONS.includes(section) ? section : SETUP_SECTIONS[0] }
  }
  return {
    tab,
    id:    parts[2] || null,
    winId: tab === 'bom' && parts[3] === 'windows' ? (parts[4] || null) : null,
  }
}

/* ==========================================================================
 * Reorder links — what the QR code on a component's stock label holds.
 *
 *   /r/<componentId>            a part with no colours
 *   /r/<componentId>/<suffix>   one colour of it, by its part-number suffix
 *
 * Kept short on purpose: the shorter the link, the fewer squares in the QR
 * code, and the bigger each square prints on a 29mm label — which is what
 * decides whether a phone camera reads it first time.
 *
 * Scanning opens the workshop app with the add-to-order step for that part,
 * so it lands on the supplier's open draft, or starts one.
 * ========================================================================== */

export const PRODUCTION_URL = 'https://mfg.curtainideas.com.au'

/** The full link for a label. A label printed from a dev machine still points at the live app. */
export function reorderUrl(componentId, suffix = '') {
  const host = window.location.hostname
  const local = host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost')
  const origin = local ? PRODUCTION_URL : window.location.origin
  return `${origin}/r/${componentId}${suffix ? `/${encodeURIComponent(suffix)}` : ''}`
}

/** { componentId, suffix } for a reorder link, or null for any other path. */
export function parseReorderPath(pathname) {
  const parts = pathname.replace(/\/+$/, '').split('/').filter(Boolean)
  if (parts[0] !== 'r' || !parts[1]) return null
  return { componentId: parts[1], suffix: parts[2] ? decodeURIComponent(parts[2]) : '' }
}
