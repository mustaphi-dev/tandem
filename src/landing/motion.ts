import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react'
import { remember } from '../remember.ts'

// The same choice the current landing page saves.
const key = 'tandem.motion'
// Tests render these components without a browser, or with a simple stand-in for one.
const reduced = typeof matchMedia === 'undefined' ? undefined : matchMedia('(prefers-reduced-motion: reduce)')
const listeners = new Set<() => void>()
let paused = false
try {
  paused = localStorage.getItem(key) === 'off'
} catch {}
function apply() {
  document.documentElement.dataset.motion = motionOn() ? 'on' : 'off'
  for (const tell of listeners) tell()
}
export const motionOn = () => !paused && !reduced?.matches
export const reducedMotion = () => !!reduced?.matches
export function toggleMotion() {
  paused = !paused
  remember(key, paused ? 'off' : 'on')
  apply()
}
if (globalThis.document?.documentElement) {
  reduced?.addEventListener('change', apply)
  apply()
}
const subscribe = (tell: () => void) => {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}
/** False when the visitor paused the page or asked their system for less motion. */
export const useMotion = () => useSyncExternalStore(subscribe, motionOn, motionOn)

/** Sets data-seen once, when the element first scrolls into view. Style from there. */
export function useSeen<T extends Element>(margin = '0px 0px -18% 0px') {
  const ref = useRef<T>(null)
  useEffect(() => {
    const node = ref.current!
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        node.setAttribute('data-seen', '')
        observer.disconnect()
      },
      { rootMargin: margin },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [margin])
  return ref
}

/**
 * Calls back with scroll progress while the element is near the screen: 0 when its top reaches the
 * bottom of the window, 1 when its bottom reaches the top. Write a CSS variable from it, not state.
 */
export function useScroll(
  ref: RefObject<Element | null>,
  callback: (progress: number, box: DOMRect) => void,
) {
  const latest = useRef(callback)
  latest.current = callback
  useEffect(() => {
    const node = ref.current!
    let frame = 0
    const run = () => {
      frame = 0
      const box = node.getBoundingClientRect()
      latest.current(Math.min(1, Math.max(0, (innerHeight - box.top) / (innerHeight + box.height))), box)
    }
    const ask = () => {
      frame ||= requestAnimationFrame(run)
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        removeEventListener('scroll', ask, true)
        // Capturing also hears rows that scroll sideways inside the page.
        if (entry.isIntersecting) addEventListener('scroll', ask, { passive: true, capture: true })
        ask()
      },
      { rootMargin: '20%' },
    )
    observer.observe(node)
    addEventListener('resize', ask)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      removeEventListener('scroll', ask, true)
      removeEventListener('resize', ask)
    }
  }, [ref])
}
