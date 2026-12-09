import { createContext, useContext, useMemo, useState, type CSSProperties, type ReactNode } from 'react'

/**
 * Every component that moves, named the way the `motion` map on the provider
 * and on `LiquidMotion` addresses it. One name per component, so a setting
 * never reaches further than the component it is written for.
 */
export type LiquidMotionKind =
  | 'accordion'
  | 'button'
  | 'card'
  | 'checkbox'
  | 'chip'
  | 'datePicker'
  | 'dialog'
  | 'dock'
  | 'drawer'
  | 'glass'
  | 'iconButton'
  | 'list'
  | 'pagination'
  | 'radio'
  | 'rating'
  | 'segmented'
  | 'select'
  | 'slider'
  | 'surface'
  | 'switch'
  | 'table'
  | 'tabs'
  | 'textarea'
  | 'textField'

/**
 * A dialog moves in two separate ways: the spring it opens with, and the
 * jelly of the panel under the pointer. A part left out follows the setting
 * one level up.
 */
export type LiquidDialogMotion = {
  open?: boolean
  surface?: boolean
}

export type LiquefyMotionMap = {
  [Kind in Exclude<LiquidMotionKind, 'dialog'>]?: boolean
} & {
  /** What every component not named in the map does. */
  default?: boolean
  dialog?: boolean | LiquidDialogMotion
}

/** `true` or `false` for everything, or a map that names components one by one. */
export type LiquefyMotion = boolean | LiquefyMotionMap

export type ResolvedMotion = {
  default: boolean
  kinds: Omit<LiquefyMotionMap, 'default'>
}

export const rootMotion: ResolvedMotion = { default: true, kinds: {} }

export const MotionContext = createContext<ResolvedMotion>(rootMotion)

/**
 * Lays a `motion` setting over the one above it. A boolean is a statement
 * about everything underneath, so it clears the names above it as well; a map
 * only replaces what it names.
 */
export const layerMotion = (value: LiquefyMotion, parent: ResolvedMotion): ResolvedMotion => {
  if (typeof value === 'boolean') return { default: value, kinds: {} }

  const { default: fallback, ...named } = value
  const kinds: Record<string, unknown> = { ...parent.kinds }
  for (const [kind, setting] of Object.entries(named)) {
    if (setting !== undefined) kinds[kind] = setting
  }
  return { default: fallback ?? parent.default, kinds: kinds as ResolvedMotion['kinds'] }
}

/** The attribute value every moving element carries; the stylesheet reads it off the element itself. */
export const motionAttribute = (on: boolean): 'off' | 'on' => (on ? 'on' : 'off')

export type LiquefyConfig = {
  /** Minimum widths behind the responsive form of the `styles` prop. */
  breakpoints: LiquefyBreakpoints
  /** Backdrop blur added to every glass, in pixels. Each surface keeps the blur its own job needs on top. */
  frost: number
  /**
   * The four ornaments. They are what makes the material read as liquefy-ui
   * rather than plain glass, and they are separable because a product that
   * wants the optics without the personality should not have to fork the
   * stylesheet to get it.
   */
  glow: boolean
  intensity: number
  lens: boolean
  /**
   * Whether things move, for anything that does not say otherwise. The
   * provider's `motion` prop can also take a map that names components one by
   * one; this is what is left of it for everything the map does not name.
   */
  motion: boolean
  /**
   * How much of the bend the material can take before the backdrop would
   * fold back on itself to actually spend, 0 to 1. The top of the range is
   * the strongest the glass goes, not the point it breaks.
   */
  refraction: number
  ripple: boolean
  shimmer: boolean
  sparkle: boolean
  /** One spacing unit. `styles={{ p: 3 }}` resolves to three of these. */
  spacing: number | string
  theme: LiquefyTheme
  tint: string
  transparency: boolean
  /**
   * How much of the material's own dressing sits over the backdrop — fill,
   * inner sheen, cast shadow and the lift it gives the backdrop's colour —
   * from 1 for the full material down to 0, which leaves nothing on it but
   * the lit rim and the refraction behind it.
   *
   * A theme that needs more than that to stay legible raises it from
   * underneath: `--lq-veil-floor` is the least material a theme will let a
   * surface show, and the dark one asks for some because a hairline on black
   * is not a panel. Set that property to 0 to opt a subtree out.
   */
  veil: number
  webgl: boolean
  wobbliness: number
}

export type LiquefyBreakpoint = 'lg' | 'md' | 'sm' | 'xl'

export type LiquefyBreakpoints = Record<LiquefyBreakpoint, number | string>

export type LiquefyTheme = 'dark' | 'light' | 'system'

