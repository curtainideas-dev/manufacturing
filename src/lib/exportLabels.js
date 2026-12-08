/**
 * exportLabels
 *
 * Thermal-label PDFs for a job:
 *   - exportPackagingLabels: 62 x 40 mm, one per window, goes on the packaging.
 *     A TRACK gets logo, item i/n, customer, job #, window, product and W×H,
 *     with customer and window the largest lines. No dates.
 *
 *     A BLIND gets a different label, because a different set of facts is
 *     what gets checked against the order when the box is opened — and the
 *     ones that are wrong are remakes, not annoyances. It carries the finished
 *     size, the fabric and its colour, the base bar colour, the control side
 *     and whether it is an over or under roll. The product name comes off to
 *     make room: on a 62 x 40mm label something has to.
 *
 *     Which parts print as spec is the on_label tick on the KIND (see
 *     supabase_kind_on_label.sql), not a hard-coded search for "base rail" —
 *     the same shape as the cut sheet's own tick, and for the same reason.
 *   - exportTrackLabels: 62 x 15 mm strip, one per window, on the track/tube.
 *     Job # and window as the main lines; item i/n + year of manufacture
 *     in fine print. TRACKS ONLY — a blind does not get one. Its tube label
 *     would go on the tube itself, and a sticker under the rolled fabric is
 *     enough to cone the blind.
 *   - exportPartsLabels: 62 x 40 mm, for a separately-packaged parts bag. Logo,
 *     customer + job #, then a selected list of parts and quantities. Splits
 *     across multiple stickers when the list is long.
 *   - exportComponentLabels: 62 x 40 mm, one per selected stock component
 *     (or component + colour). Name is the largest element (used to identify
 *     the part when picking, and editable at print time), then part number,
 *     colour and pack size, supplier and min qty on the left, and a reorder
 *     QR code on the right: scanned with a phone, it opens the add-to-order
 *     step for that part.
 *
 * All print on a Brother QL-700 / QL-800 (black-only direct thermal), every
 * one off the same 62 mm continuous roll. jsPDF is loaded from CDN at runtime
 * (matches src/lib/exportPDF.js — no build-time dependency).
 *
 * Each export goes straight to the browser's print dialog (see
 * src/lib/printPDF.js) rather than downloading a file.
 */

import { printPDF } from './printPDF'
import { labelSpecs, jobProductType } from './bomEngine'
import { assemblySpec } from './exportCutSheet'
import { reorderUrl } from './route'

// ---- Sizes (mm) ----
const PKG_W = 62, PKG_H = 40   // packaging, parts and component labels
const TRK_W = 62, TRK_H = 15   // track/tube label
const BUSINESS_EMAIL = 'sales@curtainideas.com.au'
const BUSINESS_WEB   = 'curtainideas.com.au'

// The packaging label prints a black silhouette of this image (auto-converted at
// print time so it prints cleanly on the black-only printer). Same-origin file
// in /public — replace it to change the printed logo.
const LOGO_URL = '/logo.png'
// Set to a data URL to override the auto-loaded logo; null uses LOGO_URL, and
// if that can't load it falls back to the "Curtain Ideas" wordmark.
const LOGO_DATA_URL = null
const LOGO_MAX_H = 8        // mm — max printed logo height
const LOGO_MAX_W = 42       // mm — max printed logo width (wide wordmark)
// The QL leaves ~3mm unprintable at the top and bottom of every label (a fixed
// hardware feed margin). Keep all content this far from the top/bottom edges.
const SAFE = 3.5           // mm

const loadJsPDF = () => new Promise((resolve, reject) => {
  if (window.jspdf) return resolve(window.jspdf.jsPDF)
  const s = document.createElement('script')
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
  s.onload = () => resolve(window.jspdf.jsPDF)
  s.onerror = reject
  document.head.appendChild(s)
})

const loadQRCode = () => new Promise((resolve, reject) => {
  if (window.qrcode) return resolve(window.qrcode)
  const s = document.createElement('script')
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'
  s.onload = () => resolve(window.qrcode)
  s.onerror = reject
  document.head.appendChild(s)
})

