import { clamp } from './math'
import { createLensMap } from './lens'
import { mediaQuery } from './media'
import { observeVisibility } from './visibility'
import type { LensFilterController, LensFilterOptions, LensMap } from './types'

const SVG_NS = 'http://www.w3.org/2000/svg'
let filterCount = 0
let defsRoot: SVGSVGElement | null = null
let lensSupport: boolean | undefined

// True refraction of the live backdrop needs an SVG filter inside
// backdrop-filter, which only Chromium renders. WebKit and Gecko parse the
// syntax but silently drop the displacement, so they get the CSS material.
export const isLensSupported = (): boolean => {
  if (lensSupport !== undefined) return lensSupport
  if (typeof window === 'undefined' || typeof CSS === 'undefined' || typeof document === 'undefined') {
    return false
  }

  const parses = CSS.supports('backdrop-filter', 'url(#lq-probe)')
    || CSS.supports('-webkit-backdrop-filter', 'url(#lq-probe)')
  const chromium = 'userAgentData' in navigator || 'chrome' in window
  lensSupport = parses && chromium
  return lensSupport
}

const getDefsRoot = (): SVGSVGElement => {
  if (defsRoot?.isConnected) return defsRoot

  defsRoot = document.createElementNS(SVG_NS, 'svg')
  defsRoot.setAttribute('aria-hidden', 'true')
  defsRoot.setAttribute('width', '0')
  defsRoot.setAttribute('height', '0')
  defsRoot.style.position = 'absolute'
  defsRoot.style.overflow = 'hidden'
  document.body.appendChild(defsRoot)
  return defsRoot
}

export const createElement = <Tag extends keyof SVGElementTagNameMap>(
  tag: Tag,
  attributes: Record<string, string>,
): SVGElementTagNameMap[Tag] => {
  const element = document.createElementNS(SVG_NS, tag)
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
  return element
}

const keepChannelMatrix = (channel: 0 | 1 | 2): string => {
  const passthrough = channel === 0 ? '1 0 0 0 0' : channel === 1 ? '0 1 0 0 0' : '0 0 1 0 0'
  const zero = '0 0 0 0 0'
  return [
    channel === 0 ? passthrough : zero,
    channel === 1 ? passthrough : zero,
    channel === 2 ? passthrough : zero,
    '0 0 0 1 0',
  ].join(' ')
}

type FlatFilter = { filter: SVGFilterElement, id: string, users: number }

const flatFilters = new Map<string, FlatFilter>()

/**
 * A lens with no bend to spend has a displacement scale of 0: its map moves
 * nothing, and all the filter still does is soften and saturate. Drawing that
 * map, and making the browser composite it on every frame through an feImage
 * the size of the element, is the expensive part of the lens, so this keeps
 * only the two primitives that change a pixel. They stay SVG primitives inside
 * a filter region cut to the element's box rather than becoming CSS `blur()`
 * and `saturate()`: that keeps the pixels identical to the full lens, and the
 * CSS backdrop blur measured slower per frame than this did. With nothing tied
 * to an element's size, one filter serves every element with the same
 * settings, and there is nothing to measure, to watch or to put to sleep.
 */
const attachFlatLens = (element: HTMLElement, blur: number, saturation: number): LensFilterController => {
  const key = `${blur}:${saturation}`
  let entry = flatFilters.get(key)
  if (!entry) {
    const id = `lq-lens-flat-${(filterCount += 1)}`
    const filter = createElement('filter', {
      'color-interpolation-filters': 'sRGB',
      height: '1',
      id,
      width: '1',
      x: '0',
      y: '0',
    })
    filter.appendChild(createElement('feGaussianBlur', {
      in: 'SourceGraphic',
      result: 'lq-soft',
      stdDeviation: String(blur),
    }))
    filter.appendChild(createElement('feColorMatrix', {
      in: 'lq-soft',
      type: 'saturate',
      values: String(saturation),
    }))
    entry = { filter, id, users: 0 }
    flatFilters.set(key, entry)
  }
  // The defs root is rebuilt if something removed it from the document, and a
  // filter that was living in the old one has to move with it.
  if (!entry.filter.isConnected) getDefsRoot().appendChild(entry.filter)
  entry.users += 1

  const shared = entry
  element.style.setProperty('--lq-lens', `url(#${shared.id})`)
  element.dataset.liquidLens = 'true'

  let destroyed = false
  return {
    destroy: () => {
      if (destroyed) return
      destroyed = true
      element.style.removeProperty('--lq-lens')
      delete element.dataset.liquidLens
      shared.users -= 1
      if (shared.users > 0) return
      shared.filter.remove()
      flatFilters.delete(key)
    },
    refresh: () => {},
  }
}

type LensJob = { measure: () => (() => void) | null }

const pendingLenses = new Set<LensJob>()
let lensFrame = 0

/**
 * Every lens that needs its map redrawn waits for one shared frame, where all of
 * them measure first and only then write. Each used to take its own frame and
 * do both in turn, so the second lens read its size straight after the first
 * had written `--lq-lens`, and the browser recalculated style and layout once
 * per lens. A scroll wakes them by the dozen, and that was most of the script
 * it ran.
 */
const flushLenses = (): void => {
  lensFrame = 0
  const jobs = [...pendingLenses]
  pendingLenses.clear()
  const writes = jobs.map((job) => job.measure())
  for (const write of writes) write?.()
}

const scheduleLens = (job: LensJob): void => {
  pendingLenses.add(job)
  if (!lensFrame) lensFrame = requestAnimationFrame(flushLenses)
}

