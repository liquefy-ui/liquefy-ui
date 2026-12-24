// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { GlassCard } from '../src/glass-card'
import { LiquidAccordion, LiquidAccordionItem } from '../src/liquid-accordion'
import { LiquidButton } from '../src/liquid-button'
import { LiquidDialog } from '../src/liquid-dialog'
import { LiquidIconButton } from '../src/liquid-icon-button'
import { LiquidSurface } from '../src/liquid-surface'
import { LiquidSwitch } from '../src/liquid-switch'
import { LiquidTab, LiquidTabList, LiquidTabPanel, LiquidTabs } from '../src/liquid-tabs'
import { LiquidTextField } from '../src/liquid-text-field'
import { LiquidMotion, useLiquidMotion } from '../src/motion'
import { LiquefyProvider, useLiquefyConfig } from '../src/provider'

/**
 * Who decides whether a component moves, in order: its own `motion` prop, then
 * the nearest `LiquidMotion` or provider naming that kind of component, then
 * their default. Every moving element writes the answer on itself as
 * `data-liquid-motion`, and the stylesheet reads it from there — that half is
 * held by test/motion-stylesheet.test.mjs.
 */

afterEach(() => {
  document.body.innerHTML = ''
})

const motionOf = (element: Element | null | undefined) => (element as HTMLElement | null)?.dataset.liquidMotion

describe('resolving motion', () => {
  it('follows a provider boolean for every component', () => {
    render(
      <LiquefyProvider motion={false}>
        <LiquidButton>Save</LiquidButton>
        <GlassCard>Card</GlassCard>
      </LiquefyProvider>,
    )
    expect(motionOf(screen.getByRole('button'))).toBe('off')
    expect(motionOf(document.querySelector('.lq-card'))).toBe('off')
  })

  it('lets the provider name components one by one', () => {
    render(
      <LiquefyProvider motion={{ button: true, default: false, iconButton: true }}>
        <LiquidButton>Save</LiquidButton>
        <LiquidIconButton label="Close">x</LiquidIconButton>
        <GlassCard>Card</GlassCard>
        <LiquidTextField label="Name" />
      </LiquefyProvider>,
    )
    expect(motionOf(screen.getByRole('button', { name: 'Save' }))).toBe('on')
    expect(motionOf(screen.getByRole('button', { name: 'Close' }))).toBe('on')
    expect(motionOf(document.querySelector('.lq-card'))).toBe('off')
    expect(motionOf(document.querySelector('.lq-text-field__control'))).toBe('off')
  })

  it('treats a map without a default as everything else moving', () => {
    render(
      <LiquefyProvider motion={{ card: false }}>
        <LiquidButton>Save</LiquidButton>
        <GlassCard>Card</GlassCard>
      </LiquefyProvider>,
    )
    expect(motionOf(screen.getByRole('button'))).toBe('on')
    expect(motionOf(document.querySelector('.lq-card'))).toBe('off')
  })

  it('gives the component prop the last word', () => {
    render(
      <LiquefyProvider motion={{ button: true, default: false }}>
        <LiquidButton motion={false}>Still</LiquidButton>
        <LiquidSwitch label="Wifi" motion />
      </LiquefyProvider>,
    )
    expect(motionOf(screen.getByRole('button', { name: 'Still' }))).toBe('off')
    expect(motionOf(screen.getByRole('switch'))).toBe('on')
  })

  // A card is a surface underneath, and it must not fall back to the surface's
  // setting — a name reaches exactly the component it names.
  it('keeps a card and a bare surface apart', () => {
    render(
      <LiquefyProvider motion={{ card: true, default: false }}>
        <GlassCard>Card</GlassCard>
        <LiquidSurface data-testid="surface">Surface</LiquidSurface>
      </LiquefyProvider>,
    )
    expect(motionOf(document.querySelector('.lq-card'))).toBe('on')
    expect(motionOf(screen.getByTestId('surface'))).toBe('off')
  })

  it('writes the default on the provider element for everything else that reads the page', () => {
    render(<LiquefyProvider motion={{ button: true, default: false }}><span /></LiquefyProvider>)
    expect(motionOf(document.querySelector('.lq-provider'))).toBe('off')
  })
})