// Draw a QR code as vector rects (crisp on a direct-thermal printer, no
// canvas/PNG round-trip) at (x, y), sized size x size mm.
function drawQR(doc, qrFactory, text, x, y, size) {
  const qr = qrFactory(0, 'M')
  qr.addData(String(text ?? ''))
  qr.make()
  const count = qr.getModuleCount()
  const cell  = size / count
  doc.setFillColor(0, 0, 0)
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) doc.rect(x + c * cell, y + r * cell, cell, cell, 'F')
    }
  }
}

// Load LOGO_URL and convert it to a black silhouette on a transparent
// background (any non-white/opaque pixel → black). Returns { url, aspect } or null.
async function loadMonoLogo() {
  try {
    const img = await new Promise((res, rej) => {
      const im = new Image()
      im.onload = () => res(im)
      im.onerror = rej
      im.src = LOGO_URL
    })
    const natW = img.naturalWidth || 1
    const natH = img.naturalHeight || 1
    const w = 240
    const h = Math.max(1, Math.round(natH * (w / natW)))
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    const ctx = cv.getContext('2d')
    ctx.drawImage(img, 0, 0, w, h)
    const imgData = ctx.getImageData(0, 0, w, h)
    const px = imgData.data
    for (let k = 0; k < px.length; k += 4) {
      const a   = px[k + 3]
      const lum = 0.299 * px[k] + 0.587 * px[k + 1] + 0.114 * px[k + 2]
      if (a > 128 && lum < 240) {
        px[k] = 0; px[k + 1] = 0; px[k + 2] = 0; px[k + 3] = 255
      } else {
        px[k + 3] = 0 // transparent
      }
    }
    ctx.putImageData(imgData, 0, 0)
    return { url: cv.toDataURL('image/png'), aspect: w / h }
  } catch {
    return null
  }
}

// Truncate a string to fit maxWidth (mm) at the current font, adding an ellipsis.
function fitText(doc, text, maxWidth) {
  const str = String(text ?? '')
  if (doc.getTextWidth(str) <= maxWidth) return str
  let out = str
  while (out.length > 1 && doc.getTextWidth(out + '…') > maxWidth) {
    out = out.slice(0, -1)
  }
  return out + '…'
}

function saveName(prefix, job) {
  const customer = (job.customer_name || 'job').replace(/\s+/g, '_')
  const jobNo    = job.job_number ? `_${job.job_number}` : ''
  return `${prefix}_${customer}${jobNo}.pdf`
}

// The fabric a blind window was made in, off its own BOM line, so it reads
// exactly what the cut sheet and the stock deduction read.
function fabricOf(win) {
  const line = (win.bom || []).find(l => l.product_component_id === 'fabric-slot')
  // Name and colour only: the fabric code is not what anyone checks the
  // blind against.
  if (!line?.component) return null
  const name = line.component.name
  return line.colour_variant?.name ? `${name} · ${line.colour_variant.name}` : name
}

