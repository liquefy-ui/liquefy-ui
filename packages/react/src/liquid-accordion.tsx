import { Accordion } from '@base-ui/react/accordion'
import { createContext, forwardRef, useContext, type HTMLAttributes, type ReactNode } from 'react'
import { ChevronDownGlyph } from './internal-glyphs'
import { LiquidSurface, type LiquidSurfaceProps } from './liquid-surface'
import { useLiquidMotion } from './motion'
import { motionAttribute } from './provider'
import { useLiquidStyles, type LiquidStyleProps } from './styles-prop'

// Base UI owns the roving focus across headers, the aria-controls wiring and the
// panel height measurement (exposed as --accordion-panel-height). liquefy-ui keeps
// the glass surface, the chevron and the jelly open animation.

// The items carry the accordion's setting on their own panels, so an accordion
// nested inside another one's panel never takes the outer one's.
const AccordionMotionContext = createContext<boolean | undefined>(undefined)

export type LiquidAccordionProps = Omit<LiquidSurfaceProps, 'children' | 'defaultValue'> & {
  children: ReactNode
  defaultValue?: string[]
  multiple?: boolean
  onValueChange?: (value: string[]) => void
  value?: string[]
}

export const LiquidAccordion = forwardRef<HTMLDivElement, LiquidAccordionProps>(({
  children,
  className,
  defaultValue = [],
  motion,
  multiple = false,
  onValueChange,
  value,
  ...props
}, ref) => {
  const resolvedMotion = useLiquidMotion('accordion', motion)

  return (
    <AccordionMotionContext.Provider value={resolvedMotion}>
      <Accordion.Root
        defaultValue={defaultValue}
        multiple={multiple}
        onValueChange={(next) => onValueChange?.(next.map(String))}
        render={(
          <LiquidSurface
            className={['lq-accordion', className].filter(Boolean).join(' ')}
            interactive={false}
            motion={resolvedMotion}
            ref={ref}
            {...props}
          />
        )}
        value={value}
      >
        {children}
      </Accordion.Root>
    </AccordionMotionContext.Provider>
  )
})

LiquidAccordion.displayName = 'LiquidAccordion'

// `title` is omitted because HTMLAttributes declares it as the tooltip attribute,
// i.e. a `string`, and intersecting that with `ReactNode` leaves `string` — the
// header below could never be given an element.
export type LiquidAccordionItemProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & LiquidStyleProps & {
  children: ReactNode
  subtitle?: ReactNode
  title: ReactNode
  value: string
}

export const LiquidAccordionItem = forwardRef<HTMLDivElement, LiquidAccordionItemProps>(({
  children,
  className,
  style,
  styles,
  subtitle,
  title,
  value,
  ...props
}, ref) => {
  const root = useLiquidStyles('lq-accordion__item', { className, style, styles })
  const fallbackMotion = useLiquidMotion('accordion')
  const motion = useContext(AccordionMotionContext) ?? fallbackMotion

  return (
    <Accordion.Item className={root.className} ref={ref} style={root.style} value={value} {...props}>
      {/* A real heading, so screen-reader users can jump between sections. */}
      <Accordion.Header className="lq-accordion__header">
        <Accordion.Trigger className="lq-accordion__trigger">
          <span className="lq-accordion__heading">
            <span className="lq-accordion__title">{title}</span>
            {subtitle && <span className="lq-accordion__subtitle">{subtitle}</span>}
          </span>
          <span className="lq-accordion__chevron"><ChevronDownGlyph size={15} /></span>
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Panel className="lq-accordion__content">
        <div className="lq-accordion__content-inner" data-liquid-motion={motionAttribute(motion)}>
          {children}
        </div>
      </Accordion.Panel>
    </Accordion.Item>
  )
})

LiquidAccordionItem.displayName = 'LiquidAccordionItem'
