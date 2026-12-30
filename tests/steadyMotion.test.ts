import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')
const componentFiles = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? componentFiles(folder + '/' + entry.name) :
    entry.name.endsWith('.vue') ? [folder + '/' + entry.name] : [])

describe('stable low-stimulation accounting visuals', () => {
  it('keeps the reading header and background static without the former 8s flicker', () => {
    const main = css('assets/css/main.css')
    expect(main).toMatch(/\.cursed-text\s*\{[^}]*animation:\s*none;/s)
    expect(main).toMatch(/body::before\s*\{[^}]*animation:\s*none;/s)
    expect(main).not.toContain('@keyframes cursedFlicker')
  })
  it('does not retain unlimited CSS animation declarations in the ledger UI', () => {
    const files = ['assets/css/main.css', ...componentFiles('components')]
    for (const path of files) {
      expect(css(path), path).not.toMatch(/animation:\s*[^;\n]*\binfinite\b/)
    }
  })
  it('keeps success overlay dark and never inverts or flashes white', () => {
    const success = css('components/AppSuccessAnimation.vue')
    expect(success).toMatch(/\.success-overlay\s*\{[^}]*background:\s*rgba\(3, 3, 5, 0\.95\);/s)
    expect(success).not.toMatch(/blackFlashBg|invert\(1\)|contrast\(200%\)/)
    expect(success).toContain('success-overlay-enter-active')
  })
})

describe('quiet, readable surfaces', () => {
  it('uses soft static gradients rather than dense procedural grain or sweeping cards', () => {
    const main = css('assets/css/main.css')
    expect(main).not.toMatch(/feTurbulence|--noise-pattern|\.card:hover::after/)
    expect(main).toMatch(/body::before\s*\{[^}]*radial-gradient/s)
    expect(main).toContain('--text-glow: none')
    const app = css('app.vue')
    expect(app).not.toContain('Math.random')
    expect(app).toMatch(/\.jjk-bg-layer\s*\{[^}]*transition:\s*none;/s)
  })
  it('keeps primary button white text and ledger semantic colors above 4.5:1 contrast', () => {
    const main = css('assets/css/main.css')
    const luminance = (hex: string) => {
      const [r = 0, g = 0, b = 0] = (hex.match(/[0-9a-f]{2}/gi) ?? []).map(x => parseInt(x, 16)/255)
        .map(x => x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4)
      return .2126*r + .7152*g + .0722*b
    }
    const ratio = (a: string,b: string) => (Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05)
    for (const token of ['ink-light', 'success', 'danger']) {
      const value = main.match(new RegExp('--'+token+':\\s*(#[0-9A-F]{6})','i'))?.[1]
      expect(value).toBeTruthy()
      expect(ratio(value!, '#20182D')).toBeGreaterThanOrEqual(4.5)
    }
    const stops = main.match(/--mappa-grad:[^;]+/)![0].match(/#[0-9A-F]{6}/gi)!
    expect(stops).toHaveLength(2)
    stops.forEach(stop => expect(ratio('#FFFFFF', stop)).toBeGreaterThanOrEqual(4.5))
  })
})

it('keeps selected-actions as three full-width tap targets on narrow screens', () => {
  const list = css('components/ExpenseList.vue')
  expect(list).toMatch(/\.selection-btn\s*\{[^}]*min-height:\s*44px;[^}]*white-space:\s*nowrap;/s)
  expect(list).toMatch(/@media \(max-width: 480px\)\s*\{[\s\S]*?\.selection-actions\s*\{[^}]*grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)/)
})

describe('overlay stacking and simplified overview', () => {
  it('stacks bottom-sheet modals above the selection bar and allows tall sheets to scroll', () => {
    const main = css('assets/css/main.css')
    const list = css('components/ExpenseList.vue')
    const overlayZ = Number(main.match(/\.bottom-sheet-overlay\s*\{[^}]*z-index:\s*(\d+)/s)?.[1])
    const selectionZ = Number(list.match(/\.selection-bar\s*\{[^}]*z-index:\s*(\d+)/s)?.[1])
    expect(overlayZ).toBeGreaterThanOrEqual(1500)
    expect(overlayZ).toBeGreaterThan(selectionZ)
    expect(main).toMatch(/\.bottom-sheet\s*\{[^}]*overflow-y:\s*auto;/s)
  })

  it('hides the selection bar while a list dialog is open and removes the redundant visible cashflow card', () => {
    const list = css('components/ExpenseList.vue')
    expect(list).toContain('v-if="selectedCount > 0 && !hasOpenDialog"')
    expect(list).not.toContain('class="visible-cashflow"')
  })

  it('collapses the overview summary by default', () => {
    const totalPage = css('pages/total/index.vue')
    expect(totalPage).toContain('const summaryOpen = ref(false)')
    expect(totalPage).toContain(':is-open="summaryOpen"')
  })

  it('allows the header auth menu to overflow without clipping', () => {
    const header = css('components/AppHeader.vue')
    expect(header).not.toMatch(/\.hero\s*\{[^}]*overflow:\s*hidden;/s)
  })
})
