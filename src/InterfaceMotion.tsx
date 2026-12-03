import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

gsap.registerPlugin(ScrollTrigger)

const scrambleGlyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/#*+'
const interactiveSelector = 'a[href], button:not(:disabled), [role="button"], [data-cursor]'

function byHash(hash: string) {
  if (!hash.startsWith('#')) return null
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)))
  } catch {
    return null
  }
}

function focusSection(section: HTMLElement) {
  if (!section.hasAttribute('tabindex')) {
    section.tabIndex = -1
    section.addEventListener('blur', () => section.removeAttribute('tabindex'), { once: true })
  }
  section.focus({ preventScroll: true })
}

export default function InterfaceMotion() {
  const cursorRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = document.documentElement
    const cursor = cursorRef.current
    if (!cursor) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finePointer = window.matchMedia('(any-hover: hover) and (any-pointer: fine)')
    const links = [...document.querySelectorAll<HTMLAnchorElement>('a[data-chapter-link]')]
      .flatMap((link) => {
        const section = byHash(link.hash)
        return section ? [{ link, section }] : []
      })
    const sections = [...new Set(links.map(({ section }) => section))].sort((first, second) =>
      first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    )
    let lenis: Lenis | undefined
    let activeSection: HTMLElement | undefined
    let queuedScroll = 0
    let magnetic: HTMLElement | null = null
    let magneticBounds: DOMRect | null = null
    const moveX = gsap.quickTo(cursor, 'x', { duration: 0.17, ease: 'power3.out' })
    const moveY = gsap.quickTo(cursor, 'y', { duration: 0.17, ease: 'power3.out' })
    const magnets = new Map<HTMLElement, { x: typeof moveX; y: typeof moveY; transform: string }>()
    const scrambling = new Map<HTMLElement, { frame: number; original: string }>()

    function updateProgress() {
      queuedScroll = 0
      const scrollable = Math.max(1, root.scrollHeight - root.clientHeight)
      const progress = Math.max(0, Math.min(1, window.scrollY / scrollable))
      root.style.setProperty('--page-progress', progress.toFixed(5))

      const readingLine = window.innerHeight * 0.4
      let current: HTMLElement | undefined
      let nearest = -Infinity
      for (const section of sections) {
        const top = section.getBoundingClientRect().top
        if (top <= readingLine && top > nearest) {
          current = section
          nearest = top
        }
      }
      if (progress > 0.998) current = sections.at(-1)
      if (current === activeSection) return
      activeSection = current
      for (const { link, section } of links) {
        const active = section === current
        link.classList.toggle('is-active', active)
        if (active) link.setAttribute('aria-current', 'location')
        else link.removeAttribute('aria-current')
      }
    }

    function requestProgress() {
      if (!queuedScroll) queuedScroll = requestAnimationFrame(updateProgress)
    }

    function tick(time: number) {
      lenis?.raf(time * 1000)
    }

    function configureScroll() {
      gsap.ticker.remove(tick)
      lenis?.destroy()
      lenis = undefined
      if (!reduced.matches) {
        lenis = new Lenis({ lerp: 0.12, syncTouch: false, anchors: false })
        lenis.on('scroll', () => ScrollTrigger.update())
        gsap.ticker.add(tick)
      }
      requestProgress()
    }

    function followAnchor(event: MouseEvent) {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (!(event.target instanceof Element)) return
      const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]')
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return
      const section = byHash(link.hash)
      if (!section) return

      event.preventDefault()
      if (window.location.hash !== link.hash) history.pushState(null, '', link.hash)
      focusSection(section)
      if (lenis) lenis.scrollTo(section, { immediate: event.detail === 0 })
      else section.scrollIntoView({ block: 'start', behavior: 'instant' })
    }

    function resetMagnet() {
      const motion = magnetic && magnets.get(magnetic)
      if (motion) {
        motion.x(0)
        motion.y(0)
      }
      magnetic = null
      magneticBounds = null
    }

    function hideCursor() {
      cursor?.classList.remove('is-visible', 'is-interactive')
      root.classList.remove('has-custom-cursor')
      resetMagnet()
    }

    function movePointer(event: PointerEvent) {
      if (event.pointerType === 'touch') {
        if (cursor?.classList.contains('is-visible')) hideCursor()
        return
      }
      if (reduced.matches || !finePointer.matches) return
      const { clientX, clientY, target } = event
      if (!cursor?.classList.contains('is-visible')) {
        moveX(clientX, clientX)
        moveY(clientY, clientY)
        cursor?.classList.add('is-visible')
        root.classList.add('has-custom-cursor')
      } else {
        moveX(clientX)
        moveY(clientY)
      }
      if (!(target instanceof Element)) return
      cursor?.classList.toggle('is-interactive', Boolean(target.closest(interactiveSelector)))

      const nextMagnet = target.closest<HTMLElement>('[data-magnetic]')
      if (nextMagnet !== magnetic) {
        resetMagnet()
        magnetic = nextMagnet
        if (magnetic) {
          if (!magnets.has(magnetic)) {
            const settings = { duration: 0.36, ease: 'power3.out' }
            magnets.set(magnetic, {
              x: gsap.quickTo(magnetic, 'x', settings),
              y: gsap.quickTo(magnetic, 'y', settings),
              transform: magnetic.style.transform,
            })
          }
          magneticBounds = magnetic.getBoundingClientRect()
          const offsetX = Number(gsap.getProperty(magnetic, 'x')) || 0
          const offsetY = Number(gsap.getProperty(magnetic, 'y')) || 0
          magneticBounds.x -= offsetX
          magneticBounds.y -= offsetY
        }
      }
      if (!magnetic || !magneticBounds) return
      const x = (clientX - magneticBounds.x - magneticBounds.width / 2) * 0.22
      const y = (clientY - magneticBounds.y - magneticBounds.height / 2) * 0.22
      const motion = magnets.get(magnetic)
      motion?.x(x)
      motion?.y(y)
    }

    function restoreText() {
      for (const [text, { frame, original }] of scrambling) {
        cancelAnimationFrame(frame)
        text.textContent = original
      }
      scrambling.clear()
    }

    function scramble(event: FocusEvent | PointerEvent) {
      if (reduced.matches || !(event.target instanceof Element)) return
      if (event instanceof PointerEvent && (!finePointer.matches || event.pointerType === 'touch')) return
      const target = event.target.closest(`${interactiveSelector}, [data-scramble]`)
      if (!target || (event.relatedTarget instanceof Node && target.contains(event.relatedTarget))) return
      const text = target.querySelector<HTMLElement>('[data-scramble-text][aria-hidden="true"]')
      if (!text || scrambling.has(text) || !text.textContent) return

      const original = text.textContent
      const start = performance.now()
      let lastDraw = -Infinity
      const state = { frame: 0, original }
      const draw = (time: number) => {
        const progress = Math.min(1, (time - start) / 375)
        if (progress >= 1) {
          text.textContent = original
          scrambling.delete(text)
          return
        }
        if (time - lastDraw >= 36) {
          const resolved = Math.floor(progress * original.length)
          text.textContent = Array.from(original, (character, index) => {
            if (index < resolved || !/[\p{L}\p{N}]/u.test(character)) return character
            return scrambleGlyphs[Math.floor(Math.random() * scrambleGlyphs.length)]
          }).join('')
          lastDraw = time
        }
        state.frame = requestAnimationFrame(draw)
      }
      state.frame = requestAnimationFrame(draw)
      scrambling.set(text, state)
    }

    function changePreference() {
      configureScroll()
      hideCursor()
      restoreText()
    }

    configureScroll()
    const initialHash = byHash(location.hash)
    const initialScroll = requestAnimationFrame(() => {
      if (!initialHash || window.scrollY > 2) return
      if (lenis) lenis.scrollTo(initialHash, { immediate: true })
      else initialHash.scrollIntoView({ behavior: 'instant' })
    })

    window.addEventListener('scroll', requestProgress, { passive: true })
    window.addEventListener('resize', requestProgress)
    window.addEventListener('blur', hideCursor)
    root.addEventListener('pointerleave', hideCursor)
    document.addEventListener('click', followAnchor)
    document.addEventListener('pointermove', movePointer, { passive: true })
    document.addEventListener('pointerover', scramble, { passive: true })
    document.addEventListener('focusin', scramble)
    reduced.addEventListener('change', changePreference)
    finePointer.addEventListener('change', hideCursor)
    ScrollTrigger.addEventListener('refresh', requestProgress)

    return () => {
      gsap.ticker.remove(tick)
      lenis?.destroy()
      moveX.tween.kill()
      moveY.tween.kill()
      cancelAnimationFrame(initialScroll)
      cancelAnimationFrame(queuedScroll)
      hideCursor()
      restoreText()
      for (const [element, { x, y, transform }] of magnets) {
        x.tween.kill()
        y.tween.kill()
        element.style.transform = transform
      }
      for (const { link } of links) {
        link.classList.remove('is-active')
        link.removeAttribute('aria-current')
      }
      root.style.removeProperty('--page-progress')
      window.removeEventListener('scroll', requestProgress)
      window.removeEventListener('resize', requestProgress)
      window.removeEventListener('blur', hideCursor)
      root.removeEventListener('pointerleave', hideCursor)
      document.removeEventListener('click', followAnchor)
      document.removeEventListener('pointermove', movePointer)
      document.removeEventListener('pointerover', scramble)
      document.removeEventListener('focusin', scramble)
      reduced.removeEventListener('change', changePreference)
      finePointer.removeEventListener('change', hideCursor)
      ScrollTrigger.removeEventListener('refresh', requestProgress)
    }
  }, [])

  return <div className="custom-cursor" ref={cursorRef} aria-hidden="true" />
}