describe('LiquidMotion', () => {
  it('renders no element of its own', () => {
    const { container } = render(
      <LiquefyProvider>
        <LiquidMotion value={false}><LiquidButton>Save</LiquidButton></LiquidMotion>
      </LiquefyProvider>,
    )
    const provider = container.querySelector('.lq-provider')!
    expect(provider.firstElementChild?.tagName).toBe('BUTTON')
  })

  it('switches a part of the tree back on under a provider that is off', () => {
    render(
      <LiquefyProvider motion={false}>
        <LiquidMotion value>
          <LiquidButton>Inside</LiquidButton>
        </LiquidMotion>
        <LiquidButton>Outside</LiquidButton>
      </LiquefyProvider>,
    )
    expect(motionOf(screen.getByRole('button', { name: 'Inside' }))).toBe('on')
    expect(motionOf(screen.getByRole('button', { name: 'Outside' }))).toBe('off')
  })

  it('clears the names above it when given a boolean', () => {
    render(
      <LiquefyProvider motion={{ button: true, default: false }}>
        <LiquidMotion value={false}>
          <LiquidButton>Save</LiquidButton>
        </LiquidMotion>
      </LiquefyProvider>,
    )
    expect(motionOf(screen.getByRole('button'))).toBe('off')
  })

  it('replaces only what a map names', () => {
    render(
      <LiquefyProvider motion={{ button: true, default: false }}>
        <LiquidMotion value={{ card: true }}>
          <LiquidButton>Save</LiquidButton>
          <GlassCard>Card</GlassCard>
          <LiquidSurface data-testid="surface">Surface</LiquidSurface>
        </LiquidMotion>
      </LiquefyProvider>,
    )
    expect(motionOf(screen.getByRole('button'))).toBe('on')
    expect(motionOf(document.querySelector('.lq-card'))).toBe('on')
    expect(motionOf(screen.getByTestId('surface'))).toBe('off')
  })

  // The lab components and anything else outside this package read the config.
  it('keeps useLiquefyConfig().motion and every other setting in step', () => {
    const Probe = () => {
      const config = useLiquefyConfig()
      return <output data-testid="probe">{`${config.motion} ${config.tint}`}</output>
    }
    render(
      <LiquefyProvider motion={false} tint="#ff7a59">
        <LiquidMotion value><Probe /></LiquidMotion>
      </LiquefyProvider>,
    )
    expect(screen.getByTestId('probe').textContent).toBe('true #ff7a59')
  })

  it('answers useLiquidMotion for components built outside the library', () => {
    const Probe = () => <output data-testid="probe">{`${useLiquidMotion()} ${useLiquidMotion('button')}`}</output>
    render(
      <LiquefyProvider motion={{ button: true, default: false }}><Probe /></LiquefyProvider>,
    )
    expect(screen.getByTestId('probe').textContent).toBe('false true')
  })
})

