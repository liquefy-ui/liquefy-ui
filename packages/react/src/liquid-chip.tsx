import {
  forwardRef,
  type HTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { Toggle } from '@base-ui/react/toggle'
import { XGlyph } from './internal-glyphs'
import { useLiquidMotion } from './motion'
import { motionAttribute, useLiquefyConfig } from './provider'
import { useLiquidStyles, type LiquidStyleProps } from './styles-prop'
import { useLiquidGlass } from './use-liquid-glass'

export type LiquidChipProps = HTMLAttributes<HTMLSpanElement> & LiquidStyleProps & {
  children: ReactNode
  deleteLabel?: string
  icon?: ReactNode
  /** Whether this component moves, over what the provider or `LiquidMotion` says. */
  motion?: boolean
  onDelete?: () => void
  selected?: boolean
  size?: 'sm' | 'md'
  tint?: string
  variant?: 'clear' | 'tinted'
}

export const LiquidChip = forwardRef<HTMLSpanElement, LiquidChipProps>(({
  children,
  className,
  deleteLabel = 'Remove',
  icon,
  motion,
  onClick,
  onDelete,
  onPointerEnter,
  selected,
  size = 'md',
  style,
  styles,
  tint,
  variant = 'clear',
  ...props
}, forwardedRef) => {
  const config = useLiquefyConfig()
  const resolvedMotion = useLiquidMotion('chip', motion)
  const interactive = Boolean(onClick)
  // A chip that carries a `selected` state is a toggle button and should say so
  // with `aria-pressed`; one that only carries a click is an ordinary button;
  // one that carries neither is a label with a delete button hanging off it.
  const Tag = selected === undefined ? (interactive ? 'button' : 'span') : Toggle
  const [elementRef, , pulse] = useLiquidGlass<HTMLElement>(forwardedRef as Ref<HTMLElement>, {
    bounce: 0.09,
    glow: config.glow,
    intensity: config.intensity,
    lens: config.lens && config.transparency,
    lensStrength: config.refraction,
    motion: resolvedMotion,
    ripple: config.ripple,
    shimmer: config.shimmer,
    sparkle: config.sparkle,
    tilt: 2,
    tint: tint ?? config.tint,
    // Chips travel in lists; skip the shader canvas and just ride the springs.
    webgl: false,
    wobbliness: config.wobbliness,
  })

  const handlePointerEnter = (event: ReactPointerEvent<HTMLElement>) => {
    pulse(0.85)
    onPointerEnter?.(event)
  }
  const root = useLiquidStyles('lq-chip', {
    className,
    style,
    styles,
    vars: tint ? { '--lq-chip-tint': tint } : undefined,
  })

  return (
    <Tag
      className={root.className}
      data-interactive={interactive}
      data-liquid-motion={motionAttribute(resolvedMotion)}
      data-liquid-size={size}
      data-liquid-variant={variant}
      data-selected={selected}
      onClick={onClick}
      onPointerEnter={handlePointerEnter}
      ref={elementRef as never}
      style={root.style}
      type={interactive ? 'button' : undefined}
      {...(Tag === Toggle ? { pressed: selected } : undefined)}
      {...props}
    >
      {icon && <span className="lq-chip__icon">{icon}</span>}
      <span className="lq-chip__label">{children}</span>
      {onDelete && (
        <button
          aria-label={deleteLabel}
          className="lq-chip__delete"
          onClick={(event) => {
            event.stopPropagation()
            onDelete()
          }}
          type="button"
        >
          <XGlyph size={11} />
        </button>
      )}
    </Tag>
  )
})

LiquidChip.displayName = 'LiquidChip'
