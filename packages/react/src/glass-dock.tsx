import {
  Children,
  createContext,
  forwardRef,
  isValidElement,
  useContext,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from 'react'
import { LiquidSurface } from './liquid-surface'
import { useLiquidMotion } from './motion'
import { motionAttribute } from './provider'
import { useLiquidStyles, type LiquidStyleProps } from './styles-prop'

// The items mark themselves with the dock's setting; a dock item used outside
// a dock falls back to the provider's.
const DockMotionContext = createContext<boolean | undefined>(undefined)

export type GlassDockProps = HTMLAttributes<HTMLElement> & LiquidStyleProps & {
  children: ReactNode
  label?: string
  /** Whether this component moves, over what the provider or `LiquidMotion` says. */
  motion?: boolean
  position?: 'inline' | 'floating'
}

export const GlassDock = forwardRef<HTMLElement, GlassDockProps>(({
  children,
  className,
  label = 'Primary navigation',
  motion,
  position = 'inline',
  style,
  styles,
  ...props
}, ref) => {
  const resolvedMotion = useLiquidMotion('dock', motion)
  const items = Children.toArray(children)
  const activeIndex = items.findIndex((child) => {
    return isValidElement<DockItemProps>(child) && child.props.active
  })
  const dockStyle = {
    '--lq-dock-active-index': Math.max(0, activeIndex),
    '--lq-dock-item-count': items.length,
  } as CSSProperties
  // The shell is the layout box; the glass bar inside keeps its own geometry.
  const root = useLiquidStyles('lq-dock-shell', { className, style, styles })

  return (
    <nav
      aria-label={label}
      className={root.className}
      data-position={position}
      ref={ref}
      style={root.style}
      {...props}
    >
      <DockMotionContext.Provider value={resolvedMotion}>
        <LiquidSurface className="lq-dock" motion={resolvedMotion} radius="18px" style={dockStyle}>
          <span aria-hidden="true" className="lq-dock__indicator" data-visible={activeIndex >= 0} />
          {items}
        </LiquidSurface>
      </DockMotionContext.Provider>
    </nav>
  )
})

GlassDock.displayName = 'GlassDock'

export type DockItemProps = ButtonHTMLAttributes<HTMLButtonElement> & LiquidStyleProps & {
  active?: boolean
  icon: ReactNode
  label: string
}

export const DockItem = forwardRef<HTMLButtonElement, DockItemProps>(({
  active = false,
  className,
  icon,
  label,
  style,
  styles,
  ...props
}, ref) => {
  const root = useLiquidStyles('lq-dock__item', { className, style, styles })
  const fallbackMotion = useLiquidMotion('dock')
  const motion = useContext(DockMotionContext) ?? fallbackMotion

  return (
    <button
      aria-current={active ? 'page' : undefined}
      aria-label={label}
      className={root.className}
      data-active={active}
      data-liquid-motion={motionAttribute(motion)}
      ref={ref}
      style={root.style}
      title={label}
      type="button"
      {...props}
    >
      {icon}
    </button>
  )
})

DockItem.displayName = 'DockItem'
