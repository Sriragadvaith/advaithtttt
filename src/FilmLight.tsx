import { useEffect, useRef } from 'react'
import type { WebGLRenderer } from 'three'

const vertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`

const fragment = `
  varying vec2 vUv;
  uniform float elapsed;
  float hash(vec2 k) {
    return fract(sin(dot(k, vec2(127.1, 311.7))) * 43758.5453123);
  }
  void main() {
    vec2 uv = vUv;
    float grain = hash(floor(gl_FragCoord.xy) + floor(elapsed * 18.0));
    float position = 0.64 + sin(elapsed * 0.40) * 0.15;
    float ray = exp(-abs(uv.x + uv.y * 0.28 - position) * 7.0) * uv.y;
    float vignette = smoothstep(0.0, 0.38, uv.x) * (1.0 - smoothstep(0.70, 1.0, uv.x));
    float strength = (ray * 0.12 + grain * 0.075) * vignette;
    gl_FragColor = vec4(0.87, 0.90, 0.94, strength);
  }
`

export default function FilmLight() {
  const surface = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = surface.current
    if (!canvas) return
    let inside = false
    let removed = false
    let loading = false
    let frame = 0
    let lastFrame = 0
    let renderer: WebGLRenderer | undefined
    let renderFrame: ((now: number) => void) | undefined
    let dispose: (() => void) | undefined

    const resize = () => {
      if (renderer) renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    }

    const begin = async () => {
      if (loading || renderer) return
      loading = true
      const context = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' })
      if (!context) return
      const { WebGLRenderer, Scene, Camera, PlaneGeometry, ShaderMaterial, Mesh } = await import('three')
      if (removed || context.isContextLost()) return
      renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: false })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1))
      const scene = new Scene()
      const camera = new Camera()
      const geometry = new PlaneGeometry(2, 2)
      const uniforms = { elapsed: { value: 0 } }
      const material = new ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthTest: false })
      scene.add(new Mesh(geometry, material))
      renderer.setClearColor(0, 0)
      resize()
      renderFrame = (now: number) => {
        if (now - lastFrame < 34) return
        lastFrame = now
        uniforms.elapsed.value = now / 1000
        renderer?.render(scene, camera)
      }
      dispose = () => { material.dispose(); geometry.dispose(); renderer?.dispose() }
    }

    const tick = (now: number) => {
      frame = 0
      if (!inside || document.hidden || removed) return
      renderFrame?.(now)
      frame = requestAnimationFrame(tick)
    }
    const start = () => { if (inside && !document.hidden && !frame) frame = requestAnimationFrame(tick) }
    const stop = () => { cancelAnimationFrame(frame); frame = 0 }
    const visibility = () => { if (document.hidden) stop(); else start() }
    const observer = new IntersectionObserver(([entry]) => {
      inside = entry.isIntersecting
      if (inside) void begin().then(() => { if (renderFrame && !removed) start() }).catch(() => {})
      else stop()
    })
    const size = new ResizeObserver(resize)
    observer.observe(canvas)
    size.observe(canvas)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      removed = true
      observer.disconnect()
      size.disconnect()
      document.removeEventListener('visibilitychange', visibility)
      stop()
      dispose?.()
    }
  }, [])

  return <canvas ref={surface} className="reveal__light" aria-hidden="true" />
}