describe('compound components', () => {
  it('resolves the dialog opening and its panel separately', () => {
    render(
      <LiquefyProvider motion={{ button: true, default: false, dialog: { open: true } }}>
        <LiquidDialog onOpenChange={() => {}} open title="Edit">
          <LiquidTextField label="Name" />
        </LiquidDialog>
      </LiquefyProvider>,
    )
    expect(motionOf(document.querySelector('.lq-dialog'))).toBe('on')
    expect(motionOf(document.querySelector('.lq-dialog__backdrop'))).toBe('on')
    expect(motionOf(document.querySelector('.lq-dialog__surface'))).toBe('off')
    // The close button and the content keep their own settings.
    expect(motionOf(screen.getByRole('button', { name: 'Close' }))).toBe('on')
    expect(motionOf(document.querySelector('.lq-text-field__control'))).toBe('off')
  })

  it('can skip the entrance while keeping the panel interactive', () => {
    render(
      <LiquefyProvider>
        <LiquidDialog motion={{ open: false }} onOpenChange={() => {}} open title="Edit">
          Body
        </LiquidDialog>
      </LiquefyProvider>,
    )
    expect(motionOf(document.querySelector('.lq-dialog'))).toBe('off')
    expect(motionOf(document.querySelector('.lq-dialog__backdrop'))).toBe('off')
    expect(motionOf(document.querySelector('.lq-dialog__surface'))).toBe('on')
  })

  it('takes a part of the dialog from its own prop over the provider', () => {
    render(
      <LiquefyProvider motion={{ dialog: { open: true, surface: true } }}>
        <LiquidDialog motion={{ surface: false }} onOpenChange={() => {}} open title="Edit">
          Body
        </LiquidDialog>
      </LiquefyProvider>,
    )
    expect(motionOf(document.querySelector('.lq-dialog'))).toBe('on')
    expect(motionOf(document.querySelector('.lq-dialog__surface'))).toBe('off')
  })

  // The panels carry the setting on themselves, so nested ones cannot pick up
  // the outer component's through a descendant selector.
  it('marks tab panels and accordion panels with their own component setting', () => {
    render(
      <LiquefyProvider>
        <LiquidTabs defaultValue="a" motion={false}>
          <LiquidTabList><LiquidTab value="a">A</LiquidTab></LiquidTabList>
          <LiquidTabPanel value="a">
            <LiquidTabs defaultValue="b">
              <LiquidTabList><LiquidTab value="b">B</LiquidTab></LiquidTabList>
              <LiquidTabPanel data-testid="inner" value="b">Inner</LiquidTabPanel>
            </LiquidTabs>
          </LiquidTabPanel>
        </LiquidTabs>
        <LiquidAccordion defaultValue={['one']} motion={false}>
          <LiquidAccordionItem title="One" value="one">Text</LiquidAccordionItem>
        </LiquidAccordion>
      </LiquefyProvider>,
    )
    const panels = document.querySelectorAll('.lq-tab-panel')
    expect(motionOf(panels[0])).toBe('off')
    expect(motionOf(screen.getByTestId('inner'))).toBe('on')
    expect(motionOf(document.querySelector('.lq-accordion__content-inner'))).toBe('off')
  })
})

// The motion controller is the only thing that draws into the shader canvas, so
// a component standing still has no use for one.
describe('the shader canvas', () => {
  it('is mounted only while the component moves', () => {
    render(
      <LiquefyProvider motion={{ default: false, button: true }}>
        <GlassCard data-testid="card">Card</GlassCard>
        <LiquidButton>Save</LiquidButton>
        <LiquidSwitch label="Wi-Fi" />
        <LiquidTextField label="Name" />
      </LiquefyProvider>,
    )
    expect(screen.getByTestId('card').querySelector('canvas')).toBeNull()
    expect(screen.getByRole('button', { name: 'Save' }).querySelector('canvas')).not.toBeNull()
    expect(screen.getByRole('switch').querySelector('canvas')).toBeNull()
    expect(document.querySelector('.lq-text-field__control canvas')).toBeNull()
  })

  it('comes back when motion is switched on for that component', () => {
    const { rerender } = render(
      <LiquefyProvider><LiquidSurface data-testid="surface" motion={false}>Still</LiquidSurface></LiquefyProvider>,
    )
    expect(screen.getByTestId('surface').querySelector('canvas')).toBeNull()
    rerender(<LiquefyProvider><LiquidSurface data-testid="surface" motion>Moving</LiquidSurface></LiquefyProvider>)
    expect(screen.getByTestId('surface').querySelector('canvas')).not.toBeNull()
  })
})