export const attachLiquidLens = (
  element: HTMLElement,
  options: LensFilterOptions = {},
): LensFilterController | null => {
  if (!isLensSupported()) return null
  if (
    options.respectReducedTransparency === true
    && mediaQuery('(prefers-reduced-transparency: reduce)').matches
  ) return null

  const dispersion = clamp(options.dispersion ?? 0, 0, 1)
  const blur = clamp(options.blur ?? 0.6, 0, 24)
  const saturation = clamp(options.saturation ?? 1.24, 0, 3)
  const strength = clamp(options.strength ?? 1, 0, 1)

  if (strength === 0) return attachFlatLens(element, blur, saturation)

  const id = `lq-lens-${(filterCount += 1)}`
  const filter = createElement('filter', {
    'color-interpolation-filters': 'sRGB',
    filterUnits: 'userSpaceOnUse',
    id,
    x: '0',
    y: '0',
  })

  const map = createElement('feImage', {
    preserveAspectRatio: 'none',
    result: 'lq-map',
    x: '0',
    y: '0',
  })
  filter.appendChild(map)

  const displacements: SVGFEDisplacementMapElement[] = []
  if (dispersion > 0) {
    const makeBranch = (channel: 0 | 1 | 2): string => {
      const displacement = createElement('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'lq-map',
        result: `lq-d${channel}`,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
      })
      const isolate = createElement('feColorMatrix', {
        in: `lq-d${channel}`,
        result: `lq-c${channel}`,
        type: 'matrix',
        values: keepChannelMatrix(channel),
      })
      filter.appendChild(displacement)
      filter.appendChild(isolate)
      displacements.push(displacement)
      return `lq-c${channel}`
    }
    const red = makeBranch(0)
    const green = makeBranch(1)
    const blue = makeBranch(2)
    filter.appendChild(createElement('feComposite', {
      in: red, in2: green, k1: '0', k2: '1', k3: '1', k4: '0', operator: 'arithmetic', result: 'lq-rg',
    }))
    filter.appendChild(createElement('feComposite', {
      in: 'lq-rg', in2: blue, k1: '0', k2: '1', k3: '1', k4: '0', operator: 'arithmetic', result: 'lq-rgb',
    }))
  } else {
    const displacement = createElement('feDisplacementMap', {
      in: 'SourceGraphic',
      in2: 'lq-map',
      result: 'lq-rgb',
      xChannelSelector: 'R',
      yChannelSelector: 'G',
    })
    filter.appendChild(displacement)
    displacements.push(displacement)
  }

  filter.appendChild(createElement('feGaussianBlur', {
    in: 'lq-rgb',
    result: 'lq-soft',
    stdDeviation: String(blur),
  }))
  filter.appendChild(createElement('feColorMatrix', {
    in: 'lq-soft',
    type: 'saturate',
    values: String(saturation),
  }))

  getDefsRoot().appendChild(filter)

  let destroyed = false
  // Asleep while out of sight (see visibility.ts): no refraction is applied and
  // no lens map is drawn until the element comes back within reach.
  let visible = false
  let appliedMap: LensMap | null = null

  const measure = (): (() => void) | null => {
    if (destroyed || !visible || !element.isConnected) return null

    const width = element.offsetWidth
    const height = element.offsetHeight
    if (width < 8 || height < 8) return null

    const computed = getComputedStyle(element)
    const parsedRadius = Number.parseFloat(computed.borderTopLeftRadius)
    const radius = options.radius ?? (Number.isFinite(parsedRadius) ? parsedRadius : 16)

    return () => apply(width, height, radius)
  }

  const apply = (width: number, height: number, radius: number): void => {
    const lensMap = createLensMap({
      bezel: options.bezel,
      curve: options.curve,
      height,
      radius,
      strength,
      width,
    })
    if (!lensMap) return

    // Waking up is the common case and the map usually has not changed. Writing
    // an attribute on a filter primitive, even with the value it already holds,
    // invalidates the filter and makes the browser rebuild it, and a fast
    // scroll wakes dozens of lenses a second.
    if (lensMap !== appliedMap) {
      appliedMap = lensMap
      filter.setAttribute('width', String(width))
      filter.setAttribute('height', String(height))
      map.setAttribute('width', String(width))
      map.setAttribute('height', String(height))
      map.setAttribute('href', lensMap.url)

      const spread = dispersion * 0.08
      displacements.forEach((displacement, index) => {
        const factor = displacements.length === 3 ? 1 + spread * (1 - index) : 1
        displacement.setAttribute('scale', String(lensMap.scale * factor))
      })
    }

    // Published as a custom property rather than written to `backdrop-filter`
    // directly. The stylesheet ends every one of its own backdrop-filter
    // declarations with `var(--lq-lens, )`, so the refraction joins the blur,
    // the saturation and the brightness the material already asked for instead
    // of replacing the lot — an inline `backdrop-filter` is one declaration,
    // and setting it here used to throw the frost away the moment a lens
    // attached.
    element.style.setProperty('--lq-lens', `url(#${id})`)
    element.dataset.liquidLens = 'true'
  }

  const job: LensJob = { measure }
  const scheduleRefresh = (): void => scheduleLens(job)

  const resizeObserver = typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver(scheduleRefresh)
  resizeObserver?.observe(element)

  const sleep = (): void => {
    pendingLenses.delete(job)
    element.style.removeProperty('--lq-lens')
    delete element.dataset.liquidLens
  }
  const stopObserving = observeVisibility(element, (next) => {
    visible = next
    if (next) scheduleRefresh()
    else sleep()
  })

  return {
    destroy: () => {
      destroyed = true
      pendingLenses.delete(job)
      resizeObserver?.disconnect()
      stopObserving()
      filter.remove()
      element.style.removeProperty('--lq-lens')
      delete element.dataset.liquidLens
    },
    refresh: scheduleRefresh,
  }
}
