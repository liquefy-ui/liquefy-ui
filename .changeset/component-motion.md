---
'@liquefy-ui/react': minor
'@liquefy-ui/core': patch
---

Decide motion per component. Every moving component takes a `motion` prop, the provider's `motion` also accepts a map that names components one by one (`{ default: false, button: true }`), and the new `LiquidMotion` changes it for a part of the tree without rendering an element or resetting the material. `LiquidDialog` takes its opening spring and its panel separately (`motion={{ open: true, surface: false }}`), and `useLiquidMotion` answers the same question for components built outside the library.

Each moving element now writes its resolved `data-liquid-motion` on itself and the stylesheet reads it from there, which fixes a button switched back on under a provider set to off keeping its hover transitions stilled. The motion controller in `@liquefy-ui/core` marks the element it owns with `data-liquid-owner` instead of reusing `data-liquid-motion`.
