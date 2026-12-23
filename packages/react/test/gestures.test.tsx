// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LiquidDrawer } from '../src/liquid-drawer'
import { LiquidSelect } from '../src/liquid-select'
import { LiquefyProvider } from '../src/provider'

/**
 * The pointer gestures, which no amount of keyboard or role testing reaches: a
 * flick that dismisses a drawer, and the cases where that flick belongs to
 * something else — a scrolled panel, an open listbox, a mouse.
 */

const ui = (node: React.ReactNode) => render(
  <LiquefyProvider motion={false} theme="light" webgl={false}>{node}</LiquefyProvider>,
)

const options = [
  { label: 'Clear', value: 'clear' },
  { label: 'Regular', value: 'regular' },
]

/** A flick from `from` to `to`, as a touch rather than a mouse drag. */
const flick = (
  target: Element,
  from: { x: number; y: number },
  to: { x: number; y: number },
  pointerType = 'touch',
) => {
  fireEvent.pointerDown(target, { clientX: from.x, clientY: from.y, pointerType })
  fireEvent.pointerUp(target, { clientX: to.x, clientY: to.y, pointerType })
}

const drawer = (props: Partial<React.ComponentProps<typeof LiquidDrawer>> = {}) => {
  const onOpenChange = vi.fn()
  ui(
    <LiquidDrawer onOpenChange={onOpenChange} open side="bottom" title="Filters" {...props}>
      <LiquidSelect label="Finish" options={options} />
    </LiquidDrawer>,
  )

  return { onOpenChange, panel: screen.getByRole('dialog') }
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('drawer flick', () => {
  it('closes when the panel is flicked towards its own edge', () => {
    const { onOpenChange, panel } = drawer()
    flick(panel, { x: 40, y: 100 }, { x: 40, y: 220 })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('stays open when the flick goes away from that edge', () => {
    const { onOpenChange, panel } = drawer()
    flick(panel, { x: 40, y: 220 }, { x: 40, y: 100 })
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('stays open when the flick is too short to mean it', () => {
    const { onOpenChange, panel } = drawer()
    flick(panel, { x: 40, y: 100 }, { x: 40, y: 130 })
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('reads a sideways drag on a bottom panel as something else', () => {
    const { onOpenChange, panel } = drawer()
    flick(panel, { x: 40, y: 100 }, { x: 260, y: 200 })
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('leaves the mouse alone, which selects text rather than dismissing', () => {
    const { onOpenChange, panel } = drawer()
    flick(panel, { x: 40, y: 100 }, { x: 40, y: 220 }, 'mouse')
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('does nothing when the gesture is turned off', () => {
    const { onOpenChange, panel } = drawer({ swipeToClose: false })
    flick(panel, { x: 40, y: 100 }, { x: 40, y: 220 })
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('closes when the flick starts on content that is already at the top', () => {
    const { onOpenChange, panel } = drawer()
    const surface = panel.querySelector('.lq-drawer__surface') as HTMLElement

    flick(surface, { x: 40, y: 100 }, { x: 40, y: 220 })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('gives the flick to content that can still scroll that way', () => {
    const { onOpenChange, panel } = drawer()
    const surface = panel.querySelector('.lq-drawer__surface') as HTMLElement
    // jsdom lays nothing out, so the scrolled state has to be stated outright.
    Object.defineProperty(surface, 'scrollTop', { configurable: true, value: 120 })

    flick(surface, { x: 40, y: 100 }, { x: 40, y: 220 })
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('ignores a flick through an open listbox, which is portaled elsewhere', async () => {
    const { onOpenChange, panel } = drawer()

    await userEvent.click(screen.getByRole('combobox', { name: 'Finish' }))
    const listbox = screen.getByRole('listbox')
    expect(panel.contains(listbox)).toBe(false)

    // React bubbles the portaled popup's events back through the drawer, so this
    // is the flick that used to close the sheet mid-selection.
    flick(listbox, { x: 40, y: 100 }, { x: 40, y: 220 })
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('still closes a side panel flicked towards its own edge', () => {
    const { onOpenChange, panel } = drawer({ side: 'right' })
    flick(panel, { x: 100, y: 40 }, { x: 260, y: 40 })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('keeps the caller own pointer handlers', () => {
    const onPointerDown = vi.fn()
    const { onOpenChange, panel } = drawer({ onPointerDown })
    flick(panel, { x: 40, y: 100 }, { x: 40, y: 220 })
    expect(onPointerDown).toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})

/**
 * A touch that moves over a panel that scrolls is the browser's to take: it
 * fires pointercancel on the first move and the pointerup above never comes.
 * The drawer keeps it by cancelling the touchmove, and only a move headed for
 * its own edge from somewhere that cannot scroll that way. `fireEvent` returns
 * false when the event was cancelled.
 */
describe('drawer flick by touch', () => {
  const touchDown = (target: Element, at: { x: number; y: number }) => {
    fireEvent.pointerDown(target, { clientX: at.x, clientY: at.y, pointerType: 'touch' })
  }
  const touchMove = (target: Element, at: { x: number; y: number }, fingers = 1) =>
    fireEvent.touchMove(target, {
      touches: Array.from({ length: fingers }, () => ({ clientX: at.x, clientY: at.y })),
    })

  it('keeps a move towards the edge from the browser, so the flick reaches its end', () => {
    const { onOpenChange, panel } = drawer()
    const surface = panel.querySelector('.lq-drawer__surface') as HTMLElement

    touchDown(surface, { x: 40, y: 100 })
    expect(touchMove(surface, { x: 40, y: 120 })).toBe(false)
    expect(touchMove(surface, { x: 40, y: 200 })).toBe(false)
    fireEvent.pointerUp(surface, { clientX: 40, clientY: 220, pointerType: 'touch' })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('leaves a move away from the edge to the content, which scrolls', () => {
    const { onOpenChange, panel } = drawer()
    const surface = panel.querySelector('.lq-drawer__surface') as HTMLElement

    touchDown(surface, { x: 40, y: 220 })
    expect(touchMove(surface, { x: 40, y: 200 })).toBe(true)
    // Decided once: turning back towards the edge later is still a scroll.
    expect(touchMove(surface, { x: 40, y: 300 })).toBe(true)
    fireEvent.pointerUp(surface, { clientX: 40, clientY: 300, pointerType: 'touch' })
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('leaves a move across the edge alone', () => {
    const { panel } = drawer()
    touchDown(panel, { x: 40, y: 100 })
    expect(touchMove(panel, { x: 100, y: 110 })).toBe(true)
  })

  it('waits for the finger to have gone somewhere before deciding', () => {
    const { panel } = drawer()
    touchDown(panel, { x: 40, y: 100 })
    expect(touchMove(panel, { x: 40, y: 102 })).toBe(true)
    expect(touchMove(panel, { x: 40, y: 120 })).toBe(false)
  })

  it('leaves content that can still scroll that way to scroll', () => {
    const { panel } = drawer()
    const surface = panel.querySelector('.lq-drawer__surface') as HTMLElement
    Object.defineProperty(surface, 'scrollTop', { configurable: true, value: 120 })

    touchDown(surface, { x: 40, y: 100 })
    expect(touchMove(surface, { x: 40, y: 140 })).toBe(true)
  })

  it('leaves a pinch alone', () => {
    const { panel } = drawer()
    touchDown(panel, { x: 40, y: 100 })
    expect(touchMove(panel, { x: 40, y: 140 }, 2)).toBe(true)
  })

  it('does nothing to the touch when the gesture is turned off', () => {
    const { panel } = drawer({ swipeToClose: false })
    touchDown(panel, { x: 40, y: 100 })
    expect(touchMove(panel, { x: 40, y: 140 })).toBe(true)
  })

  it('keeps a side panel flicked towards its own edge', () => {
    const { onOpenChange, panel } = drawer({ side: 'left' })
    touchDown(panel, { x: 260, y: 40 })
    expect(touchMove(panel, { x: 220, y: 40 })).toBe(false)
    fireEvent.pointerUp(panel, { clientX: 100, clientY: 40, pointerType: 'touch' })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})

// The stylesheet adds the squish to this in calc(), where a list of four
// corners is invalid and leaves the panel with no radius at all.
describe('drawer corners', () => {
  it('gives the bottom panel one radius length', () => {
    const { panel } = drawer()
    const surface = panel.querySelector('.lq-drawer__surface') as HTMLElement
    expect(surface.style.getPropertyValue('--lq-radius')).toBe('26px')
  })
})

describe('select open state', () => {
  it('reports the popup opening and closing', async () => {
    const onOpenChange = vi.fn()
    ui(<LiquidSelect label="Finish" onOpenChange={onOpenChange} options={options} />)

    await userEvent.click(screen.getByRole('combobox', { name: 'Finish' }))
    // A mouse press opens the popup a frame later: Base UI waits for focus to
    // land on the trigger first. The click can resolve before that frame comes,
    // so the report is waited for rather than read at once.
    await waitFor(() => expect(onOpenChange).toHaveBeenLastCalledWith(true))

    // The popup reaches the DOM before it is open: the positioner renders it
    // `hidden`, carrying `data-closed`, until the opening transition starts, and
    // a hidden subtree has no accessible options in it. A synchronous query
    // therefore races the frame that flips it — it wins on an idle machine and
    // loses on a loaded runner, which is how this passed here and failed in CI.
    // Every other overlay in this suite is reached with `findByRole` for the
    // same reason.
    const option = await screen.findByRole('option', { name: 'Regular' })
    await userEvent.click(option)
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
  })
})