// ===== Packaging label — 62 x 40 mm =====
//
// optionDefsFor and kinds are only needed for blinds, and both default, so a
// caller that only ever prints track labels is unaffected.
export async function exportPackagingLabels(job, windowsWithBOM, products, {
  optionDefsFor = () => [], kinds = [],
} = {}) {
  const jsPDF = await loadJsPDF()
  const logo  = LOGO_DATA_URL ? { url: LOGO_DATA_URL, aspect: null } : await loadMonoLogo()

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [PKG_W, PKG_H] })
  const PW = doc.internal.pageSize.getWidth()
  const M  = 3
  const textW = PW - M * 2

  const windows = windowsWithBOM || []
  const isBlindJob = jobProductType(job, windows, products) === 'blind'

  for (let i = 0; i < windows.length; i++) {
    if (i > 0) doc.addPage([PKG_W, PKG_H], 'landscape')
    const win     = windows[i]
    const product = products.find(p => p.id === win.product_id)
    const headerBottom = drawLogoHeader(doc, logo, PW, `${i + 1}/${windows.length}`)

    let y = headerBottom + 4

    if (isBlindJob) {
      /* ---------------------------------------------------------- a blind --
       * Ordered top to bottom by what gets checked first when the box is
       * opened: whose it is, which window, then the size, then the three
       * specs that decide whether the blind is right or is a remake.
       *
       * Customer and window are the two biggest lines, at the same sizes as
       * the track label. Six lines then fit between the rule and the QL's
       * unprintable bottom margin only just: the last baseline lands at
       * ~36.3mm on a 40mm label. The leading below is measured to that, so a
       * line added here does not quietly print off the bottom edge.
       * ------------------------------------------------------------------ */
      y += 0.8
      doc.setFont('helvetica', 'bold'); doc.setFontSize(14)
      doc.text(fitText(doc, job.customer_name || 'Untitled', textW), M, y)
      y += 5

      doc.setFont('helvetica', 'bold'); doc.setFontSize(13)
      doc.text(fitText(doc, win.label || `Window ${i + 1}`, textW), M, y)
      y += 4.8

      // The size. Finished, as ordered — never the cut size, which is a
      // different number and belongs at the saw, not on a box going to a
      // customer.
      doc.setFont('helvetica', 'bold'); doc.setFontSize(12)
      doc.text(fitText(doc, `${win.width_mm} × ${win.drop_mm}`, textW - 16), M, y)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7)
      doc.text('W × H mm', PW - M, y, { align: 'right' })
      y += 3.6

      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5)
      doc.text(fitText(doc, fabricOf(win) || 'Fabric —', textW), M, y)
      y += 3

      // Whatever kinds are ticked for the label — the base bar and its colour
      // on the standard setup.
      const specs = labelSpecs(win.bom || [], kinds)
      if (specs.length > 0) {
        doc.text(fitText(doc, specs.map(sp => `${sp.role}: ${sp.value}`).join('   '), textW), M, y)
      }
      y += 3.6

      // The two that are a remake if they are the wrong way round, so they
      // print bold and last, where the eye lands.
      const { roll, control } = assemblySpec(win, optionDefsFor(win.product_id))
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9)
      doc.text(fitText(doc, [
        control ? `Control ${control}` : 'Control —',
        roll || 'Roll —',
      ].join('   ·   '), textW), M, y)
    } else {
      /* ---------------------------------------------------------- a track --
       * Customer and window are what the team reads off the box, so they are
       * the two biggest lines. The DOM/DOI dates came off to make room: the
       * size is now the last line, its baseline at ~34.7mm on a 40mm label.
       * ------------------------------------------------------------------ */
      y += 1
      doc.setFont('helvetica', 'bold'); doc.setFontSize(14)
      doc.text(fitText(doc, job.customer_name || 'Untitled', textW), M, y); y += 4.2

      doc.setFont('helvetica', 'normal'); doc.setFontSize(8)
      doc.text(fitText(doc, job.job_number ? `Job #${job.job_number}` : 'No job #', textW), M, y); y += 5.2

      doc.setFont('helvetica', 'bold'); doc.setFontSize(13)
      doc.text(fitText(doc, win.label || `Window ${i + 1}`, textW), M, y); y += 4

      doc.setFont('helvetica', 'normal'); doc.setFontSize(8)
      doc.text(fitText(doc, product?.name || '—', textW), M, y); y += 4.8

      doc.setFont('helvetica', 'bold'); doc.setFontSize(10)
      // Width only: a track has no height to check.
      doc.text(fitText(doc, `Width ${win.width_mm} mm`, textW), M, y)
    }
  }

  printPDF(doc, saveName('PackagingLabels', job))
}

