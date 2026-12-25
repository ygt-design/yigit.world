// Lets the first labels' still images load before heavy media (videos, GIFs)
// starts competing for bandwidth. The loading screen covers this moment, so the
// heavy media is still under way by the time the labels are revealed.
const MAX_WAIT_MS = 1500

const pending = new Set()
const waiting = new Set()
let open = false
let timer = 0

const release = () => {
  if (open) return
  open = true
  clearTimeout(timer)
  waiting.forEach((fn) => fn())
  waiting.clear()
}

const settle = (img) => {
  if (pending.delete(img) && pending.size === 0) release()
}

/** Registers an above-the-fold image. */
export function trackPriorityImage(img) {
  if (open || !img || img.complete) return
  pending.add(img)
  img.addEventListener('load', () => settle(img), { once: true })
  img.addEventListener('error', () => settle(img), { once: true })
}

/** Calls fn once the priority images are in, or after MAX_WAIT_MS. */
export function whenHeavyMediaMayLoad(fn) {
  if (open) {
    fn()
    return () => {}
  }
  waiting.add(fn)
  if (!timer) {
    timer = setTimeout(release, MAX_WAIT_MS)
    // After this render's images have all had the chance to register.
    setTimeout(() => {
      if (pending.size === 0) release()
    }, 0)
  }
  return () => waiting.delete(fn)
}
