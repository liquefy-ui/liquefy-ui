// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

/**
 * Components write their resolved `data-liquid-motion` on the element that
 * moves (packages/react/test/motion.test.tsx holds that half). The stylesheet
 * has to read it off that element: the rule used to ask whether any ancestor
 * provider was off, so a button switched back on beneath one kept its hover
 * transitions stilled, and a portalled dialog answered to wherever it happened
 * to be mounted.
 */

// A path rather than a URL: under jsdom the global URL is jsdom's, which node's
// file APIs do not accept.
const here = dirname(fileURLToPath(import.meta.url))
const css = readFileSync(join(here, '../packages/react/src/styles.css'), 'utf8')
// The one rule that stills transitions and keyframes when motion is off.
const block = css.match(/([^{}]+)\{\s*animation: none;\s*transition-duration: 0\.01ms;\s*\}/)
const selectors = (block?.[1] ?? '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split(',')
  .map((selector) => selector.trim())
  .filter((selector) => selector && !selector.includes('::'))

const stilled = (element) => selectors.some((selector) => element.matches(selector))

const mount = (html) => {
  document.body.innerHTML = html
  return (selector) => document.querySelector(selector)
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('the motion-off rule', () => {
  it('is where this test expects it', () => {
    expect(selectors.length).toBeGreaterThan(5)
  })

  it('leaves an element that is on alone inside a provider that is off', () => {
    const find = mount(`
      <div class="lq-provider" data-liquid-motion="off">
        <div class="lq-surface lq-card" data-liquid-motion="off">
          <button class="lq-button" data-liquid-motion="on"></button>
        </div>
      </div>`)
    expect(stilled(find('.lq-button'))).toBe(false)
    expect(stilled(find('.lq-card'))).toBe(true)
  })

  it('stills an element that is off inside a provider that is on', () => {
    const find = mount(`
      <div class="lq-provider" data-liquid-motion="on">
        <button class="lq-button" data-liquid-motion="off"></button>
      </div>`)
    expect(stilled(find('.lq-button'))).toBe(true)
  })

  it('reaches the parts of a component through that component alone', () => {
    const find = mount(`
      <div class="lq-provider" data-liquid-motion="on">
        <button class="lq-switch" data-liquid-motion="off"><span class="lq-switch__thumb"></span></button>
        <div class="lq-segmented" data-liquid-motion="on"><span class="lq-segmented__indicator"></span></div>
      </div>`)
    expect(stilled(find('.lq-switch__thumb'))).toBe(true)
    expect(stilled(find('.lq-segmented__indicator'))).toBe(false)
  })

  it('does not let an outer panel still a nested one that is on', () => {
    const find = mount(`
      <div class="lq-provider" data-liquid-motion="on">
        <div class="lq-tab-panel" data-liquid-motion="off">
          <div class="lq-tab-panel inner" data-liquid-motion="on"></div>
        </div>
      </div>`)
    expect(stilled(find('.inner'))).toBe(false)
  })

  it('stills an opening dialog only when its own setting is off', () => {
    const find = mount(`
      <div class="lq-provider" data-liquid-motion="off">
        <div class="lq-dialog on" data-liquid-motion="on" data-open></div>
        <div class="lq-dialog off" data-liquid-motion="off" data-open></div>
      </div>`)
    expect(stilled(find('.on'))).toBe(false)
    expect(stilled(find('.off'))).toBe(true)
  })
})