export type LiquefyProviderProps = Partial<Omit<LiquefyConfig, 'breakpoints' | 'motion'>> & {
  breakpoints?: Partial<LiquefyBreakpoints>
  children: ReactNode
  className?: string
  /**
   * `true` or `false` for every component, or a map such as
   * `{ default: false, button: true }` that names them one by one. A
   * component's own `motion` prop still has the last word.
   */
  motion?: LiquefyMotion
}

export const defaultBreakpoints: LiquefyBreakpoints = {
  lg: 1024,
  md: 768,
  sm: 640,
  xl: 1280,
}

const defaultConfig: LiquefyConfig = {
  breakpoints: defaultBreakpoints,
  frost: 0,
  glow: true,
  intensity: 1.2,
  lens: true,
  motion: true,
  refraction: 1,
  ripple: false,
  shimmer: false,
  sparkle: false,
  spacing: 4,
  theme: 'system',
  tint: '#8f8f8f',
  transparency: true,
  veil: 0,
  webgl: true,
  wobbliness: 0.1,
}

/** Internal: `LiquidMotion` re-provides it with its own default. Not exported from the package. */
export const LiquefyContext = createContext<LiquefyConfig>(defaultConfig)

// Portaled surfaces (Select/Menu popovers) land in this node rather than
// document.body, so they stay inside the provider subtree and inherit the
// theme custom properties — otherwise they render with no fill or shadow.
const LiquefyPortalContext = createContext<HTMLElement | null>(null)

type CustomProperties = CSSProperties & Record<`--${string}`, string | number>

export const LiquefyProvider = ({
  breakpoints,
  children,
  className,
  frost = defaultConfig.frost,
  glow = defaultConfig.glow,
  intensity = defaultConfig.intensity,
  lens = defaultConfig.lens,
  motion = defaultConfig.motion,
  refraction = defaultConfig.refraction,
  ripple = defaultConfig.ripple,
  shimmer = defaultConfig.shimmer,
  sparkle = defaultConfig.sparkle,
  spacing = defaultConfig.spacing,
  theme = defaultConfig.theme,
  tint = defaultConfig.tint,
  transparency = defaultConfig.transparency,
  veil = defaultConfig.veil,
  webgl = defaultConfig.webgl,
  wobbliness = defaultConfig.wobbliness,
}: LiquefyProviderProps) => {
  const [portalNode, setPortalNode] = useState<HTMLDivElement | null>(null)
  // Serialized so an inline `breakpoints={{ md: 900 }}` literal does not hand
  // every consumer a fresh config object on each render.
  const breakpointsKey = breakpoints ? JSON.stringify(breakpoints) : ''
  const resolvedBreakpoints = useMemo(
    () => (breakpoints ? { ...defaultBreakpoints, ...breakpoints } : defaultBreakpoints),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [breakpointsKey],
  )
  // Serialized for the same reason as the breakpoints: a map written inline
  // is a new object on every render.
  const motionKey = JSON.stringify(motion)
  const resolvedMotion = useMemo(
    () => layerMotion(motion, rootMotion),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [motionKey],
  )
  const value = useMemo(
    () => ({
      breakpoints: resolvedBreakpoints,
      frost,
      glow,
      intensity,
      lens,
      motion: resolvedMotion.default,
      refraction,
      ripple,
      shimmer,
      sparkle,
      spacing,
      theme,
      tint,
      transparency,
      veil,
      webgl,
      wobbliness,
    }),
    [
      resolvedBreakpoints, frost, glow, intensity, lens, resolvedMotion, refraction, ripple,
      shimmer, sparkle, spacing, theme, tint, transparency, veil, webgl, wobbliness,
    ],
  )
  const style: CustomProperties = {
    '--lq-accent': tint,
    '--lq-frost': `${frost}px`,
    '--lq-intensity': intensity,
    '--lq-space': typeof spacing === 'number' ? `${spacing}px` : spacing,
    '--lq-veil': veil,
  }

  return (
    <LiquefyContext.Provider value={value}>
      <MotionContext.Provider value={resolvedMotion}>
        <div
          className={['lq-provider', className].filter(Boolean).join(' ')}
          data-liquid-motion={resolvedMotion.default ? 'on' : 'off'}
          data-liquid-theme={theme}
          data-liquid-transparency={transparency ? 'on' : 'off'}
          style={style}
        >
          <LiquefyPortalContext.Provider value={portalNode}>
            {children}
            <div className="lq-portal" ref={setPortalNode} />
          </LiquefyPortalContext.Provider>
        </div>
      </MotionContext.Provider>
    </LiquefyContext.Provider>
  )
}

export const useLiquefyConfig = (): LiquefyConfig => useContext(LiquefyContext)

/**
 * The node inside the provider that popups portal into. Pass it as a Base UI
 * `Portal`'s `container` so a popup you compose yourself keeps the theme's
 * custom properties; `null` outside a provider, or before it has mounted.
 */
export const useLiquefyPortalContainer = (): HTMLElement | null => useContext(LiquefyPortalContext)
