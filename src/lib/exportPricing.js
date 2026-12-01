/**
 * exportProductPricingXLSX
 *
 * One workbook per product, ONE sheet: every valid combination of its
 * options, priced across the width (and drop, for blinds) grid.
 *
 * The top of the sheet holds a markup cell. Below the cost table sits a
 * "Sell to sales" table whose every cell is a formula off that markup, so
 * whoever opens the workbook can try a markup and see the sell prices move
 * without asking for a new export. The factory sells to the sales team at
 * cost × (1 + markup); the default is 25%, which is a 20% gross margin to the
 * factory (decided 2026-12-01).
 *
 * Tracks list one row per combination, with a column per option, so the
 * table filters and imports cleanly. Blinds price on a width × drop grid, so
 * each set of combinations that lands on the same grid gets its own block,
 * stacked down the sheet.
 *
 * A blind is exported FOR ONE FABRIC, because both halves of its economics
 * belong to the fabric and not to the product: cost is the fabric's own
 * wholesale rate, and the list sell is the wholesaler's list for the category
 * that fabric is tagged with. Those list prices are real; the markup table is
 * the internal price to sales, and is labelled as such.
 *
 * Same runtime-CDN SheetJS pattern as exportPO.js.
 */

import { computePricingGroups } from './pricingCombos'
import { fabricLineFor, buildFabricSelection, GRID_WIDTHS, GRID_BLIND_WIDTHS, GRID_BLIND_DROPS } from './bomEngine'
import { fabricSqmRate } from './fabricEngine'
import { gridPrice, grossProfit } from './sellEngine'
import { dbsColumns } from './dbsNames'

const loadXLSX = () => new Promise((resolve, reject) => {
  if (window.XLSX) return resolve(window.XLSX)
  const s = document.createElement('script')
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
  s.onload = () => resolve(window.XLSX)
  s.onerror = reject
  document.head.appendChild(s)
})

/** Factory markup to the sales team, as a fraction. 25% = 20% gross margin. */
export const DEFAULT_SALES_MARKUP = 0.25

const round2 = n => Math.round((Number(n) || 0) * 100) / 100

/** The label for one combination, for blind block headings. */
const comboLabel = c => c.description.join(' · ') || 'Standard'

/**
 * The answer label for each option in a combination, in column order. An
 * option that wasn't asked (hidden, nothing forced) is left blank.
 */
function answerCells(optionDefs, answers) {
  return optionDefs.map(o => {
    const v = answers[o.code]
    if (v === undefined || v === null || v === '') return ''
    const choice = (o.choices || []).find(c => String(c.value) === String(v))
    return choice?.label ?? String(v)
  })
}

export async function exportProductPricingXLSX(product, productComponents, optionDefs, fabricCategories = [], fabric = null) {
  const XLSX = await loadXLSX()
  const { encode_cell } = XLSX.utils

  const isBlind = (product.product_type || product.category) === 'blind'
  const isTrack = (product.product_type || product.category) === 'track'

  // The fabric the blind is costed in — the same synthetic line ProductDetail
  // folds into its own grid, built from the real component so the workbook
  // and the screen can't quote different costs.
  const fabricLine = (isBlind && fabric)
    ? fabricLineFor(buildFabricSelection(fabric, null, product))
    : null
  const pricedComponents = fabricLine ? [fabricLine, ...productComponents] : productComponents

  // And the list it sells off, via the category that fabric is tagged with.
  const category = isBlind && fabric?.fabric_category
    ? fabricCategories.find(c => c.code === fabric.fabric_category) || null
    : null

  const { groups, truncated } = computePricingGroups({ productComponents, optionDefs, isBlind, pricedComponents })

  const sheet = newSheet(encode_cell)
  const { rows, put } = sheet
  const fabricLines = (isBlind && fabric) ? [
    `Fabric: ${fabric.fabric_code ? fabric.fabric_code + ' — ' : ''}${fabric.name}`
      + ` · $${fabricSqmRate(fabric, product?.fabric_roll_width_mm).toFixed(2)}/m²`
      + (category ? ` · sells on ${category.name || category.code}` : ' · no sell category'),
  ] : []
  markupHeader(sheet, `${product.name || 'Product'} — pricing`, fabricLines)
  const { sellCell } = sheet

  if (isTrack) {
    trackBlock(sheet, optionDefs, groups, { withDetail: true })
    return finish(XLSX, toWorksheet(XLSX, sheet, trackCols(optionDefs)), product, isBlind, fabric, groups, truncated)
  }

  // ---- blinds: one block per distinct price grid ------------------------
  const cols = GRID_BLIND_WIDTHS.length
  const widthCols = cols
  const sellAt = (w, d) => category ? gridPrice(category, w, d).price : null
  const gridHeader = ['Drop \\ Width', ...GRID_BLIND_WIDTHS]

  groups.forEach(group => {
    rows.push([comboLabel(group.combos[0])])
    group.combos.slice(1).forEach(c => rows.push([`Same price as: ${comboLabel(c)}`]))
    rows.push([])

    rows.push(['Cost ($)'])
    rows.push(gridHeader)
    const costStart = rows.length
    GRID_BLIND_DROPS.forEach((d, di) => {
      const r = rows.length
      const vals = group.grid.slice(di * cols, di * cols + cols)
      rows.push([d, ...vals])
      vals.forEach((v, i) => put(r, 1 + i, { t: 'n', v, z: '0.00' }))
    })
    rows.push([])

    rows.push(['Sell to sales ($)'])
    rows.push(gridHeader)
    GRID_BLIND_DROPS.forEach((d, di) => {
      const r = rows.length
      rows.push([d, ...Array(cols).fill(null)])
      group.grid.slice(di * cols, di * cols + cols).forEach((v, i) => {
        const cell = sellCell(costStart + di, 1 + i, v)
        if (cell) put(r, 1 + i, cell)
      })
    })
    rows.push([])

    // List sell and margin off the real list. A size the list doesn't reach
    // is left blank rather than filled with the corner price — see
    // sellEngine.bandIndex.
    rows.push(['List sell ($)' + (category ? ` — ${category.name || category.code} list` : ' — no price list')])
    rows.push(gridHeader)
    GRID_BLIND_DROPS.forEach(d => rows.push([d, ...GRID_BLIND_WIDTHS.map(w => sellAt(w, d))]))
    rows.push([])

    rows.push(['Gross margin on list (%)'])
    rows.push(gridHeader)
    GRID_BLIND_DROPS.forEach((d, di) =>
      rows.push([d, ...GRID_BLIND_WIDTHS.map((w, wi) => {
        const g = grossProfit(group.grid[di * cols + wi], sellAt(w, d))
        return g.priced && g.gpPct !== null ? Math.round(g.gpPct * 10) / 10 : null
      })]))
    rows.push([])
    rows.push([])
  })

  const ws = toWorksheet(XLSX, sheet, [{ wch: 22 }, ...Array(widthCols).fill({ wch: 10 })])
  return finish(XLSX, ws, product, isBlind, fabric, groups, truncated)
}

