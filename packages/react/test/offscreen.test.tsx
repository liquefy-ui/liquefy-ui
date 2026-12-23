// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LiquidProgress } from '../src/liquid-progress'
import { LiquidSkeleton } from '../src/liquid-skeleton'

/**
 * Components that animate forever on the main thread — the progress fill and
 * the skeleton — are marked `data-liquid-asleep` while out of reach of the
 * viewport, and the stylesheet pauses them there (test/stylesheet.test.mjs
 * holds that half). jsdom has no IntersectionObserver, so one is stood in for
 * and driven by hand. Core builds its single observer the first time it is
 * asked, which is after this stand-in is in place.
 */

type Callback = (entries: Partial<IntersectionObserverEntry>[]) => void

const observer = { callback: null as Callback | null, watched: new Set<Element>() }
vi.stubGlobal('IntersectionObserver', class {
  public constructor(next: Callback) { observer.callback = next }
  public observe(element: Element): void { observer.watched.add(element) }
  public unobserve(element: Element): void { observer.watched.delete(element) }
})
const report = (target: Element, isIntersecting: boolean) => observer.callback?.([{ isIntersecting, target }])

afterEach(() => {
  cleanup()
})

describe('sleeping out of sight', () => {
  it('marks a progress bar asleep while it is out of reach, and wakes it', () => {
    const { container } = render(<LiquidProgress aria-label="Upload" value={40} />)
    const root = container.querySelector('.lq-progress') as HTMLElement
    expect(observer.watched.has(root)).toBe(true)

    report(root, false)
    expect(root.dataset.liquidAsleep).toBe('true')
    report(root, true)
    expect(root.dataset.liquidAsleep).toBeUndefined()
  })

  it('marks a skeleton asleep the same way', () => {
    const { container } = render(<LiquidSkeleton width={120} />)
    const root = container.querySelector('.lq-skeleton') as HTMLElement
    report(root, false)
    expect(root.dataset.liquidAsleep).toBe('true')
  })

  it('still hands the caller its ref, and stops watching on unmount', () => {
    const ref = createRef<HTMLDivElement>()
    const { unmount } = render(<LiquidProgress aria-label="Upload" ref={ref} value={10} />)
    const root = ref.current!
    expect(root.classList.contains('lq-progress')).toBe(true)
    unmount()
    expect(observer.watched.has(root)).toBe(false)
  })
})
