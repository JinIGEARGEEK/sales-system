// The viewer asked the OS for less motion: jump instead of smooth-scrolling.
export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

// A "View all" link's target on a record page (the right rail's All tasks /
// View all activity): scrolls the section into view and moves keyboard focus
// there too, so a keyboard or screen-reader user lands where the page
// scrolled instead of staying on the link. The section gets tabindex="-1"
// (focusable from script only, not a Tab stop). Smooth unless the viewer
// prefers reduced motion.
export const focusSection = (id: string): boolean => {
  if (typeof document === 'undefined') return false
  const section = document.getElementById(id)
  if (!section) return false
  if (!section.hasAttribute('tabindex')) section.setAttribute('tabindex', '-1')
  section.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })
  section.focus({ preventScroll: true })
  return true
}