/**
 * Every active track product's pricing on one sheet, for the quoting
 * software: one markup cell at the top, then each product's Cost and Sell
 * to sales tables in turn, laid out as in the single-product export. The
 * bracket and carrier quantity tables are left out; they're for the
 * workshop, not for quoting.
 *
 * `products` are track products; `productComponentsMap` is keyed by
 * product id, as App holds it.
 */
export async function exportAllTrackPricingXLSX(products, productComponentsMap, optionDefs) {
  const XLSX = await loadXLSX()
  const sheet = newSheet(XLSX.utils.encode_cell)
  markupHeader(sheet, 'Track pricing — all products', [])

  let truncated = false
  const entries = []
  const sorted = [...products].sort((a, b) => String(a.name).localeCompare(String(b.name)))
  sorted.forEach((product, i) => {
    const productComponents = productComponentsMap[product.id] || []
    const res = computePricingGroups({
      productComponents, optionDefs, isBlind: false, pricedComponents: productComponents,
    })
    truncated = truncated || res.truncated
    entries.push({ product, groups: res.groups })
    if (i > 0) { sheet.rows.push([]); sheet.rows.push([]) }
    sheet.rows.push([product.name])
    trackBlock(sheet, optionDefs, res.groups, { withDetail: false })
  })

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, toWorksheet(XLSX, sheet, trackCols(optionDefs)), 'Pricing')
  const dbs = dbsWorksheet(XLSX, entries)
  XLSX.utils.book_append_sheet(wb, dbs.ws, 'DBS')
  XLSX.writeFile(wb, 'Pricing_All_Tracks.xlsx')
  return { productCount: sorted.length, truncated, dbsConflicts: dbs.conflicts }
}

/* ==========================================================================
 * Sheet building
 *
 * Rows are built as an array of arrays; formula and formatted cells are
 * patched in afterwards, once their addresses are known.
 * ========================================================================== */

function newSheet(encode_cell) {
  const rows = []
  const patches = []   // { r, c, cell }
  return {
    rows, patches, encode_cell,
    put: (r, c, cell) => patches.push({ r, c, cell }),
    sellCell: null,     // set by markupHeader, once the markup cell exists
  }
}

/** Title, any extra lines, then the markup input and the margin it gives. */
function markupHeader(sheet, title, extraLines) {
  const { rows, put, encode_cell } = sheet
  rows.push([title])
  extraLines.forEach(l => rows.push([l]))
  rows.push([])

  const markupRow = rows.length
  rows.push(['Markup to sales', DEFAULT_SALES_MARKUP, '← change this; the Sell to sales prices update'])
  put(markupRow, 1, { t: 'n', v: DEFAULT_SALES_MARKUP, z: '0%' })
  const MARKUP = `$B$${markupRow + 1}`

  const marginRow = rows.length
  rows.push(['Factory gross margin', null])
  put(marginRow, 1, {
    t: 'n', f: `${MARKUP}/(1+${MARKUP})`, z: '0.0%',
    v: DEFAULT_SALES_MARKUP / (1 + DEFAULT_SALES_MARKUP),
  })
  rows.push(['Sell to sales = cost × (1 + markup)'])
  rows.push([])

  /** A sell-to-sales formula cell off the cost cell at (r, c). */
  sheet.sellCell = (costR, c, cost) => (cost === null || cost === undefined || cost === '')
    ? null
    : { t: 'n', f: `ROUND(${encode_cell({ r: costR, c })}*(1+${MARKUP}),2)`,
        v: round2(cost * (1 + DEFAULT_SALES_MARKUP)), z: '0.00' }
}

