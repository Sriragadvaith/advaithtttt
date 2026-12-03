import { useEffect, useRef, useState } from 'react'
import AsciiCanvas from './AsciiCanvas'
import InterfaceMotion from './InterfaceMotion'
import Film from './Film'
import FilmLight from './FilmLight'
import { chapters, media, profile } from './content'

const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:+=#%'

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}

function Scramble({ children }: { children: string }) {
  return <span data-scramble><span aria-hidden="true" data-scramble-text>{children}</span><span className="sr-only">{children}</span></span>
}

function Intro({ done }: { done: () => void }) {
  const [progress, setProgress] = useState(0)
  const [label, setLabel] = useState('#######')
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    let frame = 0
    let ending = 0
    let finish = 0
    let ready = false
    let lastStep = -1
    const start = performance.now()
    const portrait = new Image()
    portrait.onload = portrait.onerror = () => { ready = true }
    portrait.src = media.portrait
    const tick = (now: number) => {
      const seconds = (now - start) / 1000
      const amount = Math.min(ready || seconds > 2 ? 100 : 92, Math.floor(seconds / 1.37 * 100))
      setProgress(amount)
      const step = Math.floor(seconds * 22)
      if (step !== lastStep) {
        lastStep = step
        setLabel([...'ADVAITH'].map((letter, index) =>
          amount >= 30 + index * 10 ? letter : letters[(step * 3 + index * 11) % letters.length],
        ).join(''))
      }
      if (amount < 100) frame = requestAnimationFrame(tick)
      else {
        ending = window.setTimeout(() => setLeaving(true), 160)
        finish = window.setTimeout(done, 720)
      }
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(ending)
      clearTimeout(finish)
      portrait.onload = portrait.onerror = null
    }
  }, [done])

  return (
    <div className={`intro${leaving ? ' intro--leaving' : ''}`} role="dialog" aria-label="Loading the film" aria-modal="true" data-lenis-prevent>
      <div className="intro__top mono" aria-hidden="true"><span>ADVAITH / THE EVOLUTION</span><span>LOADING FILM</span></div>
      <AsciiCanvas image={media.portrait} assembled className="intro__image" variant="portrait" fit="cover" />
      <div className="intro__center" aria-hidden="true"><p className="intro__word" data-word={label}>{label}</p><p className="intro__count mono">{String(progress).padStart(2, '0')}%</p></div>
      <div className="intro__rail"><span style={{ transform: `scaleX(${progress / 100})` }} /></div>
      <button className="intro__skip mono" onClick={done}>SKIP INTRO</button>
    </div>
  )
}

function ChapterStrip() {
  return (
    <div className="chapter-strip" aria-label="Film chapters">
      <a className="chapter-strip__guide mono" href="#beginning">
        <span className="chapter-strip__scroll" aria-hidden="true" /><span>SCROLL TO<br />PLAY THE FILM</span>
      </a>
      {chapters.map(chapter => (
        <a className="chapter-strip__item" href={`#${chapter.id}`} key={chapter.id} data-chapter-link>
          <img src={chapter.still} alt="" />
          <span className="chapter-strip__text"><span className="mono">{chapter.number} <i /> {chapter.time}</span><strong>{chapter.title}</strong></span>
        </a>
      ))}
    </div>
  )
}

