import { useEffect, useRef, type RefObject } from 'react'

type AsciiCanvasProps = {
  image?: string
  videoRef?: RefObject<HTMLVideoElement | null>
  visible?: boolean
  assembled?: boolean
  className?: string
  reducedMotion?: boolean
  fit?: 'cover' | 'contain'
  positionY?: number
  variant?: 'portrait' | 'demux'
}

const glyphs = ['.:,', ':!-', '=+/', '+x?', '*XK', '0&%', '#@M']
const portraitTones = [
  'rgba(135, 154, 175, 0.30)',
  'rgba(148, 167, 187, 0.44)',
  'rgba(165, 184, 202, 0.60)',
  'rgba(185, 203, 220, 0.74)',
  'rgba(202, 219, 233, 0.87)',
  'rgba(225, 237, 247, 0.95)',
  'rgba(245, 250, 255, 1)',
]
const filmTones = [
  'rgba(140, 152, 165, 0.28)',
  'rgba(155, 168, 180, 0.42)',
  'rgba(172, 185, 197, 0.56)',
  'rgba(188, 201, 212, 0.69)',
  'rgba(207, 216, 225, 0.83)',
  'rgba(224, 231, 238, 0.93)',
  'rgba(247, 250, 255, 1)',
]
const characterVariants = 3
const assemblyDuration = 1050

function constrain(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value))
}

function smoothstep(min: number, max: number, value: number) {
  const fraction = constrain((value - min) / (max - min))
  return fraction * fraction * (3 - 2 * fraction)
}

function noise(index: number, seed: number) {
  const value = Math.sin(index * 12.9898 + seed * 78.233) * 43758.5453
  return value - Math.floor(value)
}

function percentile(histogram: Uint32Array, count: number, fraction: number) {
  let cumulative = 0
  for (let i = 0; i < histogram.length; i++) {
    cumulative += histogram[i]
    if (cumulative >= count * fraction) return i / (histogram.length - 1)
  }
  return 1
}

function makeAtlas(pitch: number, lineHeight: number, ratio: number, portrait: boolean) {
  const element = document.createElement('canvas')
  const tileWidth = Math.ceil(pitch * ratio)
  const tileHeight = Math.ceil(lineHeight * ratio)
  element.width = tileWidth * glyphs.length * characterVariants
  element.height = tileHeight
  const context = element.getContext('2d')
  if (!context) return null

  const tones = portrait ? portraitTones : filmTones
  context.font = `500 ${Math.round(lineHeight * ratio * 0.95)}px ui-monospace, "Courier New", monospace`
  context.textAlign = 'center'
  context.textBaseline = 'middle'

  for (const [level, group] of glyphs.entries()) {
    context.fillStyle = tones[level]
    for (let i = 0; i < characterVariants; i++) {
      const index = level * characterVariants + i
      context.fillText(group[i], tileWidth * (index + 0.5), tileHeight * 0.51)
    }
  }

  return { element, tileWidth, tileHeight }
}

type Grid = {
  width: number
  height: number
  columns: number
  rows: number
  pitch: number
  lineHeight: number
  cells: Int8Array
  entropy: Float32Array
  atlas: ReturnType<typeof makeAtlas>
  luminance: Float32Array
  sampled: boolean
}

function setGlyphs(grid: Grid, pixels: Uint8ClampedArray, portrait: boolean) {
  const { columns, rows, cells, entropy, luminance } = grid
  const histogram = new Uint32Array(32)
  let count = 0

  for (let i = 0; i < cells.length; i++) {
    const offset = i * 4
    if (pixels[offset + 3] < 24) {
      luminance[i] = 0
      continue
    }

    const value = (pixels[offset] * 0.2126 + pixels[offset + 1] * 0.7152 + pixels[offset + 2] * 0.0722) / 255
    luminance[i] = value
    histogram[Math.round(value * (histogram.length - 1))]++
    count++
  }

  const black = portrait ? constrain(percentile(histogram, count, 0.22) * 0.75, 0.065, 0.20) : 0.025
  const white = portrait ? constrain(percentile(histogram, count, 0.94), 0.53, 0.91) : 0.91

  for (let row = 0, i = 0; row < rows; row++) {
    const y = row / Math.max(rows - 1, 1)
    const vertical = smoothstep(0, 0.055, y) * (1 - smoothstep(0.89, 1, y))

    for (let column = 0; column < columns; column++, i++) {
      const x = column / Math.max(columns - 1, 1)
      const horizontal = smoothstep(0, 0.17, x) * (1 - smoothstep(0.83, 1, x))
      const edge = column + 1 < columns ? Math.abs(luminance[i] - luminance[i + 1]) : 0
      const signal = constrain((luminance[i] - black) / (white - black) + edge * 0.16)
      const vignette = portrait ? vertical * horizontal : 1
      const strength = Math.pow(signal, 0.87) * vignette
      const variation = Math.min(characterVariants - 1, Math.floor(entropy[i] * characterVariants))
      const level = Math.min(glyphs.length - 1, Math.floor(strength * glyphs.length))
      cells[i] = pixels[i * 4 + 3] >= 24 && strength > 0.105 ? level * characterVariants + variation : -1
    }
  }
}

