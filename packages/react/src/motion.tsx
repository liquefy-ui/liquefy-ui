import { useContext, useMemo, type ReactNode } from 'react'
import {
  layerMotion,
  LiquefyContext,
  MotionContext,
  type LiquefyMotion,
  type LiquidDialogMotion,
  type LiquidMotionKind,
} from './provider'

export type LiquidMotionProps = {
  children: ReactNode
  /**
   * `true` or `false` for everything inside, or a map that only replaces the
   * components it names and leaves the rest to the setting above.
   */
  value: LiquefyMotion
}

/**
 * Changes whether things move for one part of the tree. It renders no element
 * of its own, so it can wrap a single button inside a flex row, and it keeps
 * every other provider setting — theme, tint, glass — as it was.
 */
export const LiquidMotion = ({ children, value }: LiquidMotionProps) => {
  const parentMotion = useContext(MotionContext)
  const parentConfig = useContext(LiquefyContext)
  const valueKey = JSON.stringify(value)
  const motion = useMemo(
    () => layerMotion(value, parentMotion),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [parentMotion, valueKey],
  )
  // `useLiquefyConfig().motion` is what anything outside this package reads,
  // the lab components among them, so it has to agree with the scope too.
  const config = useMemo(
    () => (parentConfig.motion === motion.default ? parentConfig : { ...parentConfig, motion: motion.default }),
    [parentConfig, motion.default],
  )

  return (
    <LiquefyContext.Provider value={config}>
      <MotionContext.Provider value={motion}>{children}</MotionContext.Provider>
    </LiquefyContext.Provider>
  )
}

/**
 * Whether a component may move: its own `motion` prop first, then what the
 * nearest `LiquidMotion` or provider says about that kind of component, then
 * their default. With no kind it answers for the default alone.
 */
export const useLiquidMotion = (kind?: LiquidMotionKind, own?: boolean): boolean => {
  const motion = useContext(MotionContext)
  if (own !== undefined) return own

  const named = kind === undefined ? undefined : motion.kinds[kind]
  if (typeof named === 'boolean') return named
  return motion.default
}

const partOf = (
  setting: boolean | LiquidDialogMotion | undefined,
  part: keyof LiquidDialogMotion,
): boolean | undefined => (typeof setting === 'boolean' ? setting : setting?.[part])

/** The dialog's two motions, each resolved on its own. */
export const useLiquidDialogMotion = (own?: boolean | LiquidDialogMotion): Required<LiquidDialogMotion> => {
  const motion = useContext(MotionContext)
  const named = motion.kinds.dialog
  const resolve = (part: keyof LiquidDialogMotion): boolean =>
    partOf(own, part) ?? partOf(named, part) ?? motion.default

  return { open: resolve('open'), surface: resolve('surface') }
}
