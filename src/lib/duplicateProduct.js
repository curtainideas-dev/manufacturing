/**
 * The rows a product duplicate inserts.
 *
 * Copies every column, so a field added to products or product_components
 * later is carried over without anyone remembering to list it here. The
 * previous version named each field it copied, and quietly dropped the ones
 * it didn't name: a line's discount, its colour group, its job role and
 * alternatives, whether it groups by kind, and its own width-qty table.
 *
 * Takes rows exactly as the database returns them (select '*'), NOT the
 * app's in-memory copies: those carry extras such as `component` and
 * `component_count`, and a linked schedule's qty_map folded into width_qty.
 *
 * Pure — no React, no Supabase.
 */

/** The new product row: the source's fields under a new name, unarchived. */
export function productCopy(source, newName) {
  // eslint-disable-next-line no-unused-vars
  const { id, created_at, ...fields } = source
  return {
    ...fields,
    name: newName,
    // NOT NULL in the schema; older rows may only have `category`.
    product_type: fields.product_type || fields.category || 'track',
    archived: false,
  }
}

/** The new recipe lines: every field of each source line, on the new product. */
export function recipeCopy(sourceLines, newProductId) {
  // eslint-disable-next-line no-unused-vars
  return sourceLines.map(({ id, created_at, product_id, ...fields }) => ({
    ...fields,
    product_id: newProductId,
  }))
}
