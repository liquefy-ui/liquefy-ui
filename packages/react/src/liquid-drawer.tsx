import { Dialog } from '@base-ui/react/dialog'
import { useCallback, useRef, type HTMLAttributes, type PointerEvent, type ReactNode } from 'react'
import { XGlyph } from './internal-glyphs'
import { LiquidSurface } from './liquid-surface'
import { useLiquidMotion } from './motion'
import { useLiquefyPortalContainer } from './provider'
import { useLiquidStyles, type LiquidStyleProps } from './styles-prop'

// The old version drove a native <dialog> and hand-timed the exit animation off
// an animationend listener with a 700ms fallback. Base UI keeps the popup mounted
// for as long as the CSS animation runs, so the panel slides out on its own and
// the focus trap, scroll lock and Escape handling come with it.

export type LiquidDrawerProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & LiquidStyleProps & {
  children: ReactNode
  closeLabel?: string
  /** Whether the panel moves, over what the provider or `LiquidMotion` says. */
  motion?: boolean
  onOpenChange: (open: boolean) => void
  open: boolean
  side?: 'left' | 'right' | 'bottom'
  /** Flick the panel towards its own edge to dismiss it. Touch and pen only. */
  swipeToClose?: boolean
  title?: ReactNode
}

type Side = NonNullable<LiquidDrawerProps['side']>

type Point = { x: number; y: number }

/** Where a touch that may become a flick started, and whether it has been kept from the browser. */
type Flick = Point & { claimed: boolean }

/** How far the finger travels before a drag counts as a dismissing flick. */
const swipeDistance = 56

/**
 * How far a touch moves before it is decided. It has to be under the distance
 * at which a browser starts scrolling: once it has, its touchmove can no longer
 * be cancelled.
 */
const decideDistance = 5

/** How far a move from `start` to `end` went towards the panel's own edge, and across it. */
const travel = (side: Side, start: Point, end: Point) => {
  const x = end.x - start.x
  const y = end.y - start.y
  return {
    across: side === 'bottom' ? Math.abs(x) : Math.abs(y),
    along: side === 'bottom' ? y : side === 'right' ? x : -x,
  }
}

/**
 * True when something under the finger can still scroll the way the flick would
 * scroll it. A sheet is dismissed from the top of its content, not from halfway
 * down it, and a row of chips that scrolls sideways owns its own drags.
 */
const canScrollAway = (target: Node, root: HTMLElement, side: Side) => {
  let node: Element | null = target instanceof Element ? target : target.parentElement

  while (node && root.contains(node)) {
    if (side === 'bottom' && node.scrollTop > 0) return true
    if (side === 'right' && node.scrollLeft > 0) return true
    if (side === 'left' && node.scrollLeft < node.scrollWidth - node.clientWidth) return true
    node = node.parentElement
  }

  return false
}

export const LiquidDrawer = ({
  children,
  className,
  closeLabel = 'Close',
  motion,
  onOpenChange,
  onPointerCancel,
  onPointerDown,
  onPointerUp,
  open,
  side = 'right',
  style,
  styles,
  swipeToClose = true,
  title,
  ...props
}: LiquidDrawerProps) => {
  const resolvedMotion = useLiquidMotion('drawer', motion)
  const portalContainer = useLiquefyPortalContainer()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const origin = useRef<Flick | null>(null)
  const sideRef = useRef(side)
  sideRef.current = side
  const root = useLiquidStyles('lq-drawer', { className, style, styles })

  // The panel scrolls, so a browser left to itself takes a touch that moves as
  // its own: it fires pointercancel on the first move and the flick never gets
  // its pointerup. Only a non-passive native listener can stop that — React's
  // touchmove is passive — and it stops only a move headed for the panel's own
  // edge from somewhere that cannot scroll that way, so content still scrolls
  // by touch.
  const detachTouch = useRef<(() => void) | null>(null)
  const setPopup = useCallback((element: HTMLDivElement | null) => {
    popupRef.current = element
    detachTouch.current?.()
    detachTouch.current = null
    if (!element) return

    const handleTouchMove = (event: TouchEvent) => {
      const start = origin.current
      const touch = event.touches[0]
      if (!start || !touch) return
      // A second finger is a pinch, not a flick.
      if (event.touches.length > 1) {
        origin.current = null
        return
      }

      if (!start.claimed) {
        const { across, along } = travel(sideRef.current, start, { x: touch.clientX, y: touch.clientY })
        if (Math.max(Math.abs(along), across) < decideDistance) return
        // Away from the edge, or across it, the move is the content's to scroll.
        if (along <= across) {
          origin.current = null
          return
        }
        start.claimed = true
      }

      if (event.cancelable) event.preventDefault()
    }

    element.addEventListener('touchmove', handleTouchMove, { passive: false })
    detachTouch.current = () => element.removeEventListener('touchmove', handleTouchMove)
  }, [])

  // The gesture rides along with whatever the caller already listens for, rather
  // than replacing it: `{...props}` would otherwise let one of the two win.
  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    onPointerDown?.(event)
    origin.current = null

    // A mouse has the close button and the backdrop; dragging one across a panel
    // is how text gets selected, not how a sheet gets dismissed.
    if (!swipeToClose || event.pointerType === 'mouse' || !(event.target instanceof Node)) return

    // Anything the panel opens — a select's listbox, a menu, a tooltip — is
    // portaled out of the panel but still bubbles its events back through the
    // React tree, so scrolling a list of options would otherwise read as a flick
    // on the panel itself and throw away whatever was half filled in.
    const panel = popupRef.current
    if (!panel?.contains(event.target) || canScrollAway(event.target, panel, side)) return

    origin.current = { claimed: false, x: event.clientX, y: event.clientY }
  }

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    onPointerUp?.(event)

    const start = origin.current
    origin.current = null
    if (!start) return

    const { across, along } = travel(side, start, { x: event.clientX, y: event.clientY })
    if (along > swipeDistance && along > across) onOpenChange(false)
  }

  return (
    <Dialog.Root onOpenChange={(next) => onOpenChange(next)} open={open}>
      <Dialog.Portal container={portalContainer ?? undefined}>
        <Dialog.Backdrop className="lq-drawer__backdrop" />
        <Dialog.Popup
          className={root.className}
          data-side={side}
          onPointerCancel={(event) => {
            onPointerCancel?.(event)
            origin.current = null
          }}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          ref={setPopup}
          style={root.style}
          {...props}
        >
          <LiquidSurface
            className="lq-drawer__surface"
            interactive={false}
            // The lens refracts what is behind the panel without hiding it, and
            // it lands as an inline `backdrop-filter` the stylesheet cannot
            // frost over — so the softening has to happen inside the lens. This
            // is the same figure as `--lq-blur` on the panel, which is what the
            // browsers without a lens fall back to.
            lensBlur={20}
            motion={resolvedMotion}
            // One length: the stylesheet adds the squish to it in calc(), where
            // a list of four corners is invalid and leaves no radius at all. The
            // bottom panel's lower corners are squared in the stylesheet.
            radius={side === 'bottom' ? 26 : 0}
          >
            <div className="lq-drawer__header">
              {title && <Dialog.Title>{title}</Dialog.Title>}
              <Dialog.Close aria-label={closeLabel} className="lq-drawer__close">
                <XGlyph size={14} />
              </Dialog.Close>
            </div>
            <div className="lq-drawer__body">{children}</div>
          </LiquidSurface>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
