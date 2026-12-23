// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * jsdom has no WebGL and draws nothing, so these stand in contexts that accept
 * every call, plus the IntersectionObserver the renderer sleeps by, and record
 * when each canvas is measured and given its pixels.
 */

type Callback = (entries: Partial<IntersectionObserverEntry>[]) => void

// Accepts any call and answers with something truthy, which is all the shader
// setup and the blit check for.
const anything = (): unknown => new Proxy(() => {}, { apply: () => ({}), get: () => anything() })

let report: (entries: Array<[Element, boolean]>) => void = () => {}

const load = async () => {
  vi.resetModules()
  return import('../src/renderer')
}

const mount = (name: string, log: string[]) => {
  const glass = document.createElement('div')
  const canvas = document.createElement('canvas')
  let width = 0
  Object.defineProperty(canvas, 'clientWidth', { get: () => { log.push(`read ${name}`); return 200 } })
  Object.defineProperty(canvas, 'clientHeight', { get: () => 100 })
  Object.defineProperty(canvas, 'width', {
    get: () => width,
    set: (value: number) => { if (value) log.push(`write ${name}`); width = value },
  })
  glass.append(canvas)
  document.body.append(glass)
  return { canvas, glass }
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => anything() as RenderingContext)
  let callback: Callback | null = null
  vi.stubGlobal('IntersectionObserver', class {
    public constructor(next: Callback) { callback = next }
    public observe(): void {}
    public unobserve(): void {}
  })
  report = (entries) => callback?.(entries.map(([target, isIntersecting]) => ({ isIntersecting, target })))
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

describe('LiquidRenderer waking up', () => {
  it('measures every canvas a scroll brings into reach before sizing any of them', async () => {
    const { LiquidRenderer } = await load()
    const log: string[] = []
    const first = mount('first', log)
    const second = mount('second', log)
    const renderers = [new LiquidRenderer(first.canvas), new LiquidRenderer(second.canvas)]
    report([[first.glass, true], [second.glass, true]])
    await Promise.resolve()
    expect(log).toEqual(['read first', 'read second', 'write first', 'write second'])
    expect(first.canvas.width).toBeGreaterThan(0)
    expect(first.canvas.dataset.dormant).toBeUndefined()
    for (const renderer of renderers) renderer.destroy()
  })

  it('sizes the canvas before the callback that woke it has finished its task', async () => {
    const { LiquidRenderer } = await load()
    const { canvas, glass } = mount('only', [])
    const renderer = new LiquidRenderer(canvas)
    report([[glass, true]])
    await Promise.resolve()
    expect(canvas.width).toBe(Math.round(200 * Math.min(window.devicePixelRatio || 1, 2)))
    renderer.destroy()
  })

  it('leaves a canvas that went back to sleep before it was drawn without pixels', async () => {
    const { LiquidRenderer } = await load()
    const log: string[] = []
    const { canvas, glass } = mount('only', log)
    const renderer = new LiquidRenderer(canvas)
    report([[glass, true]])
    report([[glass, false]])
    await Promise.resolve()
    expect(log).toEqual([])
    expect(canvas.width).toBe(0)
    expect(canvas.dataset.dormant).toBe('true')
    renderer.destroy()
  })
})