export default function AsciiCanvas({
  image,
  videoRef,
  visible = true,
  assembled = true,
  className,
  reducedMotion = false,
  fit = 'cover',
  positionY = 0.5,
  variant = 'portrait',
}: AsciiCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const output = canvas?.getContext('2d', { alpha: true })
    if (!canvas || !output || !visible) return

    const sample = document.createElement('canvas')
    const sampleContext = sample.getContext('2d', { willReadFrequently: true })
    if (!sampleContext) return

    const portrait = variant === 'portrait'
    const video = videoRef?.current
    const still = image ? new Image() : null
    const constrained = window.matchMedia('(pointer: coarse)').matches || navigator.hardwareConcurrency <= 4
    const frameBudget = constrained ? 40 : 12
    const pointer = { x: 0, y: 0, target: 0, current: 0 }
    let grid: Grid | null = null
    let inView = false
    let dirty = true
    let frame = 0
    let videoFrame = 0
    let capturedVideo = false
    let lastPaint = -Infinity
    let assemblyStart = -1

    function schedule() {
      if (inView && !document.hidden && !frame) frame = requestAnimationFrame(paint)
    }

    function invalidate() {
      dirty = true
      schedule()
    }

    function resize() {
      const width = canvas!.clientWidth
      const height = canvas!.clientHeight
      if (!width || !height || (grid?.width === width && grid.height === height)) return

      const ratio = Math.min(window.devicePixelRatio || 1, constrained ? 1.4 : 1.75)
      const maxCells = constrained ? 4200 : 7800
      const maxColumns = constrained ? 80 : 124
      const pitch = Math.max(6.4, width / maxColumns, Math.sqrt(width * height / (maxCells * 1.32)))
      const lineHeight = pitch * 1.32
      const columns = Math.ceil(width / pitch)
      const rows = Math.ceil(height / lineHeight)
      const count = columns * rows
      const entropy = Float32Array.from({ length: count }, (_, index) => noise(index, 4))

      canvas!.width = Math.round(width * ratio)
      canvas!.height = Math.round(height * ratio)
      output!.setTransform(ratio, 0, 0, ratio, 0, 0)
      sample.width = columns
      sample.height = rows
      grid = {
        width, height, columns, rows, pitch, lineHeight, entropy,
        cells: new Int8Array(count).fill(-1),
        atlas: makeAtlas(pitch, lineHeight, ratio, portrait),
        luminance: new Float32Array(count),
        sampled: false,
      }
      invalidate()
    }

    function sampleSource(display: Grid) {
      let source: HTMLImageElement | HTMLVideoElement
      let sourceWidth: number
      let sourceHeight: number

      if (video && video.readyState >= 2 && !video.seeking) {
        source = video
        sourceWidth = video.videoWidth
        sourceHeight = video.videoHeight
        capturedVideo = true
      } else if (still?.complete && still.naturalWidth && !capturedVideo) {
        source = still
        sourceWidth = still.naturalWidth
        sourceHeight = still.naturalHeight
      } else {
        return false
      }

      if (!sourceWidth || !sourceHeight) return false

      const widthScale = display.width / sourceWidth
      const heightScale = display.height / sourceHeight
      const scale = fit === 'cover' ? Math.max(widthScale, heightScale) : Math.min(widthScale, heightScale)
      const width = sourceWidth * scale * display.columns / display.width
      const height = sourceHeight * scale * display.rows / display.height

      sampleContext!.clearRect(0, 0, display.columns, display.rows)
      sampleContext!.drawImage(source, (display.columns - width) / 2, (display.rows - height) * constrain(positionY), width, height)
      const pixels = sampleContext!.getImageData(0, 0, display.columns, display.rows).data
      setGlyphs(display, pixels, portrait)
      display.sampled = true
      return true
    }

    function paint(now: number) {
      frame = 0
      if (!inView || !grid?.atlas) return

      if (now - lastPaint < frameBudget) {
        schedule()
        return
      }

      if (dirty && sampleSource(grid)) dirty = false
      if (!grid.sampled) return

      if (assemblyStart === -1) assemblyStart = now
      lastPaint = now
      pointer.current += (pointer.target - pointer.current) * 0.27
      const active = pointer.current > 0.015
      const progress = reducedMotion || !portrait ? 1 : constrain((now - assemblyStart) / assemblyDuration)
      const settled = (assembled || reducedMotion) && progress >= 1
      const { atlas, cells, entropy, columns, rows, pitch, lineHeight, width, height } = grid
      const radius = Math.min(135, width * 0.26)
      const radiusSquared = radius * radius

      output!.clearRect(0, 0, width, height)

      for (let row = 0, i = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++, i++) {
          const cell = cells[i]
          if (cell < 0) continue

          const random = entropy[i]
          const arrival = settled ? 1 : smoothstep(random * 0.47, random * 0.47 + 0.53, assembled ? progress : 0)
          if (arrival < 0.08 && (random > 0.11 || cell < 9)) continue

          let x = column * pitch
          let y = row * lineHeight
          let glyph = cell

          if (!settled) {
            const scatter = (1 - arrival) ** 2
            x += (random - 0.5) * width * 0.55 * scatter
            y += (entropy[(i + 159) % cells.length] - 0.5) * height * 0.6 * scatter
            glyph = arrival < 0.65 ? cell % 6 : cell
          }

          if (active) {
            const dx = x + pitch * 0.5 - pointer.x
            const dy = y + lineHeight * 0.5 - pointer.y
            const distanceSquared = dx * dx + dy * dy
            if (distanceSquared < radiusSquared) {
              const force = (1 - distanceSquared / radiusSquared) ** 2 * pointer.current
              x += dx * force * 1.07 + (random - 0.5) * 22 * force
              y += dy * force * 1.07 + (random - 0.5) * 15 * force
              if (force > 0.32) glyph = glyph - glyph % 3 + (glyph + 1) % 3
            }
          }

          output!.drawImage(atlas.element, glyph * atlas.tileWidth, 0, atlas.tileWidth, atlas.tileHeight, x, y, pitch, lineHeight)
        }
      }

      if ((assembled && progress < 1) || Math.abs(pointer.target - pointer.current) > 0.012) schedule()
    }

    function requestVideoFrame() {
      if (!video?.requestVideoFrameCallback || videoFrame || !inView || document.hidden) return
      videoFrame = video.requestVideoFrameCallback(() => {
        videoFrame = 0
        invalidate()
        requestVideoFrame()
      })
    }

    function cancelVideoFrame() {
      if (!videoFrame) return
      video?.cancelVideoFrameCallback?.(videoFrame)
      videoFrame = 0
    }

    function updateActivity() {
      if (inView && !document.hidden) {
        invalidate()
        requestVideoFrame()
      } else {
        cancelVideoFrame()
        cancelAnimationFrame(frame)
        frame = 0
      }
    }

    function release() {
      pointer.target = 0
      schedule()
    }

    function move(event: PointerEvent) {
      if (!inView) return
      const bounds = canvas!.getBoundingClientRect()
      const x = (event.clientX - bounds.left) / bounds.width
      const y = (event.clientY - bounds.top) / bounds.height
      if (!grid || x < 0 || x > 1 || y < 0 || y > 1) {
        if (pointer.target) release()
        return
      }
      pointer.x = x * grid.width
      pointer.y = y * grid.height
      pointer.target = event.pointerType === 'touch' ? 0.8 : 1
      schedule()
    }

    if (still && image) {
      still.onload = invalidate
      still.src = image
    }

    const sizeObserver = new ResizeObserver(resize)
    sizeObserver.observe(canvas)
    const viewportObserver = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      updateActivity()
    })
    viewportObserver.observe(canvas)
    document.addEventListener('visibilitychange', updateActivity)

    const videoEvents = ['loadeddata', 'seeked', 'timeupdate']
    for (const event of videoEvents) video?.addEventListener(event, invalidate)

    if (!reducedMotion) {
      window.addEventListener('pointermove', move, { passive: true })
      window.addEventListener('pointerdown', move, { passive: true })
      window.addEventListener('pointerup', release, { passive: true })
      window.addEventListener('pointercancel', release, { passive: true })
      document.documentElement.addEventListener('pointerleave', release)
      window.addEventListener('blur', release)
    }

    resize()

    return () => {
      cancelAnimationFrame(frame)
      cancelVideoFrame()
      sizeObserver.disconnect()
      viewportObserver.disconnect()
      document.removeEventListener('visibilitychange', updateActivity)
      for (const event of videoEvents) video?.removeEventListener(event, invalidate)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', move)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      document.documentElement.removeEventListener('pointerleave', release)
      window.removeEventListener('blur', release)
      if (still) still.onload = null
    }
  }, [image, videoRef, visible, assembled, reducedMotion, fit, positionY, variant])

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />
}
