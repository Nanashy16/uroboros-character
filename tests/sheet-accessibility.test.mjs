import test from 'node:test'
import assert from 'node:assert/strict'
import { build, preview } from 'vite'
import { profile, session } from './helpers/chrome.mjs'
import { click, key, seed, size, sizes, visible, wait } from './helpers/trash-ui.mjs'

const screens = [...sizes, ...sizes.slice(0, 4).map(([w, h]) => [h, w])]

async function checkFocus(page, selector, index, backwards = false) {
  await key(page, 'Tab', 9, backwards ? 8 : 0)
  const state = await page(`(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const n = document.activeElement
    const r = n.getBoundingClientRect()
    const style = getComputedStyle(n)
    const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
    const bar = document.querySelector('.sidebar').getBoundingClientRect().top
    const hits = [r.top + 2, r.top + r.height / 2, r.bottom - 2].map(y =>
      n.contains(document.elementFromPoint(r.left + r.width / 2, y)))
    return { index: [...document.querySelectorAll(${JSON.stringify(selector)})].indexOf(n),
      visible: n.matches(':focus-visible'), ring, hits, bar,
      top: r.top - ring, bottom: r.bottom + ring, left: r.left - ring,
      right: r.right + ring, width: innerWidth, height: innerHeight }
  })()`)
  assert.equal(state.index, index, JSON.stringify(state))
  assert.ok(state.visible && state.ring > 0 && state.hits.every(Boolean) &&
    state.top >= 0 && state.bottom <= state.bar &&
    state.left >= 0 && state.right <= state.width, JSON.stringify(state))
}

test('T09.C.1 · ficha en producción', async t => {
  const outDir = profile(t)
  await build({ build: { outDir }, logLevel: 'error' })
  const server = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 0 } })
  t.after(() => server.close())
  const url = new URL(server.resolvedUrls.local[0]).origin

  await session(profile(t), async tab => {
    const p = await tab(url)
    await seed(p)
    await click(p, 'nav button:nth-child(3)')
    await visible(p, '.inventory-action-group button')
    const samples = []
    for (const zoom of [100, 200]) {
      await p('document.documentElement.style.fontSize="' + zoom + '%"')
      for (const screen of screens) {
        await size(p, screen)
        const metrics = await p(`(() => {
          const box = n => n.getBoundingClientRect()
          const buttons = [...document.querySelectorAll('.inventory-action-group button')]
          const nav = [...document.querySelectorAll('nav button')]
          function gap(nodes) {
            const rects = [...nodes].map(box)
            return Math.min(...rects.slice(1).map((b, i) =>
              Math.max(b.left - rects[i].right, b.top - rects[i].bottom)))
          }
          return {
            trigger: box(document.querySelector('.selector-trigger')).height,
            nav: gap(nav),
            navFit: nav.every(b => box(b).width >= 44 && box(b).right <= innerWidth &&
              b.scrollWidth <= b.clientWidth),
            inventory: Math.min(...[...document.querySelectorAll('.inventory-action-group')]
              .map(group => gap(group.querySelectorAll('button')))),
            fit: buttons.length > 0 && buttons.every(b => box(b).width >= 44 &&
              box(b).height >= 44 && b.scrollWidth <= b.clientWidth),
            overflow: document.documentElement.scrollWidth - innerWidth
          }
        })()`)
        samples.push({ screen, zoom, ...metrics })
      }
    }
    await t.test('01 · objetivo del selector', () => {
      for (const m of samples) assert.ok(m.trigger >= 44, JSON.stringify(m))
    })
    await t.test('02 · separación de navegación', () => {
      for (const m of samples) assert.ok(m.nav >= 8 && m.navFit, JSON.stringify(m))
    })
    await t.test('04 · inventario sin recortes y con separación', () => {
      for (const m of samples) assert.ok(m.inventory >= 8 && m.fit && m.overflow <= 0, JSON.stringify(m))
    })
    for (const zoom of [100, 200]) {
      await t.test(`A27-02 · foco de durabilidad e inventario al ${zoom}%`, async () => {
        const equipment = await tab(url)
        await click(equipment, 'nav button:nth-child(3)')
        await visible(equipment, '.inventory-action-group button')
        await equipment('document.documentElement.style.fontSize="' + zoom + '%"')
        await size(equipment, [320, 568])
        const controls = '.equipment-controls button, .stock summary, .stock input, .stock select, .stock button'
        const count = await equipment(`document.querySelectorAll('${controls}').length`)
        assert.ok(count >= 16)
        // Selector y cuatro destinos de navegación antes de las acciones.
        for (let i = 0; i < 5; i++) await key(equipment, 'Tab', 9)
        for (let i = 0; i < count; i++) await checkFocus(equipment, controls, i)
        for (let i = count - 2; i >= 0; i--) await checkFocus(equipment, controls, i, true)
      })
    }
    for (const screen of [[320, 568], [568, 320]]) {
      await t.test(`03 · A27-01 · foco de conflicto en ${screen.join('×')}`, async () => {
        const stale = await tab(url)
        await visible(stale, '.selector-trigger')
        const writer = await tab(url)
        await click(writer, '.resource-controls button')
        await wait(writer, 'document.querySelector(".save-status").innerText === "Guardado"')
        await click(stale, '.resource-controls button')
        await wait(stale, 'document.body.innerText.includes("Conflicto de sesión")')
        await stale.command('Page.bringToFront')
        await size(stale, screen)
        await stale('document.documentElement.style.fontSize="200%"')
        for (const [index, backwards] of [[0, false], [1, false], [2, false], [1, true], [0, true]]) {
          await checkFocus(stale, '.session-panel button', index, backwards)
        }
      })
    }
  })
})