function Hero({ assembled, reduced }: { assembled: boolean; reduced: boolean }) {
  const [source, setSource] = useState(false)
  return (
    <section className={`hero${source ? ' hero--source' : ''}`} id="top" aria-labelledby="hero-title">
      <div className="hero__stage">
        <div className="hero__image" id="hero-image">
          <div className="hero__portrait">
            <img className="hero__photo" src={media.portrait} alt="Advaith flexing in a mirror at the midpoint of the transformation film" fetchPriority="high" />
            <AsciiCanvas image={media.portrait} visible={!source} assembled={assembled} reducedMotion={reduced} variant="portrait" fit="contain" className="hero__ascii" />
          </div>
          <div className="hero__exposure" aria-hidden="true" />
          <div className="hero__division" aria-hidden="true"><i /></div>
          <div className="hero__monitor mono"><i /> {source ? 'SOURCE FRAME' : 'ASCII RENDER'}</div>
          <div className="hero__time mono" aria-hidden="true">00:10.4</div>
          <span className="corner corner--tl" aria-hidden="true" /><span className="corner corner--tr" aria-hidden="true" />
          <span className="corner corner--bl" aria-hidden="true" /><span className="corner corner--br" aria-hidden="true" />
        </div>
        <div className="hero__body">
          <p className="hero__series mono"><span /> THE EVOLUTION</p>
          <h1 className="hero__title" id="hero-title">ADVAITH<span aria-hidden="true">.</span></h1>
          <p className="hero__tagline">BUILT. NOT BORN.</p>
          <p className="hero__subtitle mono">DISCIPLINE. DEDICATION. TRANSFORMATION.</p>
          <a className="primary-action mono" href="#evolution" data-magnetic><span className="play-icon" aria-hidden="true" /><Scramble>EXPLORE THE FILM</Scramble></a>
        </div>
        <div className="hero__controls mono" role="group" aria-label="Portrait display">
          <button type="button" aria-pressed={!source} onClick={() => setSource(false)} aria-controls="hero-image">ASCII</button>
          <button type="button" aria-pressed={source} onClick={() => setSource(true)} aria-controls="hero-image">SOURCE</button>
        </div>
      </div>
      <ChapterStrip />
    </section>
  )
}

function Beginning({ reduced }: { reduced: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  const pausedByUser = useRef(false)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    const node = video.current
    if (!node || reduced) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) node.pause()
      else if (!pausedByUser.current) void node.play().catch(() => {})
    }, { threshold: 0.34 })
    observer.observe(node)
    return () => { observer.disconnect(); node.pause() }
  }, [reduced])

  return (
    <section className="beginning section-shell" id="beginning" aria-labelledby="beginning-title">
      <div className="section-line mono"><span><i /> CHAPTER 01</span><span>00:00 — 00:07</span></div>
      <div className="beginning__grid">
        <div className="beginning__copy">
          <h2 className="display" id="beginning-title">THE<br />BEGINNING<span>.</span></h2>
          <p>The film opens before the transformation. It’s a quiet moment in the stands, held long enough to take in.</p>
          <a className="line-action mono" href="#evolution" data-magnetic><Scramble>CONTINUE TO THE EVOLUTION</Scramble></a>
        </div>
        <figure className="beginning__figure">
          <div className="beginning__media">
            <video ref={video} src={media.original} poster={media.beginning} muted playsInline preload="none"
              onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
              onTimeUpdate={({ currentTarget }) => { if (currentTarget.currentTime >= 7.45) currentTarget.currentTime = 0.37 }}>
              Original footage of Advaith before the transformation.
            </video>
            <span className="corner corner--tl" aria-hidden="true" /><span className="corner corner--br" aria-hidden="true" />
            <button className="beginning__play mono" type="button" onClick={() => {
              const node = video.current
              if (!node) return
              pausedByUser.current = !node.paused
              if (node.paused) void node.play().catch(() => {})
              else node.pause()
            }}>{playing ? 'PAUSE CLIP' : 'PLAY CLIP'}</button>
          </div>
          <figcaption className="mono"><span>ORIGINAL FOOTAGE</span><span>THE BEGINNING</span></figcaption>
        </figure>
      </div>
    </section>
  )
}

function Reveal({ reduced }: { reduced: boolean }) {
  return (
    <section className="reveal" id="reveal" aria-labelledby="reveal-title">
      <img src={media.revealCrop} className="reveal__image" alt="Advaith’s back pose in the final shot" loading="lazy" />
      <div className="reveal__shade" aria-hidden="true" />
      {!reduced && <FilmLight />}
      <div className="reveal__inner section-shell">
        <div className="section-line mono"><span><i /> CHAPTER 03 / THE REVEAL</span><span>00:11 — 00:14</span></div>
        <h2 className="display reveal__title" id="reveal-title">BUILT.<br /><em>NOT BORN<span>.</span></em></h2>
        <p className="mono">DISCIPLINE. DEDICATION. TRANSFORMATION.</p>
      </div>
    </section>
  )
}

