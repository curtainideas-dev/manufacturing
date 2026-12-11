import { PlusIcon } from '../components/Icons'
import { poDisplayNumber, poGrandTotal } from '../lib/poEngine'
import { clickable } from '../lib/clickable'

const STATUS_META = {
  draft:     { label: 'Draft',     pill: 'pill-orange' },
  sent:      { label: 'Sent',      pill: 'pill-blue'   },
  received:  { label: 'Received',  pill: 'pill-green'  },
  cancelled: { label: 'Cancelled', pill: 'pill-red'    },
}

const fmtMoney = n => Number(n || 0).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const formatDate = d => d ? new Date(d).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

// How old an order is, for the Sent list: the one status fact the section
// heading doesn't already say. Counted from when it was raised.
const daysSince = d => d ? Math.floor((Date.now() - new Date(d).getTime()) / 86400000) : null

export default function PurchaseOrderList({ purchaseOrders, onOpen, onNew }) {
  const draft     = purchaseOrders.filter(p => p.status === 'draft')
  const sent      = purchaseOrders.filter(p => p.status === 'sent')
  const received  = purchaseOrders.filter(p => p.status === 'received')
  const cancelled = purchaseOrders.filter(p => p.status === 'cancelled')

  const outstandingValue = [...draft, ...sent].reduce((s, po) => s + poGrandTotal(po.lines), 0)

  const Section = ({ title, list, status }) => {
    if (list.length === 0) return null
    return (
      <>
        <div className="section-title" style={{ padding: '8px 16px' }}>{title} · {list.length}</div>
        <div style={{ padding: '0 16px', marginBottom: 16 }}>
          <div className="card">
            {/* Fixed widths so the columns line up from one section to the next. */}
            <table className="data-table" style={{ tableLayout: 'fixed' }}>
              <thead>
                <tr>
                  <th style={{ width: '30%' }}>Supplier</th>
                  <th style={{ width: '20%' }}>PO</th>
                  <th style={{ width: '18%' }}>Created</th>
                  <th className="num" style={{ width: '9%' }}>Items</th>
                  <th className="num" style={{ width: '10%' }}>{status === 'sent' ? 'Age' : ''}</th>
                  <th className="num" style={{ width: '13%' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {list.map(po => {
                  const meta  = STATUS_META[po.status] || STATUS_META.draft
                  const total = poGrandTotal(po.lines)
                  const count = (po.lines || []).length
                  const days  = daysSince(po.created_at)
                  return (
                    <tr key={po.id} className="clickable" {...clickable(() => onOpen(po))}
                      aria-label={`${po.supplier?.name || 'No supplier'}, ${meta.label}`}>
                      <td className="name">{po.supplier?.name || 'No supplier'}</td>
                      <td className="muted">{poDisplayNumber(po)}</td>
                      <td className="muted">{formatDate(po.created_at)}</td>
                      <td className="num">{count || '—'}</td>
                      <td className="num">
                        {status === 'sent' && days != null && (
                          <span className={`pill ${days > 14 ? 'pill-orange' : 'pill-blue'}`}>
                            {days === 0 ? 'Today' : `${days} day${days !== 1 ? 's' : ''}`}
                          </span>
                        )}
                      </td>
                      <td className="num" style={{ fontWeight: 700 }}>${fmtMoney(total)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <div className="header">
        <div className="header-title">Purchase Orders</div>
        <div className="header-actions">
          <button className="btn btn-primary btn-sm" onClick={onNew}>
            <PlusIcon size={15} /> New order
          </button>
        </div>
      </div>

      <div className="scroll-area">
        <div style={{ padding: '12px 16px 0' }}>
          <div style={{
            background: 'var(--accent-dark)', color: '#fff',
            borderRadius: 'var(--radius)', padding: '14px 18px',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <div>
              <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', opacity: 0.75, marginBottom: 4 }}>
                Outstanding orders
              </div>
              <div style={{ fontSize: '1.625rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>${fmtMoney(outstandingValue)}</div>
            </div>
            <div style={{ textAlign: 'right', opacity: 0.8, fontSize: 'var(--text-sm)' }}>
              {draft.length} draft · {sent.length} sent
            </div>
          </div>
        </div>

        <div style={{ marginTop: 16 }}>
          <Section title="Draft"     list={draft}     status="draft" />
          <Section title="Sent"      list={sent}      status="sent" />
          <Section title="Received"  list={received}  status="received" />
          <Section title="Cancelled" list={cancelled} status="cancelled" />
        </div>

        {purchaseOrders.length === 0 && (
          <div style={{ padding: '0 16px' }}>
            <div className="card">
              <div className="empty-state">
                <div className="empty-icon">🧾</div>
                <div className="empty-title">No purchase orders yet</div>
                <div className="empty-desc">Click New order to reorder stock from a supplier.</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
