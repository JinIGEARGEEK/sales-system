<template>
  <!-- A slowly turning sphere of glowing particles behind the login card
       (pages/login.vue): the card floats inside it, and its rim glows round
       the card's edges. Drawn on a 2D canvas, no library.
       - Entrance: the particles drift in from a scattered cloud.
       - Sway: a slow bob and tilt; each particle breathes and twinkles.
       - Hover: the orb leans toward the cursor; particles near the cursor
         are pushed aside.
       - Press on the background (not the card): it squeezes; drag and let
         go to throw it into a spin that winds back down.
       prefers-reduced-motion draws one still frame. -->
  <canvas ref="canvas" class="absolute inset-0 h-full w-full" aria-hidden="true" data-cy="particle-orb" />
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
  // Shifts the orb's centre from the middle of the page (px), to sit
  // behind a card that is itself moved off centre.
  offsetY?: number
  count?: number
}>(), {
  offsetY: 0,
  count: 1600,
})

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

// The login page's blues, plus a little white-hot and violet.
const PALETTE = ['#bdeeff', '#8fd3ff', '#5fa8ff', '#7f8cff', '#ffffff', '#a5b4ff', '#6ee7f9']

interface Particle {
  // Home on the unit sphere (a shell a little thicker than the surface).
  x: number
  y: number
  z: number
  // Where the entrance starts it, relative to home (unit-sphere units).
  sx: number
  sy: number
  sz: number
  delay: number
  size: number
  color: number
  phase: number
}

// Damped spring toward `target`, one step of `dt` seconds.
const springStep = (s: { value: number, velocity: number }, target: number, dt: number, stiffness = 120, damping = 14) => {
  const force = stiffness * (target - s.value) - damping * s.velocity
  s.velocity += force * dt
  s.value += s.velocity * dt
}

const makeParticles = (count: number): Particle[] => {
  const golden = Math.PI * (3 - Math.sqrt(5))
  return Array.from({ length: count }, (_, i) => {
    // Fibonacci sphere: evenly spread, no clumps at the poles.
    const y = 1 - (i / (count - 1)) * 2
    const ring = Math.sqrt(1 - y * y)
    const theta = golden * i
    // Most sit on the shell; a few float a little inside or outside it.
    const r = Math.random() < 0.85 ? 1 + (Math.random() - 0.5) * 0.06 : 0.75 + Math.random() * 0.45
    const spread = 1.6 + Math.random() * 1.6
    const a = Math.random() * Math.PI * 2
    const b = Math.acos(Math.random() * 2 - 1)
    return {
      x: Math.cos(theta) * ring * r,
      y: y * r,
      z: Math.sin(theta) * ring * r,
      sx: Math.sin(b) * Math.cos(a) * spread,
      sy: Math.sin(b) * Math.sin(a) * spread,
      sz: Math.cos(b) * spread,
      delay: Math.random() * 0.7,
      size: Math.random() < 0.08 ? 1.6 + Math.random() * 1.2 : 0.7 + Math.random() * 0.9,
      color: Math.floor(Math.random() * PALETTE.length),
      phase: Math.random() * Math.PI * 2,
    }
  })
}

