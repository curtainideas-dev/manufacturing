import { useState } from 'react'
import { PlusIcon } from '../components/Icons'
import NewJobModal from '../components/NewJobModal'
import { STAGES } from '../lib/jobStages'
import { clickable } from '../lib/clickable'

const formatDate = d => d ? new Date(d).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : ''

// What kind of work is in a job. Deliberately quieter than the stage — the
// stage is what you act on, this is what you're looking at.
const TYPE_META = {
  track: { label: 'Tracks', cls: 'tag-green' },
  blind: { label: 'Blinds', cls: 'tag-blue' },
}

// Stages where a job is waiting on someone in the workshop. They step forward
// in the counts at the top when anything is in them.
const NEEDS_SOMEONE = new Set(['to_check', 'ready'])

/** A job's type: what it was created as, else what its windows are. */
function jobType(job, products) {
  if (job.product_type) return job.product_type
  const first = (job.mfg_windows || job.windows || [])
    .map(w => products.find(p => p.id === w.product_id)?.product_type)
    .find(Boolean)
  return first || null
}

// Picked up jobs pile up; the list shows the latest few until asked for more.
const PICKED_UP_SHOWN = 5

const money = n => `$${Number(n).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/**
 * Margin, once a sell price is in. Against the frozen cost, else today's — the
 * same figure the job's own page shows.
 */
function marginOf(job, cost) {
  if (job.sell_price == null || job.sell_price === '') return null
  const sell = Number(job.sell_price)
  return sell > 0 && cost != null && cost > 0 ? ((sell - cost) / sell) * 100 : null
}

function JobRow({ job, products, cost, onOpen }) {
  const type   = TYPE_META[jobType(job, products)]
  const count  = (job.mfg_windows || job.windows || []).length
  const hasSell = job.sell_price != null && job.sell_price !== ''
  const margin = marginOf(job, cost)
  return (
    <tr className="clickable" {...clickable(() => onOpen(job))}
      aria-label={job.customer_name || 'Untitled job'}>
      <td>
        <div className="name">{job.customer_name || 'Untitled job'}</div>
        {job.job_number && <div className="sub">#{job.job_number}</div>}
      </td>
      <td className="shrink">{type && <span className={`tag ${type.cls}`}>{type.label}</span>}</td>
      <td className="muted">{formatDate(job.created_at)}</td>
      <td className="num">{count}</td>
      <td className="num" title={cost != null && cost > 0 ? `Cost ${money(cost)}` : 'No cost yet'}>
        {hasSell ? money(job.sell_price) : <span className="muted">—</span>}
      </td>
      <td className="num" style={{
        fontWeight: 600,
        color: margin == null ? 'var(--warm-300)' : margin < 0 ? 'var(--danger)' : 'var(--accent-text)',
      }}>
        {margin == null ? (hasSell ? 'No cost' : '—') : `${margin < 0 ? '−' : ''}${Math.abs(margin).toFixed(1)}%`}
      </td>
    </tr>
  )
}

export default function JobList({ jobs, products = [], costs = {}, onOpen, onCreate, creating }) {
  const [newOpen, setNewOpen]       = useState(false)
  const [showAllDone, setShowAllDone] = useState(false)

  const byStage = Object.fromEntries(STAGES.map(s => [s.id, jobs.filter(j => j.status === s.id)]))
  // Anything with a status the app doesn't know yet still shows, under Received.
  const known = new Set(STAGES.map(s => s.id))
  byStage.received = [...byStage.received, ...jobs.filter(j => !known.has(j.status))]

  const jump = (id) => document.getElementById(`stage-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <>
      <div className="header">
        <div className="header-title">Jobs</div>
        <div className="header-actions">
          <button className="btn btn-primary btn-sm" onClick={() => setNewOpen(true)}>
            <PlusIcon size={15} /> New job
          </button>
        </div>
      </div>

      <div className="scroll-area">
        {/* Every stage at a glance; click one to jump to it. Empty stages step
            back so the eye lands on where the work is. */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 8, padding: 16 }}>
          {STAGES.map(s => {
            const n = byStage[s.id].length
            const cls = n === 0 ? ' zero' : NEEDS_SOMEONE.has(s.id) ? ' attn' : ''
            return (
              <button key={s.id} className={`summary-card${cls}`} onClick={() => jump(s.id)}
                disabled={n === 0} aria-label={`${s.label}: ${n}`}
                style={{ cursor: n ? 'pointer' : 'default', padding: '10px 4px' }}>
                <div className="summary-val">{n}</div>
                <div className="summary-lbl">{s.label}</div>
              </button>
            )
          })}
        </div>

        {STAGES.map(s => {
          let list = byStage[s.id]
          if (list.length === 0) return null
          const isDone = s.id === 'completed'
          const hidden = isDone && !showAllDone ? Math.max(0, list.length - PICKED_UP_SHOWN) : 0
          if (hidden) list = list.slice(0, PICKED_UP_SHOWN)
          return (
            <div key={s.id} id={`stage-${s.id}`} style={{ scrollMarginTop: 70 }}>
              <div className="section-title" style={{ padding: '8px 16px' }}>
                {s.label} · {byStage[s.id].length}
              </div>
              <div style={{ padding: '0 16px', marginBottom: 16 }}>
                <div className="card">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th className="shrink">Type</th>
                        <th>Created</th>
                        <th className="num">Windows</th>
                        <th className="num">Sell</th>
                        <th className="num">Margin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map(job => <JobRow key={job.id} job={job} products={products} cost={costs[job.id]?.cost ?? null} onOpen={onOpen} />)}
                    </tbody>
                  </table>
                </div>
                {hidden > 0 && (
                  <button className="btn btn-secondary btn-block btn-sm" style={{ marginTop: 8 }}
                    onClick={() => setShowAllDone(true)}>
                    Show {hidden} more
                  </button>
                )}
              </div>
            </div>
          )
        })}

        {jobs.length === 0 && (
          <div style={{ padding: '0 16px' }}>
            <div className="card">
              <div className="empty-state">
                <div className="empty-icon">📋</div>
                <div className="empty-title">Start your first job</div>
                <div className="empty-desc">Jobs from Submit a PO land here too.</div>
              </div>
            </div>
          </div>
        )}
      </div>

      <NewJobModal open={newOpen} onClose={() => setNewOpen(false)} onCreate={onCreate} creating={creating} />
    </>
  )
}
