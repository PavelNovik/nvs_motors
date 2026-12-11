import { useEffect, useRef, useState } from 'react'
import { img } from '../config.js'

const VIDEO = '/video/exploded.mp4'

// Фиксированный фон. Видео «разборки» авто управляется прокруткой: позиция скролла по странице
// → время в ролике (0 … конец), со сглаживанием, — эффект параллакса/scroll-scrub.
// Пока видео грузится (или при prefers-reduced-motion / Save-Data) виден статичный кадр-картинка.
export default function Backdrop() {
  const videoRef = useRef(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const video = videoRef.current
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const saveData = navigator.connection?.saveData
    if (!video || reduced || saveData) return

    let cancelled = false
    let objectUrl = ''
    let raf = 0
    let current = 0
    let target = 0

    // Прогресс прокрутки 0…1 → целевое время ролика
    const measure = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
      target = p * Math.max(0, video.duration - 0.05)
    }

    // Плавно догоняем цель; новую перемотку ставим, только когда прошлая закончилась
    const tick = () => {
      raf = 0
      if (!video.duration) return
      const diff = target - current
      current = Math.abs(diff) < 0.004 ? target : current + diff * 0.14
      if (!video.seeking && Math.abs(video.currentTime - current) > 1 / 60) video.currentTime = current
      if (current !== target || video.seeking) raf = requestAnimationFrame(tick)
    }

    const onScroll = () => {
      measure()
      if (!raf) raf = requestAnimationFrame(tick)
    }

    // Видео целиком в память (blob) — перемотка без сетевых range-запросов, заметно плавнее
    fetch(VIDEO)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status))))
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        video.src = objectUrl
        video.load()
      })
      .catch(() => {})

    const onLoaded = () => {
      if (cancelled) return
      measure()
      current = target
      video.currentTime = current
      setReady(true)
      window.addEventListener('scroll', onScroll, { passive: true })
      window.addEventListener('resize', onScroll)
    }
    video.addEventListener('loadeddata', onLoaded, { once: true })

    // iOS Safari отдаёт кадры при перемотке только после первого play() — «будим» видео первым касанием
    const unlock = () => video.play().then(() => video.pause()).catch(() => {})
    window.addEventListener('touchstart', unlock, { once: true, passive: true })

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      window.removeEventListener('touchstart', unlock)
      video.removeEventListener('loadeddata', onLoaded)
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [])

  return (
    <div className={`backdrop${ready ? ' has-video' : ''}`} aria-hidden="true">
      <picture>
        <source
          media="(max-width: 760px) and (orientation: portrait)"
          srcSet={`${img('bg-mobile', 'sm')} 550w, ${img('bg-mobile')} 1100w`}
          sizes="100vw"
        />
        <img
          className="backdrop__img"
          src={img('bg-desktop', 'sm')}
          srcSet={`${img('bg-desktop', 'sm')} 1200w, ${img('bg-desktop')} 2400w`}
          sizes="100vw"
          alt=""
          fetchPriority="high"
          decoding="async"
        />
      </picture>
      <video ref={videoRef} className="backdrop__video" muted playsInline preload="auto" disablePictureInPicture tabIndex={-1} />
      <div className="backdrop__shade" />
      <div className="backdrop__grid" />
    </div>
  )
}
