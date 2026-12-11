import {
  ClipboardIcon, ReceiptIcon, ShelfIcon, CartIcon, ChartIcon, BoxIcon, TruckIcon,
  WrenchIcon, SlidersIcon, SwatchIcon, TagIcon, BuildingIcon, TrashIcon, InboxIcon,
  RulerIcon, HomeIcon, ChevronRightIcon,
} from './Icons'

/**
 * The workshop's navigation, always on screen.
 *
 * Grouped by how often each part is used: the daily screens first, the
 * libraries they draw on next, and setup, which is touched once and left,
 * last. Setup folds shut unless one of its pages is open, so the sidebar fits
 * a 768px-tall laptop screen without scrolling.
 */
const GROUPS = [
  { title: 'Workshop', items: [
    { tab: 'bom',     label: 'Jobs',       Icon: ClipboardIcon },
    { tab: 'orders',  label: 'Orders',     Icon: ReceiptIcon },
    { tab: 'stock',   label: 'Stock',      Icon: ShelfIcon },
    { tab: 'reorder', label: 'To order',   Icon: CartIcon },
    { tab: 'stats',   label: 'Statistics', Icon: ChartIcon },
  ] },
  { title: 'Library', items: [
    { tab: 'components', label: 'Components', Icon: BoxIcon },
    { tab: 'suppliers',  label: 'Suppliers',  Icon: TruckIcon },
    { tab: 'products',   label: 'Products',   Icon: WrenchIcon },
  ] },
]

const SETUP = [
  { tab: 'admin', section: 'options',           label: 'Options',           Icon: SlidersIcon },
  { tab: 'admin', section: 'fabric_categories', label: 'Fabric categories', Icon: SwatchIcon },
  { tab: 'admin', section: 'component_kinds',   label: 'Component kinds',   Icon: TagIcon },
  { tab: 'admin', section: 'company_details',   label: 'Company details',   Icon: BuildingIcon },
  { tab: 'admin', section: 'deleted_records',   label: 'Deleted items',     Icon: TrashIcon },
]

const LINKS = [
  { href: '/submit',      label: 'Submit a PO',  Icon: InboxIcon },
  { href: '/romanblinds', label: 'Roman blinds', Icon: RulerIcon },
  { href: '/',            label: 'Home',         Icon: HomeIcon },
]

function NavButton({ it, tab, section, onGo, badges }) {
  const active = it.tab === tab && (!it.section || it.section === section)
  return (
    <button type="button"
      className={`sidebar-link${active ? ' active' : ''}`}
      aria-current={active ? 'page' : undefined}
      onClick={() => onGo(it.tab, it.section || null)}>
      <it.Icon size={17} />{it.label}
      {badges[it.tab] > 0 && <span className="sidebar-badge">{badges[it.tab]}</span>}
    </button>
  )
}

export default function Sidebar({ tab, section, onGo, badges = {} }) {
  const inSetup = tab === 'admin'
  return (
    <nav className="sidebar" aria-label="Main">
      <a href="/" className="sidebar-brand">
        <img src="/favicon.png" alt="" width={24} height={24} style={{ borderRadius: 5 }} />
        Curtain Ideas
      </a>

      {GROUPS.map(g => (
        <div key={g.title} style={{ display: 'contents' }}>
          <div className="sidebar-section">{g.title}</div>
          {g.items.map(it => <NavButton key={it.label} it={it} tab={tab} section={section} onGo={onGo} badges={badges} />)}
        </div>
      ))}

      {/* Keyed on inSetup so it opens when a setup page is shown, and the
          person can still fold it by hand. */}
      <details className="sidebar-group" open={inSetup} key={inSetup ? 'open' : 'shut'}>
        <summary className="sidebar-section">Setup <ChevronRightIcon size={13} /></summary>
        {SETUP.map(it => <NavButton key={it.label} it={it} tab={tab} section={section} onGo={onGo} badges={badges} />)}
      </details>

      <div className="sidebar-spacer" />
      <div className="sidebar-foot">
        {LINKS.map(l => (
          <a key={l.href} href={l.href} className="sidebar-link">
            <l.Icon size={17} />{l.label}
          </a>
        ))}
      </div>
    </nav>
  )
}
