import {useCallback, useEffect, useRef, useState} from 'react'
import {cuesForEvent, selectMusic, type AudioEvent, type Cue} from './events'
import {cueFiles, tracks, type MusicTrack} from './catalog'
import type {MissionStatus} from '../../../../packages/engine/missions/types'

const url = (file:string) => `${import.meta.env.BASE_URL}audio/${file}`

class GameAudio {
  private enabled = false
  private volume = 0.5
  private music:HTMLAudioElement | null = null
  private track:MusicTrack | null = null
  private trackIndices = new Map<MusicTrack, number>()
  private cueIndices = new Map<Cue, number>()
  private fade:ReturnType<typeof setInterval> | null = null
  private fading:HTMLAudioElement | null = null
  private voices = new Set<HTMLAudioElement>()
  private hidden = false

  constructor(private readonly onError:(message:string) => void) {}

  setVolume(volume:number) {
    this.volume = volume
    if (this.music) this.music.volume = volume * 0.3
    for (const voice of this.voices) voice.volume = volume * 0.65
  }

  setEnabled(enabled:boolean) {
    this.enabled = enabled
    if (!enabled) {
      this.stopFade()
      this.music?.pause()
      for (const voice of this.voices) voice.pause()
      this.voices.clear()
    } else if (!this.hidden) {
      this.resumeMusic()
    }
  }

  setHidden(hidden:boolean) {
    this.hidden = hidden
    if (hidden) {
      this.stopFade()
      this.music?.pause()
      for (const voice of this.voices) voice.pause()
      this.voices.clear()
    } else if (this.enabled) {
      this.resumeMusic()
    }
  }

  setMusic(track:MusicTrack) {
    if (this.track === track) return
    this.track = track
    this.nextMusic(track)
  }

  private nextMusic(track:MusicTrack) {
    const playlist = tracks[track]
    const index = this.trackIndices.get(track) ?? 0
    const filename = playlist[index % playlist.length]
    this.trackIndices.set(track, index + 1)
    this.stopFade()
    const previous = this.music
    const next = new Audio(url(filename))
    if (track !== 'victory' && track !== 'defeat') {
      next.addEventListener('ended', () => {
        if (this.music === next && this.track === track && this.enabled && !this.hidden) {
          this.nextMusic(track)
        }
      }, {once:true})
    }
    next.volume = 0
    this.music = next
    if (!this.enabled || this.hidden) {
      previous?.pause()
      next.volume = this.volume * 0.3
      return
    }
    this.play(next)
    this.fading = previous
    let step = 0
    const previousVolume = previous?.volume ?? 0
    this.fade = setInterval(() => {
      step++
      next.volume = this.volume * 0.3 * step / 10
      if (previous) previous.volume = previousVolume * (1 - step / 10)
      if (step === 10) {
        this.stopFade()
      }
    }, 100)
  }

  private resumeMusic() {
    if (!this.music || !this.track) return
    if (this.music.ended && this.track !== 'victory' && this.track !== 'defeat') {
      this.nextMusic(this.track)
    } else if (!this.music.ended) {
      this.play(this.music)
    }
  }

  emit(event:AudioEvent) {
    if (!this.enabled || this.hidden) return
    for (const cue of cuesForEvent(event)) {
      if (this.voices.size >= 8) break
      const options = cueFiles[cue]
      const index = this.cueIndices.get(cue) ?? 0
      this.cueIndices.set(cue, index + 1)
      const voice = new Audio(url(options[index % options.length]))
      voice.volume = this.volume * 0.65
      this.voices.add(voice)
      voice.addEventListener('ended', () => this.voices.delete(voice), {once:true})
      voice.addEventListener('error', () => this.voices.delete(voice), {once:true})
      this.play(voice)
    }
  }

  private play(audio:HTMLAudioElement) {
    void audio.play().catch(error => {
      this.voices.delete(audio)
      if (error instanceof DOMException && error.name === 'AbortError') return
      this.onError(`Não foi possível reproduzir o áudio: ${String(error)}`)
    })
  }

  private stopFade() {
    if (this.fade) clearInterval(this.fade)
    this.fade = null
    this.fading?.pause()
    this.fading = null
    if (this.music) this.music.volume = this.volume * 0.3
  }

  dispose() {
    this.stopFade()
    this.music?.pause()
    for (const voice of this.voices) voice.pause()
    this.voices.clear()
  }
}

export function useGameAudio(status:MissionStatus, enemies:number, critical:boolean) {
  const player = useRef<GameAudio | null>(null)
  const [enabled, setEnabled] = useState(false)
  const [volume, setVolume] = useState(0.5)
  const [error, setError] = useState('')
  const [combat, setCombat] = useState(false)
  const combatTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const music = selectMusic(status, enemies, critical)

  useEffect(() => {
    const audio = new GameAudio(setError)
    player.current = audio
    const visibility = () => audio.setHidden(document.hidden)
    visibility()
    document.addEventListener('visibilitychange', visibility)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      if (combatTimer.current) clearTimeout(combatTimer.current)
      audio.dispose()
      player.current = null
    }
  }, [])

  useEffect(() => {
    player.current?.setMusic(status === 'in_progress' && combat ? 'combat' : music)
  }, [status, combat, music])

  const toggle = useCallback(() => {
    const next = !enabled
    setError('')
    player.current?.setEnabled(next)
    setEnabled(next)
  }, [enabled])

  const changeVolume = useCallback((value:number) => {
    setVolume(value)
    player.current?.setVolume(value)
  }, [])

  const emit = useCallback((event:AudioEvent) => {
    player.current?.emit(event)
    if (event.type === 'attack' || (event.type === 'horde' && event.enemies.length > 0)) {
      setCombat(true)
      if (combatTimer.current) clearTimeout(combatTimer.current)
      combatTimer.current = setTimeout(() => setCombat(false), 8000)
    }
  }, [])

  return {enabled, volume, error, toggle, changeVolume, emit}
}