// One soft glow sprite per colour, drawn once and stamped per particle.
const makeSprites = () => PALETTE.map((color) => {
  const size = 32
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = size
  const ctx = sprite.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(0.18, color)
  g.addColorStop(0.45, `${color}55`)
  g.addColorStop(1, `${color}00`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return sprite
})

const easeOutCubic = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3

let frame = 0
let cleanup: (() => void) | null = null

onMounted(() => {
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (!el || !ctx) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // Fewer on a phone, where the card covers most of the orb anyway.
  const particles = makeParticles(window.innerWidth < 640 ? Math.round(props.count * 0.55) : props.count)
  const sprites = makeSprites()

  let width = 0
  let height = 0
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    width = el.clientWidth
    height = el.clientHeight
    el.width = Math.round(width * dpr)
    el.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (reduced) draw(performance.now(), 0)
  }

  // Cursor in canvas px (null when off the page), smoothed lean, spin and
  // squeeze springs.
  let pointer: { x: number, y: number } | null = null
  const lean = { x: { value: 0, velocity: 0 }, y: { value: 0, velocity: 0 } }
  const squeeze = { value: 1, velocity: 0 }
  let pressed = false
  let spin = 0 // extra spin from a throw, rad/s; decays
  let yaw = 0
  let lastDrag: { x: number, t: number } | null = null
  let dragVelocity = 0
  const start = performance.now()
  let last = start

  const radius = () => Math.max(200, Math.min(360, Math.min(width * 0.46, height * 0.38)))

  const draw = (now: number, dt: number) => {
    const t = (now - start) / 1000
    const cx = width / 2
    const cy = height / 2 + props.offsetY + (reduced ? 0 : Math.sin(t * 0.8) * 6)
    const R = radius() * squeeze.value
    const focal = R * 3.2

    // Turn: a steady drift plus any throw; lean toward the cursor plus sway.
    yaw += (0.12 + spin) * dt
    const pitch = -0.35 + lean.y.value + (reduced ? 0 : Math.sin(t * 0.5) * 0.06)
    const roll = lean.x.value * 0.4 + (reduced ? 0 : Math.sin(t * 0.37) * 0.04)
    const cyw = Math.cos(yaw)
    const syw = Math.sin(yaw)
    const cp = Math.cos(pitch)
    const sp = Math.sin(pitch)
    const cr = Math.cos(roll)
    const sr = Math.sin(roll)

    ctx.clearRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'lighter'
    const enter = reduced ? 1 : (t - 0.1) / 1.6

    for (const p of particles) {
      const k = easeOutCubic((enter - p.delay * 0.6) / 0.9)
      if (k <= 0) continue
      const breathe = reduced ? 1 : 1 + Math.sin(t * 1.4 + p.phase) * 0.018
      let x = (p.x + p.sx * (1 - k)) * breathe
      let y = (p.y + p.sy * (1 - k)) * breathe
      let z = (p.z + p.sz * (1 - k)) * breathe
      // yaw (around y), pitch (around x), roll (around z)
      let tx = x * cyw + z * syw
      z = -x * syw + z * cyw
      x = tx
      const ty = y * cp - z * sp
      z = y * sp + z * cp
      y = ty
      tx = x * cr - y * sr
      y = x * sr + y * cr
      x = tx

      const scale = focal / (focal - z * R)
      let px = cx + x * R * scale
      let py = cy + y * R * scale

      // Pushed aside near the cursor.
      if (pointer) {
        const dx = px - pointer.x
        const dy = py - pointer.y
        const d2 = dx * dx + dy * dy
        const reach = 110
        if (d2 < reach * reach && d2 > 0.01) {
          const d = Math.sqrt(d2)
          const push = (1 - d / reach) ** 2 * 34
          px += (dx / d) * push
          py += (dy / d) * push
        }
      }

      // Front brighter than back; the middle dimmer, so text over it
      // stays readable; a slow twinkle.
      const depth = (z + 1.2) / 2.4
      const fromCentre = Math.hypot(px - cx, py - cy) / R
      const centreFade = 0.25 + 0.75 * Math.min(1, Math.max(0, (fromCentre - 0.35) / 0.55))
      const twinkle = reduced ? 1 : 0.75 + 0.25 * Math.sin(t * 2.1 + p.phase * 3)
      const alpha = k * (0.18 + 0.82 * depth) * centreFade * twinkle
      if (alpha < 0.02) continue
      const size = p.size * scale * (6 + depth * 4)
      ctx.globalAlpha = alpha
      ctx.drawImage(sprites[p.color]!, px - size / 2, py - size / 2, size, size)
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const target = pointer
      ? { x: (pointer.x - width / 2) / width, y: (pointer.y - height / 2) / height }
      : { x: 0, y: 0 }
    springStep(lean.x, target.x * 0.6, dt, 30, 9)
    springStep(lean.y, target.y * 0.5, dt, 30, 9)
    springStep(squeeze, pressed ? 0.86 : 1, dt, 260, 12)
    spin *= Math.exp(-dt * 1.2)
    draw(now, dt)
    frame = requestAnimationFrame(tick)
  }

  // Presses on the card (or anything interactive) belong to the form.
  const onBackground = (e: PointerEvent) => !(e.target as Element | null)?.closest?.('.auth-card, a, button, input, textarea, select, iframe')

  const onMove = (e: PointerEvent) => {
    const rect = el.getBoundingClientRect()
    pointer = { x: e.clientX - rect.left, y: e.clientY - rect.top }
    if (pressed && lastDrag) {
      const dtMs = Math.max(1, e.timeStamp - lastDrag.t)
      dragVelocity = (e.clientX - lastDrag.x) / dtMs // px/ms
      yaw += (e.clientX - lastDrag.x) * 0.006
      lastDrag = { x: e.clientX, t: e.timeStamp }
    }
  }
  const onLeave = () => { pointer = null }
  const onDown = (e: PointerEvent) => {
    if (!onBackground(e)) return
    pressed = true
    dragVelocity = 0
    lastDrag = { x: e.clientX, t: e.timeStamp }
  }
  const onUp = () => {
    if (!pressed) return
    pressed = false
    lastDrag = null
    // Throw: carry the drag on as spin; a plain click gives a small kick.
    spin += Math.abs(dragVelocity) > 0.05 ? Math.max(-6, Math.min(6, dragVelocity * 4)) : 0.8
    squeeze.velocity += 1.2
  }

  const observer = new ResizeObserver(resize)
  observer.observe(el)
  resize()

  if (!reduced) {
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    document.documentElement.addEventListener('pointerleave', onLeave)
    frame = requestAnimationFrame(tick)
  }

  cleanup = () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerdown', onDown)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
    document.documentElement.removeEventListener('pointerleave', onLeave)
  }
})

onBeforeUnmount(() => cleanup?.())
</script>