/**
 * A track's Cost and Sell to sales tables: one row per combination, a
 * column per option, then one per width. With `withDetail`, also the
 * bracket and carrier quantities.
 */
function trackBlock(sheet, optionDefs, groups, { withDetail }) {
  const { rows, put, sellCell } = sheet
  const optCols = optionDefs.length
  const header = [...optionDefs.map(o => o.name), ...GRID_WIDTHS.map(w => `${w}mm`)]
  const combos = groups.flatMap(g => g.combos.map(c => ({ ...c, group: g })))

  rows.push(['Cost ($)'])
  rows.push(header)
  const costStart = rows.length
  combos.forEach(c => {
    const r = rows.length
    rows.push([...answerCells(optionDefs, c.answers), ...c.group.grid])
    c.group.grid.forEach((v, i) => put(r, optCols + i, { t: 'n', v, z: '0.00' }))
  })
  rows.push([])

  rows.push(['Sell to sales ($)'])
  rows.push(header)
  combos.forEach((c, ci) => {
    const r = rows.length
    rows.push([...answerCells(optionDefs, c.answers), ...c.group.grid.map(() => null)])
    c.group.grid.forEach((v, i) => {
      const cell = sellCell(costStart + ci, optCols + i, v)
      if (cell) put(r, optCols + i, cell)
    })
  })

  if (!withDetail) return

  // Bracket counts and carrier charts, for the cut sheet and for checking.
  // Only where the recipe has them; one row per part per combination.
  const detail = combos.flatMap(c => [
    ...(c.group.bracketRows || []).map(d => ({ c, kind: 'Brackets', ...d })),
    ...(c.group.carrierRows || []).map(d => ({ c, kind: 'Carriers', ...d })),
  ])
  if (detail.length) {
    rows.push([])
    rows.push(['Brackets and carriers (qty per track)'])
    rows.push([...optionDefs.map(o => o.name), 'Part', ...GRID_WIDTHS.map(w => `${w}mm`)])
    detail.forEach(d => rows.push([...answerCells(optionDefs, d.c.answers), `${d.kind} — ${d.name}`, ...d.values]))
  }
}

const trackCols = optionDefs => [
  { wch: 22 },
  ...Array(Math.max(optionDefs.length - 1, 0)).fill({ wch: 14 }),
  ...Array(GRID_WIDTHS.length + 1).fill({ wch: 10 }),
]

function toWorksheet(XLSX, sheet, cols) {
  const ws = XLSX.utils.aoa_to_sheet(sheet.rows)
  sheet.patches.forEach(({ r, c, cell }) => { ws[sheet.encode_cell({ r, c })] = cell })
  ws['!cols'] = cols
  return ws
}

/**
 * The DBS import tab: maximum width down column A, then one column per DBS
 * product name (see dbsNames.js), holding the factory COST at each width.
 * Plain values, not formulas — the markup isn't part of this tab.
 *
 * `entries` are [{ product, groups }] for track products. Returns the
 * worksheet and any names whose combinations disagreed on price.
 */
function dbsWorksheet(XLSX, entries) {
  const columns = [], conflicts = []
  entries.forEach(({ product, groups }) => {
    const res = dbsColumns(product.name, groups)
    columns.push(...res.columns)
    conflicts.push(...res.conflicts)
  })

  const rows = [['Max width (mm)', ...columns.map(c => c.name)]]
  GRID_WIDTHS.forEach((w, wi) => rows.push([w, ...columns.map(c => c.grid[wi])]))

  const ws = XLSX.utils.aoa_to_sheet(rows)
  for (let r = 1; r < rows.length; r++) {
    for (let c = 1; c <= columns.length; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })]
      if (cell && cell.t === 'n') cell.z = '0.00'
    }
  }
  ws['!cols'] = [{ wch: 15 }, ...columns.map(c => ({ wch: Math.max(12, c.name.length + 2) }))]
  return { ws, conflicts }
}

function finish(XLSX, ws, product, isBlind, fabric, groups, truncated) {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Pricing')
  let conflicts = []
  if (!isBlind) {
    const dbs = dbsWorksheet(XLSX, [{ product, groups }])
    XLSX.utils.book_append_sheet(wb, dbs.ws, 'DBS')
    conflicts = dbs.conflicts
  }
  const safeName = [product.name || 'Product', isBlind && fabric ? fabric.name : null]
    .filter(Boolean).join('_').replace(/[^a-zA-Z0-9]+/g, '_')
  XLSX.writeFile(wb, `Pricing_${safeName}.xlsx`)
  return { groupCount: groups.length, truncated, dbsConflicts: conflicts }
}
