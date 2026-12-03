import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import AsciiCanvas from './AsciiCanvas'
import { media } from './content'

gsap.registerPlugin(ScrollTrigger)

const beats = [
  { title: 'The Beginning', lines: ['THE', 'BEGINNING'], start: 0.35, end: 7.7667, scrollEnd: 0.36, still: media.beginning },
  { title: 'The Evolution', lines: ['THE', 'EVOLUTION'], start: 7.7667, end: 11.6667, scrollEnd: 0.74, still: media.evolution },
  { title: 'The Reveal', lines: ['BUILT.', 'NOT BORN.'], start: 11.6667, end: 13.86, scrollEnd: 1, still: media.reveal },
] as const

function filmPosition(progress: number) {
  const index = Math.max(0, beats.findIndex(beat => progress <= beat.scrollEnd))
  const beat = beats[index]
  const previous = index ? beats[index - 1].scrollEnd : 0
  return beat.start + (beat.end - beat.start) * ((progress - previous) / (beat.scrollEnd - previous))
}

function beatIndex(time: number) {
  if (time >= beats[2].start) return 2
  if (time >= beats[1].start) return 1
  return 0
}

function timestamp(time: number) {
  const frames = Math.floor(time * 30 + 0.001)
  return '00:' + String(Math.floor(frames / 30)).padStart(2, '0') + ':' + String(frames % 30).padStart(2, '0')
}

export default function Film({ reduced }: { reduced: boolean }) {
  const region = useRef<HTMLElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const timecode = useRef<HTMLSpanElement>(null)
  const progressBar = useRef<HTMLDivElement>(null)
  const manual = useRef(false)
  const scrollProgress = useRef(0)
  const target = useRef(0.35)
  const [phase, setPhase] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [sound, setSound] = useState(false)
  const [mode, setMode] = useState<'auto' | 'source' | 'ascii'>('auto')
  const [failed, setFailed] = useState(false)
  const [source, setSource] = useState(media.scrub)
  const ascii = !reduced && !failed && (mode === 'ascii' || (mode === 'auto' && phase === 1))
  const active = beats[phase]

  useEffect(() => {
    const section = region.current
    const node = video.current
    if (!section || !node) return
    let seekFrame = 0

    const present = (time: number) => {
      if (timecode.current) timecode.current.textContent = timestamp(time)
      if (progressBar.current) progressBar.current.style.setProperty('--film-progress', String(time / 14.31))
      setPhase(beatIndex(time))
    }

    const seek = () => {
      if (manual.current || node.seeking || node.readyState < 1) return
      const next = Math.min(target.current, node.duration - 0.04)
      if (Math.abs(node.currentTime - next) > 0.022) node.currentTime = next
    }

    const schedule = () => {
      cancelAnimationFrame(seekFrame)
      seekFrame = requestAnimationFrame(seek)
    }

    const onFrame = () => {
      if (manual.current || reduced) present(node.currentTime)
      schedule()
    }
    const onTime = () => {
      if (manual.current || reduced) present(node.currentTime)
    }

    node.addEventListener('loadedmetadata', schedule)
    node.addEventListener('seeked', onFrame)
    node.addEventListener('timeupdate', onTime)
    const trigger = !reduced && ScrollTrigger.create({
      trigger: section,
      start: 'top top',
      end: 'bottom bottom',
      invalidateOnRefresh: true,
      onUpdate: ({ progress }) => {
        const previous = scrollProgress.current
        scrollProgress.current = progress
        if (manual.current && Math.abs(previous - progress) > 0.002) {
          manual.current = false
          node.pause()
        }
        if (manual.current) return
        target.current = filmPosition(progress)
        present(target.current)
        schedule()
      },
    })
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) node.preload = 'auto'
      else if (manual.current) { manual.current = false; node.pause() }
    }, { rootMargin: '320px 0px' })
    observer.observe(section)
    if (!reduced) schedule()
    return () => {
      observer.disconnect()
      if (trigger) trigger.kill()
      cancelAnimationFrame(seekFrame)
      node.removeEventListener('loadedmetadata', schedule)
      node.removeEventListener('seeked', onFrame)
      node.removeEventListener('timeupdate', onTime)
    }
  }, [reduced, source])

  const togglePlayback = async () => {
    const node = video.current
    if (!node) return
    if (!node.paused) {
      node.pause()
      return
    }
    manual.current = true
    if (node.ended || node.currentTime > 13.9) node.currentTime = 0
    try { await node.play() } catch { manual.current = false }
  }

  return (
    <section className={`film${reduced ? ' film--reduced' : ''}`} ref={region} id="evolution" aria-labelledby="film-title">
      <div className="film__stage">
        <div className="film__shell section-shell">
          <div className="section-line mono"><span><i /> CHAPTER 02 / THE EVOLUTION</span><span>{reduced ? 'PLAY THE FILM' : 'SCROLL TO SCRUB'}</span></div>
          <div className="film__body">
            <div className="film__copy">
              <p className="mono film__eyebrow"><i /> {active.title}</p>
              <h2 className="display film__title" id="film-title" aria-label="The Evolution">
                <span key={phase} aria-hidden="true">{active.lines.map(line => <span key={line}>{line}</span>)}</span>
              </h2>
              <div className="film__beats mono" aria-label="Scenes in the film">
                {beats.map((beat, index) => <span key={beat.title} className={index === phase ? 'is-current' : ''}>{beat.title}</span>)}
              </div>
            </div>
            <div className={`film__screen${ascii ? ' film__screen--ascii' : ''}`}>
              {failed ? <img src={active.still} alt={active.title} /> : <video ref={video} src={source} poster={media.beginning}
                muted={!sound} playsInline preload="metadata" aria-label="Advaith’s transformation film"
                onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
                onEnded={() => { manual.current = false; setPlaying(false) }}
                onError={() => {
                  if (source === media.scrub) setSource(media.original)
                  else setFailed(true)
                }}>
                Advaith’s transformation film.
              </video>}
              {!reduced && <AsciiCanvas videoRef={video} image={active.still} visible={ascii} fit="contain" variant="demux" className="film__ascii" />}
              <span className="corner corner--tl" aria-hidden="true" /><span className="corner corner--tr" aria-hidden="true" />
              <span className="corner corner--bl" aria-hidden="true" /><span className="corner corner--br" aria-hidden="true" />
            </div>
            <div className="film__side mono" aria-hidden="true"><span>PORTRAIT STUDY</span><i /><span>30 FPS</span></div>
          </div>
          <div className="film__console mono">
            <div className="film__track" ref={progressBar}><span ref={timecode}>00:00:10</span><i /><span>00:14:09</span></div>
            <div className="film__buttons">
              {!failed && <button onClick={() => void togglePlayback()} type="button"><span className="film__button-icon" aria-hidden="true">{playing ? 'Ⅱ' : '▶'}</span>{playing ? 'PAUSE' : 'PLAY FILM'}</button>}
              {!reduced && !failed && <button type="button" aria-pressed={ascii} onClick={() => setMode(ascii ? 'source' : 'ascii')}>{ascii ? 'VIEW SOURCE' : 'VIEW ASCII'}</button>}
              {!failed && <button type="button" aria-pressed={sound} onClick={() => setSound(!sound)}>SOUND {sound ? 'ON' : 'OFF'}</button>}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
