// Wrap a synchronous view switch in a View Transition (quick crossfade, see components.css). No API, or reduced motion: just run it.
export function transition(fn) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) { fn(); return; }
  try { document.startViewTransition(fn); } catch { fn(); }
}