// ===== Track/tube label — 62 x 15 mm (products unused; kept for a consistent signature) =====
export async function exportTrackLabels(job, windowsWithBOM) {
  const jsPDF = await loadJsPDF()

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [TRK_W, TRK_H] })
  const PW = doc.internal.pageSize.getWidth()
  const M  = 2

  const windows = windowsWithBOM || []
  for (let i = 0; i < windows.length; i++) {
    if (i > 0) doc.addPage([TRK_W, TRK_H], 'landscape')
    const win = windows[i]
    doc.setTextColor(0, 0, 0)

    // Content kept inside the printable safe zone (~3mm unprintable top/bottom)
    // Line 1 (main): job number (left) + item counter (top-right)
    const counter = `${i + 1}/${windows.length}`
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7)
    doc.text(counter, PW - M, 5.1, { align: 'right' })
    const counterW = doc.getTextWidth(counter)
    doc.setFontSize(8)
    doc.text(fitText(doc, job.job_number ? `Job #${job.job_number}` : 'No job #', PW - M * 2 - counterW - 2), M, 5.1)

    // Line 2 (main): window / room name
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5)
    doc.text(fitText(doc, win.label || `Window ${i + 1}`, PW - M * 2), M, 7.5)

    // Line 3 (fine print): email (left) + MFG year (right)
    const mfgYear = (job.date_manufacture || '').slice(0, 4) || '—'
    doc.setFontSize(5)
    doc.text(BUSINESS_EMAIL, M, 9.6)
    doc.text(`MFG ${mfgYear}`, PW - M, 9.6, { align: 'right' })

    // Line 4 (fine print): website
    doc.text(BUSINESS_WEB, M, 11.5)
  }

  printPDF(doc, saveName('TrackLabels', job))
}

// Draw the logo header (+ optional page counter) and return the header bottom Y.
function drawLogoHeader(doc, logo, PW, pageLabel) {
  const M = 3
  let headerBottom
  if (logo && logo.aspect) {
    const fmt   = logo.url.includes('image/jpeg') ? 'JPEG' : 'PNG'
    const logoH = Math.min(LOGO_MAX_H, LOGO_MAX_W / logo.aspect)
    const logoW = logoH * logo.aspect
    doc.addImage(logo.url, fmt, M, SAFE, logoW, logoH)
    headerBottom = SAFE + Math.max(logoH, 5.5)
  } else if (logo) {
    doc.addImage(logo.url, logo.url.includes('image/jpeg') ? 'JPEG' : 'PNG', M, SAFE, 0, LOGO_MAX_H)
    headerBottom = SAFE + LOGO_MAX_H
  } else {
    doc.setTextColor(0, 0, 0)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11)
    doc.text('Curtain Ideas', M, SAFE + 4)
    headerBottom = SAFE + 6
  }
  if (pageLabel) {
    doc.setTextColor(0, 0, 0)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11)
    doc.text(pageLabel, PW - M, SAFE + 3.5, { align: 'right' })
  }
  doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.2)
  doc.line(M, headerBottom, PW - M, headerBottom)
  return headerBottom
}

// ===== Parts-list label — 62 x 40 mm, split across stickers when long =====
// parts: [{ name, qty }]
export async function exportPartsLabels(job, parts) {
  const jsPDF = await loadJsPDF()
  const logo  = LOGO_DATA_URL ? { url: LOGO_DATA_URL, aspect: null } : await loadMonoLogo()

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [PKG_W, PKG_H] })
  const PW = doc.internal.pageSize.getWidth()
  const M  = 3
  const textW = PW - M * 2

  const list  = (parts || []).filter(p => p && p.name && Number(p.qty) > 0)
  const ROWS_PER_PAGE = 6
  const pages = Math.max(1, Math.ceil(list.length / ROWS_PER_PAGE))

  for (let pg = 0; pg < pages; pg++) {
    if (pg > 0) doc.addPage([PKG_W, PKG_H], 'landscape')
    const headerBottom = drawLogoHeader(doc, logo, PW, pages > 1 ? `${pg + 1}/${pages}` : null)

    // Identity line — customer + job #
    let y = headerBottom + 4
    doc.setTextColor(0, 0, 0)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9)
    const ident = `${job.job_number ? `Job #${job.job_number}` : 'No job #'}  ·  ${job.customer_name || 'Untitled'}`
    doc.text(fitText(doc, ident, textW), M, y)
    y += 4.8

    // Parts rows — name (left) + qty (right)
    const qtyX  = PW - M
    const nameW = textW - 12
    for (const p of list.slice(pg * ROWS_PER_PAGE, (pg + 1) * ROWS_PER_PAGE)) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8)
      doc.text(fitText(doc, String(p.name), nameW), M, y)
      doc.setFont('helvetica', 'bold')
      doc.text(String(p.qty), qtyX, y, { align: 'right' })
      y += 3.2
    }
  }

  printPDF(doc, saveName('PartsLabels', job))
}

