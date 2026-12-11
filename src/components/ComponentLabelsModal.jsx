import { useState, useEffect, useMemo } from 'react'
import { XIcon } from './Icons'
import { getStock } from '../lib/stockEngine'
import ModalOverlay from './Modal'

/**
 * How the part is bought, for the label: "Pack of 50", "5800mm bars".
 * Empty when there is nothing worth saying (a pack of one, or fabric).
 */
const packSizeOf = (c) => {
  if (c.order_type === 'bar') return c.bar_length_mm ? `${Number(c.bar_length_mm)}mm bars` : ''
  if (c.order_type === 'fabric') return ''
  const n = Number(c.pack_qty) || 1
  return n > 1 ? `Pack of ${n}` : ''
}

/**
 * Component picker for stock / reorder labels (62 x 40mm). Lists pack +
 * bar components (labour has no physical stock to label), one row per
 * component + colour combination. Ticked rows print one label each; the QR
 * code on each is a reorder link for that exact part and colour.
 */
export default function ComponentLabelsModal({ open, components, suppliers, stockMap, onClose, onPrint, printing }) {
  const [search, setSearch]     = useState('')
  const [selected, setSelected] = useState({})
  // Label names typed over the library name, by row key. Only for this print:
  // the component itself keeps its name.
  const [names, setNames]       = useState({})

  useEffect(() => {
    if (open) {
      setSearch('')
      setSelected({})
      setNames({})
    }
  }, [open])

  const supplierName = (c) => {
    if (c.supplier_id) return suppliers.find(s => s.id === c.supplier_id)?.name || c.supplier || ''
    return c.supplier || ''
  }

  const rows = useMemo(() => {
    const list = components.filter(c => c.order_type !== 'labour')
    const q = search.trim().toLowerCase()
    const filtered = !q ? list : list.filter(c =>
      c.name.toLowerCase().includes(q) ||
      (c.supplier_pn || '').toLowerCase().includes(q) ||
      supplierName(c).toLowerCase().includes(q)
    )
    const out = []
    filtered.forEach(c => {
      const variants = c.colour_variants || []
      const group = variants.length > 0 ? variants : [null]
      group.forEach(v => {
        const suffix   = v?.suffix || ''
        const basePn   = c.supplier_pn || ''
        const partNumber = basePn && suffix ? `${basePn}-${suffix}` : (basePn || suffix)
        const stock    = getStock(stockMap, c, v)
        out.push({
          key: `${c.id}__${suffix}`,
          componentId: c.id,
          suffix,
          packSize: packSizeOf(c),
          name: c.name,
          colour: v?.name || '',
          partNumber,
          supplier: supplierName(c),
          unit: c.unit,
          minQty: Number(stock?.qty_minimum) || 0,
          orderType: c.order_type,
        })
      })
    })
    return out
  }, [components, suppliers, stockMap, search])

  const barSection  = rows.filter(r => r.orderType === 'bar')
  const packSection = rows.filter(r => r.orderType !== 'bar')

  const toggle = (key) => setSelected(s => ({ ...s, [key]: !s[key] }))
  const selectedRows = rows.filter(r => selected[r.key])
  const labelName = (r) => (names[r.key] ?? r.name).trim() || r.name

  // A plain function, not a component: a component defined in here would be
  // a new type every render, remounting the name box and losing focus on
  // every keystroke.
  const renderSection = (title, list) => list.length === 0 ? null : (
    <div style={{ marginBottom: 12 }}>
      <div style={{
        fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase',
        letterSpacing: '0.08em', color: 'var(--warm-300)', padding: '6px 0',
      }}>{title}</div>
      {list.map(r => (
        <div key={r.key} style={{ borderBottom: '1px solid var(--warm-100)', padding: '9px 0' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
            <input type="checkbox" checked={!!selected[r.key]} onChange={() => toggle(r.key)}
              style={{ width: 18, height: 18, flexShrink: 0, accentColor: 'var(--accent)' }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>
                {r.name}{r.colour && <span style={{ fontWeight: 400, color: 'var(--warm-300)' }}> · {r.colour}</span>}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--warm-300)', fontFamily: 'monospace' }}>
                {r.partNumber || '—'}
              </div>
            </div>
          </label>
          {selected[r.key] && (
            <div style={{ marginLeft: 28, marginTop: 6 }}>
              <label className="field-label" htmlFor={`lbl-${r.key}`} style={{ fontSize: '0.75rem' }}>
                Name on label
              </label>
              <input id={`lbl-${r.key}`} className="field-input"
                value={names[r.key] ?? r.name}
                onChange={e => setNames(n => ({ ...n, [r.key]: e.target.value }))}
                style={{ fontSize: '0.875rem', padding: '6px 8px' }} />
            </div>
          )}
        </div>
      ))}
    </div>
  )

  return (
    <ModalOverlay open={open} onClose={onClose}>
      <div className="modal">
        <div className="modal-handle" />
        <div className="modal-header">
          <div className="modal-title">Print component labels</div>
          <button aria-label="Close" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--warm-300)', padding: 4 }}>
            <XIcon size={22} />
          </button>
        </div>

        <div className="modal-body" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--warm-300)', marginBottom: 10 }}>
            Tick the components to label — one 62 x 40mm sticker per component/colour.
            Scanning a label's QR code with a phone opens the reorder screen for that part.
          </div>
          <input className="field-input" placeholder="Search name, supplier or part no..."
            value={search} onChange={e => setSearch(e.target.value)}
            style={{ fontSize: '0.875rem', marginBottom: 8 }} />

          {rows.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 20px' }}>
              <div className="empty-desc">No components found.</div>
            </div>
          ) : (
            <>
              {renderSection('Tracks & tubes', barSection)}
              {renderSection('Components', packSection)}
            </>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" style={{ flex: 2 }}
            disabled={printing || selectedRows.length === 0}
            onClick={() => onPrint(selectedRows.map(r => ({ ...r, name: labelName(r) })))}>
            {printing ? 'Generating…' : `Print ${selectedRows.length} label${selectedRows.length !== 1 ? 's' : ''}`}
          </button>
        </div>
      </div>
    </ModalOverlay>
  )
}
