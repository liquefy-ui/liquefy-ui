// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LensFilterController, LensMap } from '../src/types'

/**
 * jsdom draws nothing and has no WebGL, so these hold what the lens hands the
 * browser: which filter an element points at, what is inside it, and how much
 * work waking a lens up costs. A lens map is stood in for, and so is the
 * IntersectionObserver the lens sleeps by.
 */

type Callback = (entries: Partial<IntersectionObserverEntry>[]) => void

// Kept by shape, as the real one is: the same geometry gets the same map back.
const maps = vi.hoisted(() => ({ cache: new Map<string, LensMap>(), made: 0 }))
vi.mock('../src/lens', () => ({
  createLensMap: (options: { width: number, height: number }): LensMap => {
    maps.made += 1
    const key = `${options.width}x${options.height}`
    const map = maps.cache.get(key) ?? { height: options.height, scale: 24, url: `data:image/png;base64,${key}`, width: options.width }
    maps.cache.set(key, map)
    return map
  },
}))

let report: (target: Element, isIntersecting: boolean) => void = () => {}
const attached: LensFilterController[] = []

const load = async () => {
  vi.resetModules()
  return import('../src/lens-filter')
}

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

const mount = (width = 320, height = 200) => {
  const element = document.createElement('div')
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width })
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height })
  document.body.append(element)
  return element
}

const filterOf = (element: HTMLElement) => {
  const id = /url\(#(.+)\)/.exec(element.style.getPropertyValue('--lq-lens'))?.[1]
  return id ? document.getElementById(id) : null
}

beforeEach(() => {
  // What isLensSupported() looks for: Chromium, parsing url() in backdrop-filter.
  vi.stubGlobal('CSS', { supports: () => true })
  vi.stubGlobal('chrome', {})
  let callback: Callback | null = null
  vi.stubGlobal('IntersectionObserver', class {
    public constructor(next: Callback) { callback = next }
    public observe(): void {}
    public unobserve(): void {}
  })
  report = (target, isIntersecting) => callback?.([{ isIntersecting, target }])
  maps.made = 0
  maps.cache.clear()
})

afterEach(() => {
  attached.splice(0).forEach((controller) => controller.destroy())
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('attachLiquidLens without refraction', () => {
  it('keeps only the softening and the saturation, with no map behind them', async () => {
    const { attachLiquidLens } = await load()
    const element = mount()
    attached.push(attachLiquidLens(element, { blur: 0.6, saturation: 1.24, strength: 0 })!)

    const filter = filterOf(element)!
    expect([...filter.children].map((child) => child.tagName)).toEqual(['feGaussianBlur', 'feColorMatrix'])
    expect(filter.querySelector('feGaussianBlur')?.getAttribute('stdDeviation')).toBe('0.6')
    expect(filter.querySelector('feColorMatrix')?.getAttribute('values')).toBe('1.24')
    // Cut to the element's own box, as the full lens's region is.
    expect(['x', 'y', 'width', 'height'].map((name) => filter.getAttribute(name))).toEqual(['0', '0', '1', '1'])
    expect(element.dataset.liquidLens).toBe('true')
    expect(maps.made).toBe(0)
  })

  it('is applied at once, without waiting to be seen', async () => {
    const { attachLiquidLens } = await load()
    const element = mount()
    attached.push(attachLiquidLens(element, { strength: 0 })!)
    expect(filterOf(element)).not.toBeNull()
  })

  it('shares one filter between every element with the same settings and drops it with the last', async () => {
    const { attachLiquidLens } = await load()
    const first = mount()
    const second = mount(48, 32)
    const other = mount()
    const a = attachLiquidLens(first, { blur: 0.6, strength: 0 })!
    const b = attachLiquidLens(second, { blur: 0.6, strength: 0 })!
    const c = attachLiquidLens(other, { blur: 2, strength: 0 })!
    attached.push(c)

    expect(filterOf(second)).toBe(filterOf(first))
    expect(filterOf(other)).not.toBe(filterOf(first))
    const shared = filterOf(first)!

    a.destroy()
    expect(first.style.getPropertyValue('--lq-lens')).toBe('')
    expect(first.dataset.liquidLens).toBeUndefined()
    expect(shared.isConnected).toBe(true)

    b.destroy()
    expect(shared.isConnected).toBe(false)
  })
})

describe('attachLiquidLens with refraction', () => {
  it('measures every lens that wakes in a frame before writing to any of them', async () => {
    const { attachLiquidLens } = await load()
    const order: string[] = []
    const track = (name: string, element: HTMLElement) => {
      Object.defineProperty(element, 'offsetWidth', { configurable: true, get: () => { order.push(`read ${name}`); return 320 } })
      const setProperty = element.style.setProperty.bind(element.style)
      element.style.setProperty = (property: string, value: string | null) => {
        if (property === '--lq-lens') order.push(`write ${name}`)
        setProperty(property, value)
      }
    }
    const first = mount()
    const second = mount()
    track('first', first)
    track('second', second)
    attached.push(attachLiquidLens(first)!, attachLiquidLens(second)!)

    report(first, true)
    report(second, true)
    await frame()
    expect(order).toEqual(['read first', 'read second', 'write first', 'write second'])
  })

  it('leaves the filter alone when it wakes to the map it already has', async () => {
    const { attachLiquidLens } = await load()
    const element = mount()
    attached.push(attachLiquidLens(element)!)
    report(element, true)
    await frame()
    const image = filterOf(element)!.querySelector('feImage')!
    expect(image.getAttribute('href')).toContain('320x200')

    report(element, false)
    expect(element.style.getPropertyValue('--lq-lens')).toBe('')
    const setAttribute = vi.spyOn(image, 'setAttribute')
    report(element, true)
    await frame()
    expect(element.style.getPropertyValue('--lq-lens')).not.toBe('')
    expect(setAttribute).not.toHaveBeenCalled()
  })

  it('does not draw for a lens that went back to sleep before its frame', async () => {
    const { attachLiquidLens } = await load()
    const element = mount()
    attached.push(attachLiquidLens(element)!)
    report(element, true)
    report(element, false)
    await frame()
    expect(maps.made).toBe(0)
    expect(element.style.getPropertyValue('--lq-lens')).toBe('')
  })
})
