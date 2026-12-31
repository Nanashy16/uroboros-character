import test from 'node:test'
import assert from 'node:assert/strict'
import { build, preview } from 'vite'
import { profile, session } from './helpers/chrome.mjs'
import { click, key, seed, size, sizes, visible, wait } from './helpers/trash-ui.mjs'

const screens = [...sizes, ...sizes.slice(0, 4).map(([w, h]) => [h, w])]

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
    await t.test('03 · foco de conflicto por encima de la barra fija', async () => {
      const stale = await tab(url)
      await visible(stale, '.selector-trigger')
      const writer = await tab(url)
      await click(writer, '.resource-controls button')
      await wait(writer, 'document.querySelector(".save-status").innerText === "Guardado"')
      await click(stale, '.resource-controls button')
      await wait(stale, 'document.body.innerText.includes("Conflicto de sesión")')
      await stale.command('Page.bringToFront')
      await size(stale, [320, 568])
      await stale('document.documentElement.style.fontSize="200%"')
      for (const [index, backwards] of [[0, false], [1, false], [2, false], [1, true]]) {
        await key(stale, 'Tab', 9, backwards ? 8 : 0)
        await size(stale, [320, 568])
        const state = await stale(`(() => {
          const n = document.activeElement
          const r = n.getBoundingClientRect()
          return { index: [...document.querySelectorAll('.session-panel button')].indexOf(n),
            visible: n.matches(':focus-visible'), top: r.top, bottom: r.bottom,
            bar: document.querySelector('.sidebar').getBoundingClientRect().top }
        })()`)
        assert.equal(state.index, index)
        assert.ok(state.visible && state.top >= 0 && state.bottom <= state.bar, JSON.stringify(state))
      }
    })
  })
})
