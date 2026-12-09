import { clamp } from './math'
import { elasticPull, observeElasticPointer } from './elastic'
import { mediaQuery } from './media'
import { LiquidRenderer } from './renderer'
import { SpringValue } from './spring'
import type { LiquidMotionController, LiquidMotionOptions } from './types'

const readRadius = (element: HTMLElement): number => {
  const parsed = Number.parseFloat(getComputedStyle(element).borderTopLeftRadius)
  return Number.isFinite(parsed) ? parsed : 16
}

export const attachLiquidMotion = (
  element: HTMLElement,
  canvas: HTMLCanvasElement | null,
  options: LiquidMotionOptions = {},
): LiquidMotionController => {
  let disabled = options.disabled ?? false
  let frame = 0
  let lastTime = performance.now()
  let lastPointerTime = 0
  let lastPointerX = 0
  let lastPointerY = 0
  let releaseTimeout = 0
  // Effects run regardless of OS accessibility settings unless the caller
  // explicitly opts in to respecting prefers-reduced-motion.
  const prefersReducedMotion = mediaQuery('(prefers-reduced-motion: reduce)')
  const reducedMotion = (): boolean => options.respectReducedMotion === true && prefersReducedMotion.matches

  const wobbliness = clamp(options.wobbliness ?? 0.1, 0, 1.5)
  const bounce = clamp(options.bounce ?? 0.05, 0, 0.16)
  const tilt = clamp(options.tilt ?? 3.5, 0, 12)

  // The squish is a ratio, which is the right unit for a 36px button and the
  // wrong one for a 900px panel: the same 9% takes an edge 1.6px on the button
  // and 40px on the panel. An edge that travels that far while a press is held
  // slides out from under the pointer, and the browser then dispatches the
  // click on whatever the pointerup landed on instead. The scale is capped so
  // no edge moves further than this, whatever the element's size.
  const maxEdgeShift = 6
  let boxWidth = 0
  let boxHeight = 0
  let pressed = false

  const measure = (): void => {
    // offset* rather than getBoundingClientRect: the rect is the transformed
    // box, so capping against it would feed the cap back into itself.
    boxWidth = element.offsetWidth
    boxHeight = element.offsetHeight
  }

  const capScale = (value: number, extent: number): number => {
    if (!(extent > 0)) return value
    const limit = (maxEdgeShift * 2) / extent
    return clamp(value, 1 - limit, 1 + limit)
  }

  // A press belongs to the innermost liquid element under the pointer. Pressing
  // a dialog's close button used to squash the dialog's own surface as well,
  // because the event bubbles — and the surface is tall enough that its squish
  // carried the button out from under the finger holding it.
  //
  // The mark has a name of its own. It used to share `data-liquid-motion` with
  // the provider's on/off switch, which components now also write on
  // themselves, and the controller overwriting that value with an empty string
  // — then deleting it on teardown — would have thrown their setting away.
  const ownsPress = (event: PointerEvent): boolean => {
    const target = event.target
    if (!(target instanceof Element)) return true
    const owner = target.closest('[data-liquid-owner]')
    return owner === null || owner === element
  }

  // Deliberately underdamped: the visible jiggle after presses and fast
  // pointer sweeps is the point. Damping rises as wobbliness drops.
  const jellyDamping = 26 - wobbliness * 16.5
  const pointerX = new SpringValue(0.5, { damping: 30, stiffness: 320 })
  const pointerY = new SpringValue(0.5, { damping: 30, stiffness: 320 })
  const scaleX = new SpringValue(1, { damping: jellyDamping, mass: 0.9, stiffness: 330 })
  const scaleY = new SpringValue(1, { damping: jellyDamping, mass: 0.9, stiffness: 330 })
  const skew = new SpringValue(0, { damping: jellyDamping * 1.15, mass: 0.9, stiffness: 260 })
  const tiltX = new SpringValue(0, { damping: 13, stiffness: 190 })
  const tiltY = new SpringValue(0, { damping: 13, stiffness: 190 })
  const lift = new SpringValue(0, { damping: 20, mass: 0.8, stiffness: 230 })
  const presence = new SpringValue(0, { damping: 24, stiffness: 210 })

  // The lean toward an approaching pointer. Held in springs rather than applied
  // straight from the pointer position: the target is where the surface wants to
  // be, and letting it arrive under the same underdamped springs as everything
  // else is what makes it overshoot and settle like set jelly instead of
  // gliding there on a transition.
  const elasticity = clamp(options.elasticity ?? 0, 0, 1)
  const elasticX = new SpringValue(0, { damping: jellyDamping * 1.1, mass: 1.1, stiffness: 190 })
  const elasticY = new SpringValue(0, { damping: jellyDamping * 1.1, mass: 1.1, stiffness: 190 })
  const elasticStretchX = new SpringValue(0, { damping: jellyDamping, mass: 1, stiffness: 210 })
  const elasticStretchY = new SpringValue(0, { damping: jellyDamping, mass: 1, stiffness: 210 })

  const renderer = canvas && options.webgl !== false && !reducedMotion()
    ? new LiquidRenderer(canvas, {
      glow: options.glow,
      intensity: options.intensity,
      radius: readRadius(element),
      ripple: options.ripple,
      shimmer: options.shimmer,
      sparkle: options.sparkle,
      tint: options.tint,
    })
    : null

  const inject = (spring: SpringValue, amount: number, cap: number): void => {
    spring.velocity = clamp(spring.velocity + amount, -cap, cap)
  }

  const render = (time: number): void => {
    const delta = (time - lastTime) / 1000
    lastTime = time
    let moving = false
    for (const spring of [
      pointerX, pointerY, scaleX, scaleY, skew, tiltX, tiltY, lift, presence,
      elasticX, elasticY, elasticStretchX, elasticStretchY,
    ]) {
      if (spring.step(delta)) moving = true
    }

    const normalizedX = pointerX.current * 2 - 1
    const normalizedY = pointerY.current * 2 - 1
    const magnetStrength = presence.current * 1.65
    const wobbleEnergy = clamp(
      (Math.abs(scaleX.velocity) + Math.abs(scaleY.velocity)) * 1.4 + Math.abs(skew.velocity) * 0.04,
      0,
      1,
    ) * clamp(wobbliness, 0, 1)
    const squish = clamp((Math.abs(scaleX.current - 1) + Math.abs(scaleY.current - 1)) * 6, 0, 1)

    element.style.setProperty('--lq-pointer-x', `${(pointerX.current * 100).toFixed(3)}%`)
    element.style.setProperty('--lq-pointer-y', `${(pointerY.current * 100).toFixed(3)}%`)
    element.style.setProperty('--lq-rotate-x', `${tiltX.current.toFixed(3)}deg`)
    element.style.setProperty('--lq-rotate-y', `${tiltY.current.toFixed(3)}deg`)
    // The lean multiplies the gesture scales rather than replacing them, so a
    // press still squashes while the surface is leaning.
    const appliedScaleX = capScale(scaleX.current * (1 + elasticStretchX.current), boxWidth)
    const appliedScaleY = capScale(scaleY.current * (1 + elasticStretchY.current), boxHeight)
    element.style.setProperty('--lq-scale-x', appliedScaleX.toFixed(4))
    element.style.setProperty('--lq-scale-y', appliedScaleY.toFixed(4))
    element.style.setProperty('--lq-elastic-x', `${elasticX.current.toFixed(3)}px`)
    element.style.setProperty('--lq-elastic-y', `${elasticY.current.toFixed(3)}px`)
    // Swing the lit quarter of the rim toward the pointer, so the highlight
    // reads as one light source the surface is turning under.
    element.style.setProperty(
      '--lq-edge-angle',
      `${(145 + normalizedX * 38 + normalizedY * 16).toFixed(2)}deg`,
    )
    element.style.setProperty('--lq-skew-x', `${skew.current.toFixed(3)}deg`)
    element.style.setProperty('--lq-lift', `${lift.current.toFixed(3)}px`)
    element.style.setProperty('--lq-magnet-x', `${(normalizedX * magnetStrength).toFixed(3)}px`)
    element.style.setProperty('--lq-magnet-y', `${(normalizedY * magnetStrength).toFixed(3)}px`)
    element.style.setProperty('--lq-shine-opacity', presence.current.toFixed(4))
    element.style.setProperty('--lq-squish', squish.toFixed(4))

    if (renderer) {
      renderer.setPointer(pointerX.current, pointerY.current)
      renderer.setStretch(appliedScaleX - 1, appliedScaleY - 1)
      renderer.setWobble(wobbleEnergy)
    }

    if (moving) {
      frame = requestAnimationFrame(render)
      return
    }

    frame = 0
  }

  const start = (): void => {
    if (frame || reducedMotion()) return
    lastTime = performance.now()
    frame = requestAnimationFrame(render)
  }

  const updatePointer = (event: PointerEvent): void => {
    if (disabled) return

    const bounds = element.getBoundingClientRect()
    const width = Math.max(bounds.width, 1)
    const height = Math.max(bounds.height, 1)
    const localX = clamp((event.clientX - bounds.left) / width)
    const localY = clamp((event.clientY - bounds.top) / height)
    pointerX.setTarget(localX)
    pointerY.setTarget(localY)
    tiltX.setTarget(-(localY * 2 - 1) * tilt)
    tiltY.setTarget((localX * 2 - 1) * tilt)

    // Fast sweeps shove the surface sideways so it sways like set jelly.
    const now = event.timeStamp
    if (lastPointerTime > 0 && now > lastPointerTime) {
      const deltaSeconds = Math.min((now - lastPointerTime) / 1000, 0.05)
      const velocityX = (event.clientX - lastPointerX) / width / Math.max(deltaSeconds, 0.004)
      const velocityY = (event.clientY - lastPointerY) / height / Math.max(deltaSeconds, 0.004)
      inject(skew, velocityX * 3.4 * wobbliness, 42)
      inject(scaleX, Math.abs(velocityX) * 0.09 * wobbliness, 1.6)
      inject(scaleY, Math.abs(velocityY) * 0.09 * wobbliness, 1.6)
    }
    lastPointerTime = now
    lastPointerX = event.clientX
    lastPointerY = event.clientY

    if (reducedMotion()) {
      pointerX.set(localX)
      pointerY.set(localY)
      element.style.setProperty('--lq-pointer-x', `${(localX * 100).toFixed(2)}%`)
      element.style.setProperty('--lq-pointer-y', `${(localY * 100).toFixed(2)}%`)
    }

    start()
  }

  const enter = (event: PointerEvent): void => {
    if (disabled) return
    measure()
    element.dataset.liquidActive = 'true'
    presence.setTarget(1)
    scaleX.setTarget(1.01)
    scaleY.setTarget(1.01)
    lift.setTarget(-1.5)
    lastPointerTime = 0
    renderer?.setActive(true)
    renderer?.setRadius(readRadius(element))
    updatePointer(event)
  }

  const leave = (): void => {
    pressed = false
    element.dataset.liquidActive = 'false'
    pointerX.setTarget(0.5)
    pointerY.setTarget(0.5)
    scaleX.setTarget(1)
    scaleY.setTarget(1)
    skew.setTarget(0)
    tiltX.setTarget(0)
    tiltY.setTarget(0)
    lift.setTarget(0)
    presence.setTarget(0)
    lastPointerTime = 0
    renderer?.setActive(false)
    renderer?.setPress(false)
    start()
  }

  const down = (event: PointerEvent): void => {
    if (disabled || !ownsPress(event)) return
    measure()
    pressed = true
    window.clearTimeout(releaseTimeout)
    scaleX.setTarget(1 + bounce * 0.55)
    scaleY.setTarget(1 - bounce * 1.15)
    skew.setTarget((pointerX.current * 2 - 1) * -2.4)
    lift.setTarget(1)
    renderer?.setPress(true)
    renderer?.ripple(pointerX.current, pointerY.current, 0.7)
    start()
  }

  const up = (): void => {
    // Paired with `down`: a surface that let the press through to a control
    // inside it has nothing to release, and must not kick on the way back up.
    if (!pressed) return
    pressed = false
    // Release: spring targets return to rest while a velocity kick sends the
    // shape through several visible overshoots — the pull-back "purun".
    scaleX.setTarget(1.01)
    scaleY.setTarget(1.01)
    skew.setTarget(0)
    lift.setTarget(-2)
    inject(scaleY, bounce * (9 + wobbliness * 13), 4)
    inject(scaleX, -bounce * (5 + wobbliness * 7), 4)
    renderer?.setPress(false)
    renderer?.ripple(pointerX.current, pointerY.current, 1)
    start()
    releaseTimeout = window.setTimeout(() => {
      lift.setTarget(element.dataset.liquidActive === 'true' ? -1.5 : 0)
      start()
    }, 140)
  }

  // Pointer movement anywhere on the page, not just over the element: leaning
  // toward a pointer that has not arrived yet is the whole point of the effect.
  const releaseElastic = elasticity > 0
    ? observeElasticPointer(element, (bounds, clientX, clientY) => {
      if (disabled || reducedMotion()) return
      const pull = elasticPull(bounds, clientX, clientY, { elasticity, reach: options.reach })
      elasticX.setTarget(pull.offsetX)
      elasticY.setTarget(pull.offsetY)
      elasticStretchX.setTarget(pull.stretchX)
      elasticStretchY.setTarget(pull.stretchY)
      start()
    })
    : null

  measure()
  element.dataset.liquidOwner = ''
  element.addEventListener('pointerenter', enter)
  element.addEventListener('pointermove', updatePointer)
  element.addEventListener('pointerleave', leave)
  element.addEventListener('pointerdown', down)
  element.addEventListener('pointerup', up)
  element.addEventListener('pointercancel', leave)

  return {
    destroy: () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(releaseTimeout)
      releaseElastic?.()
      renderer?.destroy()
      delete element.dataset.liquidOwner
      element.removeEventListener('pointerenter', enter)
      element.removeEventListener('pointermove', updatePointer)
      element.removeEventListener('pointerleave', leave)
      element.removeEventListener('pointerdown', down)
      element.removeEventListener('pointerup', up)
      element.removeEventListener('pointercancel', leave)
    },
    pulse: (strength = 1) => {
      const pulseStrength = clamp(strength, 0, 1.5)
      renderer?.ripple(pointerX.current, pointerY.current, pulseStrength)
      inject(scaleY, bounce * pulseStrength * (8 + wobbliness * 10), 4)
      inject(scaleX, -bounce * pulseStrength * 5, 4)
      start()
    },
    setDisabled: (nextDisabled: boolean) => {
      disabled = nextDisabled
      element.dataset.liquidDisabled = String(nextDisabled)
      if (nextDisabled) leave()
    },
  }
}