// Set the largest font size, from `max` down to `min`, at which text fits
// `width`. Long text then still gets fitText's ellipsis at `min`.
function shrinkToFit(doc, text, width, max, min) {
  let size = max
  doc.setFontSize(size)
  while (size > min && doc.getTextWidth(String(text ?? '')) > width) doc.setFontSize(size -= 0.5)
}

// ===== Component stock / reorder label — 62 x 40 mm continuous =====
// items: [{ componentId, suffix, name, partNumber, colour, packSize, supplier, minQty, unit }]
//
// Same 62mm continuous roll and 62 x 40 size as the packing label, so every
// label the workshop prints comes off one roll.
//
//   ┌──────────────────────────────┐
//   │ Name, full width             │  biggest element: what a picker looks for
//   ├──────────────────────────────┤
//   │ PART-NO          ▓▓▓▓▓▓▓▓    │
//   │ Colour · Pack    ▓▓ QR ▓▓    │  QR = reorder link (lib/route.js)
//   │ Supplier         ▓▓▓▓▓▓▓▓    │
//   │ Min 10 each  Scan to raise PO│
//   └──────────────────────────────┘
//
// The name may be a clearer one typed in the print dialog rather than the
// library's, and steps down from 16pt to 11pt before it is cut short. The QR
// code opens the add-to-order step for this exact part and colour, on the
// supplier's open draft PO or a new one; at 19mm (~0.5mm a square) a phone
// reads it first time off a 300dpi thermal print. Everything sits inside the
// QL's ~3.5mm unprintable top and bottom margin.
export async function exportComponentLabels(items) {
  const jsPDF  = await loadJsPDF()
  const qrcode = await loadQRCode()

  const list = (items || []).filter(it => it && it.name)
  if (list.length === 0) return

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [PKG_W, PKG_H] })
  const PW = doc.internal.pageSize.getWidth()
  const M  = 3
  const fullW = PW - M * 2
  const QR  = 19
  const qrX = PW - M - QR
  const qrY = 13.5
  const colW = qrX - M - 3   // left column — 3mm gap before the QR

  for (let i = 0; i < list.length; i++) {
    if (i > 0) doc.addPage([PKG_W, PKG_H], 'landscape')
    const it = list[i]
    doc.setTextColor(0, 0, 0)

    doc.setFont('helvetica', 'bold')
    shrinkToFit(doc, it.name, fullW, 16, 11)
    doc.text(fitText(doc, it.name, fullW), M, 9.5)

    doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.2)
    doc.line(M, 11.5, PW - M, 11.5)

    // Part number — for reordering, monospace
    doc.setFont('courier', 'bold')
    shrinkToFit(doc, it.partNumber || '—', colW, 11, 8)
    doc.text(fitText(doc, it.partNumber || '—', colW), M, 17.5)

    const detail = [it.colour, it.packSize].filter(Boolean).join(' · ')
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5)
    if (detail) doc.text(fitText(doc, detail, colW), M, 22.5)

    doc.setFontSize(8)
    doc.text(fitText(doc, it.supplier || '—', colW), M, 27.5)

    doc.setFont('helvetica', 'bold'); doc.setFontSize(9)
    doc.text(fitText(doc, `Min ${it.minQty ?? 0} ${it.unit || ''}`.trim(), colW), M, 33)

    drawQR(doc, qrcode,
      it.componentId ? reorderUrl(it.componentId, it.suffix) : (it.partNumber || it.name),
      qrX, qrY, QR)

    // Says what the code does, so nobody scans it expecting a stock lookup.
    if (it.componentId) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7)
      doc.text('Scan to raise PO', qrX + QR / 2, qrY + QR + 2.8, { align: 'center' })
    }
  }

  const date = new Date().toISOString().slice(0, 10)
  printPDF(doc, `ComponentLabels_${date}.pdf`)
}
