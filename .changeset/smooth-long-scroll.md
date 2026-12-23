---
'@liquefy-ui/core': minor
'@liquefy-ui/react': patch
---

Make long pages of glass lighter to scroll. A lens with no refraction now uses one shared blur-and-saturate filter instead of a displacement map per element, with the same pixels. Lenses that wake in the same frame measure together before any of them writes, a lens whose map has not changed leaves its filter alone, and shader canvases that scroll into reach are measured together instead of forcing a layout each. `observeVisibility`, the shared observer that puts off-screen glass to sleep, is now exported.

In `@liquefy-ui/react`, `--lq-lens` no longer inherits, so glass inside a lensed surface stops running that surface's lens filter on its own backdrop. Components with motion switched off no longer render a shader canvas that nothing draws into, and `LiquidProgress` and `LiquidSkeleton` pause their animations while out of sight.
