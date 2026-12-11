import { ChevronRightIcon, InboxIcon, ClipboardIcon, RulerIcon, SlidersIcon } from '../components/Icons'

/**
 * The front door.
 *
 * Four ways in, because there are four jobs to do here and they belong to
 * different people. Submitting a PO is Sandi's day; Manufacturing
 * is the factory's; Admin is setup nobody touches weekly. Landing all of them
 * on the same seven-tab screen meant everyone navigating past the six tabs
 * that were not theirs.
 *
 * Roman Blinds is the workroom's calculator — a finished size in, a cut sheet
 * out, nothing saved — so it sits beside Manufacturing rather than inside it,
 * and ahead of Admin, which stays last because it is used least.
 *
 * Deliberately not behind the app's data load — this page needs nothing from
 * Supabase, so it paints instantly and the wait happens after the choice, not
 * before it.
 */

const TILES = [
  {
    href:  '/submit',
    Icon:  InboxIcon,
    title: 'Submit a PO',
    desc:  'Send a purchase order in. Attach the PDF, fill in the details, and the job is created.',
    tone:  'var(--accent-bg)',
  },
  {
    href:  '/manufacturing',
    Icon:  ClipboardIcon,
    title: 'Manufacturing',
    desc:  'Jobs, supplier orders, stock, components and products. The day-to-day workshop screens.',
    tone:  'var(--warning-bg)',
  },
  {
    href:  '/romanblinds',
    Icon:  RulerIcon,
    title: 'Roman Blinds',
    desc:  'Work out a roman blind from its finished size — the fabric to cut, where to mark every pocket, and a sheet to print.',
    tone:  'var(--success-bg)',
  },
  {
    href:  '/manufacturing/setup/options',
    Icon:  SlidersIcon,
    title: 'Setup',
    desc:  'Options, component kinds, fabric categories, and anything deleted by mistake.',
    tone:  'var(--warm-100)',
  },
]

export default function HomePage() {
  return (
    <div className="app" style={{ minHeight: '100dvh' }}>
      <div className="header">
        <img src="/favicon.png" alt="" width={28} height={28} style={{ borderRadius: 6 }} />
        <div className="header-title">Curtain Ideas</div>
      </div>

      <div className="scroll-area">
        <div className="page page-mid" style={{ paddingTop: 32 }}>
          <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 700, letterSpacing: '-0.01em', margin: '0 4px 4px' }}>
            What would you like to do?
          </h1>
          <p style={{ color: 'var(--warm-300)', fontSize: 'var(--text-base)', margin: '0 4px 20px' }}>
            Pick the part of the workshop you need.
          </p>

          <div className="home-tiles">
            {TILES.map(t => (
              <a key={t.href} href={t.href} style={{ textDecoration: 'none', color: 'inherit' }}>
                <div className="card" style={{
                  display: 'flex', alignItems: 'center', gap: 14,
                  padding: '18px 16px', cursor: 'pointer',
                }}>
                  <div style={{
                    width: 52, height: 52, borderRadius: 14, flexShrink: 0,
                    background: t.tone, display: 'flex', color: 'var(--accent-dark)',
                    alignItems: 'center', justifyContent: 'center',
                  }}>
                    <t.Icon size={24} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: '1.0313rem', fontWeight: 700, marginBottom: 3 }}>{t.title}</div>
                    <div style={{ fontSize: '0.7813rem', color: 'var(--warm-300)', lineHeight: 1.45 }}>
                      {t.desc}
                    </div>
                  </div>
                  <ChevronRightIcon size={18} color="var(--warm-200)" style={{ flexShrink: 0 }} />
                </div>
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