function About() {
  return (
    <section className="about" id="about" aria-labelledby="about-title">
      <div className="section-shell">
        <div className="section-line mono"><span><i /> BEHIND THE FILM</span><span>ABOUT ADVAITH</span></div>
        <div className="about__grid">
          <figure className="about__figure">
            <img src={media.about} alt="Advaith in the mirror during the transformation film" loading="lazy" />
            <figcaption className="mono">ADVAITH / THE EVOLUTION</figcaption>
          </figure>
          <div className="about__copy">
            <h2 className="display" id="about-title">I’M<br />ADVAITH<span>.</span></h2>
            <p>{profile.introduction}</p>
            <a className="line-action mono" href="#contact" data-magnetic><Scramble>GET IN TOUCH</Scramble></a>
          </div>
        </div>
      </div>
    </section>
  )
}

function Contact() {
  return (
    <footer className="contact section-shell" id="contact">
      <div className="section-line mono"><span><i /> CONTACT</span><a href="#top">BACK TO TOP</a></div>
      <div className="contact__grid">
        <h2 className="display">LET’S<br />TALK<span>.</span></h2>
        <ul>
          {profile.contact.map(({ label, url, detail }) => (
            <li key={label}>
              {url ? <a href={url} data-magnetic><span>{label}</span>{detail && <span className="mono contact__detail">{detail}</span>}</a>
                : <div><span>{label}</span><span className="mono">TO BE ADDED</span></div>}
            </li>
          ))}
        </ul>
      </div>
      <div className="contact__end mono"><span>ADVAITH / THE EVOLUTION</span><span>BUILT. NOT BORN.</span></div>
    </footer>
  )
}

const startedFromChapter = Boolean(window.location.hash)
const seenIntro = () => {
  try { return sessionStorage.getItem('advaith-intro') === 'played' } catch { return false }
}

export default function App() {
  const reduced = useReducedMotion()
  const [ready, setReady] = useState(() => reduced || startedFromChapter || seenIntro())
  const finishIntro = useRef(() => {
    try { sessionStorage.setItem('advaith-intro', 'played') } catch { /* Storage can be unavailable. */ }
    setReady(true)
  }).current

  useEffect(() => {
    if (!ready && reduced) finishIntro()
  }, [ready, reduced, finishIntro])

  return (
    <>
      <div inert={!ready && !reduced}>
      <a className="skip-link mono" href="#main-content">SKIP TO CONTENT</a>
      <header className="site-header" aria-label="Site header">
        <a className="wordmark" href="#top" aria-label="Advaith home">ADVAITH<span>.</span></a>
        <nav className="site-nav mono" aria-label="Main navigation">
          <a className="site-nav__film" href="#evolution" data-chapter-link><Scramble>THE FILM</Scramble></a>
          <a href="#about" data-chapter-link><Scramble>ABOUT</Scramble></a>
          <a href="#contact" data-chapter-link><Scramble>CONTACT</Scramble></a>
        </nav>
        <a href="#evolution" className="header-action mono" data-magnetic><span aria-hidden="true" /><Scramble>VIEW FILM</Scramble></a>
      </header>
      <div className="site-progress" aria-hidden="true"><i /></div>
      <main id="main-content" tabIndex={-1}>
        <Hero assembled={ready} reduced={reduced} />
        <Beginning reduced={reduced} />
        <Film reduced={reduced} />
        <Reveal reduced={reduced} />
        <About />
      </main>
      <Contact />
      </div>
      {!ready && !reduced && <Intro done={finishIntro} />}
      <InterfaceMotion />
    </>
  )
}
