import {useCallback, useEffect, useRef, useState} from 'react'
import {cuePriority, cuesForEvent, selectMusic, type AudioEvent, type Cue} from './events.ts'
import {cueFiles, tracks, type MusicTrack} from './catalog.ts'
import type {MissionStatus} from '../../../../packages/engine/missions/types.ts'

const url = (file:string) => `${import.meta.env.BASE_URL}audio/${file}`

export const DEFAULT_AUDIO_ENABLED = true

export function isAutomatedBrowserEnvironment(
  nav: { readonly webdriver?: boolean; readonly userAgent?: string } | undefined =
    typeof navigator !== 'undefined' ? navigator : undefined,
): boolean {
  if (!nav) return false
  if (nav.webdriver === true) return true
  return typeof nav.userAgent === 'string' && /HeadlessChrome|Playwright/i.test(nav.userAgent)
}

function isAudioDomError(error:unknown, name:string): boolean {
  return (
    (typeof DOMException !== 'undefined' && error instanceof DOMException && error.name === name) ||
    (typeof error === 'object' && error !== null && 'name' in error && (error as {name?:unknown}).name === name)
  )
}

export class GameAudio {
  private enabled:boolean
  private volume = 0.5
  private music:HTMLAudioElement | null = null
  private track:MusicTrack | null = null
  private trackIndices = new Map<MusicTrack, number>()
  private cueIndices = new Map<Cue, number>()
  private fade:ReturnType<typeof setInterval> | null = null
  private fading:HTMLAudioElement | null = null
  private fadeProgress = 1
  private duck = 1
  private duckTimer:ReturnType<typeof setInterval> | null = null
  private voices = new Map<HTMLAudioElement, Cue>()
  private hidden = false
  private awaitingUserGesture = false
  private readonly onError:(message:string) => void
  private readonly mutedByAutomation:boolean

  constructor(
    onError:(message:string) => void,
    initialEnabled:boolean = DEFAULT_AUDIO_ENABLED,
    mutedByAutomation:boolean = isAutomatedBrowserEnvironment(),
  ) {
    this.onError = onError
    this.mutedByAutomation = mutedByAutomation
    this.enabled = mutedByAutomation ? false : initialEnabled
  }

  isEnabled() {
    return this.enabled
  }

  setVolume(volume:number) {
    this.volume = volume
    this.updateMusicVolumes()
    for (const voice of this.voices.keys()) voice.volume = volume * 0.65
  }

  setEnabled(enabled:boolean) {
    this.enabled = this.mutedByAutomation ? false : enabled
    if (!enabled) {
      this.awaitingUserGesture = false
      this.stopFade()
      this.music?.pause()
      for (const voice of this.voices.keys()) voice.pause()
      this.voices.clear()
      this.resetDucking()
    } else if (!this.hidden) {
      this.awaitingUserGesture = false
      this.resumeMusic()
    }
  }

  unlockFromGesture() {
    if (!this.awaitingUserGesture) return
    this.awaitingUserGesture = false
    if (this.enabled && !this.hidden) {
      this.resumeMusic()
    }
  }

  setHidden(hidden:boolean) {
    this.hidden = hidden
    if (hidden) {
      this.stopFade()
      this.music?.pause()
      for (const voice of this.voices.keys()) voice.pause()
      this.voices.clear()
      this.resetDucking()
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
    if (this.mutedByAutomation) return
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
      this.updateMusicVolumes()
      return
    }
    this.play(next)
    this.fading = previous
    this.fadeProgress = 0
    this.updateMusicVolumes()
    let step = 0
    this.fade = setInterval(() => {
      step++
      this.fadeProgress = step / 10
      this.updateMusicVolumes()
      if (step === 10) {
        this.stopFade()
      }
    }, 100)
  }

  private resumeMusic() {
    if (this.mutedByAutomation || !this.music || !this.track) return
    if (this.music.ended && this.track !== 'victory' && this.track !== 'defeat') {
      this.nextMusic(this.track)
    } else if (!this.music.ended) {
      if (!this.fade) {
        this.fadeProgress = 1
        this.updateMusicVolumes()
      }
      this.play(this.music)
    }
  }

  emit(event:AudioEvent) {
    if (this.mutedByAutomation || !this.enabled || this.hidden) return
    for (const cue of cuesForEvent(event).sort((a, b) => cuePriority(b) - cuePriority(a))) {
      if ([...this.voices.values()].filter(active => active === cue).length >= 2) continue
      if (this.voices.size >= 8) {
        const candidate = [...this.voices]
          .filter(([, active]) => cuePriority(active) < cuePriority(cue))
          .sort((a, b) => cuePriority(a[1]) - cuePriority(b[1]))[0]
        if (!candidate) continue
        candidate[0].pause()
        this.removeVoice(candidate[0])
      }
      const options = cueFiles[cue]
      const index = this.cueIndices.get(cue) ?? 0
      this.cueIndices.set(cue, index + 1)
      const voice = new Audio(url(options[index % options.length]))
      voice.volume = this.volume * 0.65
      this.voices.set(voice, cue)
      voice.addEventListener('ended', () => this.removeVoice(voice), {once:true})
      voice.addEventListener('error', () => this.removeVoice(voice), {once:true})
      this.updateDucking()
      this.play(voice)
    }
  }

  private play(audio:HTMLAudioElement) {
    if (this.mutedByAutomation) return
    void audio.play().catch(error => {
      this.removeVoice(audio)
      if (isAudioDomError(error, 'AbortError')) return
      if (isAudioDomError(error, 'NotAllowedError')) {
        if (audio === this.music) {
          this.awaitingUserGesture = true
          this.stopFade()
        }
        return
      }
      this.onError(`Não foi possível reproduzir o áudio: ${String(error)}`)
    })
  }

  private stopFade() {
    if (this.fade) clearInterval(this.fade)
    this.fade = null
    this.fading?.pause()
    this.fading = null
    this.fadeProgress = 1
    this.updateMusicVolumes()
  }

  private updateMusicVolumes() {
    const level = this.volume * 0.3 * this.duck
    if (this.music) this.music.volume = level * this.fadeProgress
    if (this.fading) this.fading.volume = level * (1 - this.fadeProgress)
  }

  private removeVoice(voice:HTMLAudioElement) {
    if (this.voices.delete(voice)) this.updateDucking()
  }

  private updateDucking() {
    const target = [...this.voices.values()].some(cue => cuePriority(cue) === 3) ? 0.45 : 1
    if (this.duckTimer) clearInterval(this.duckTimer)
    if (this.duck === target) {
      this.duckTimer = null
      return
    }
    this.duckTimer = setInterval(() => {
      const difference = target - this.duck
      this.duck = Math.abs(difference) <= 0.1375 ? target : this.duck + Math.sign(difference) * 0.1375
      this.updateMusicVolumes()
      if (this.duck === target && this.duckTimer) {
        clearInterval(this.duckTimer)
        this.duckTimer = null
      }
    }, 50)
  }

  private resetDucking() {
    if (this.duckTimer) clearInterval(this.duckTimer)
    this.duckTimer = null
    this.duck = 1
    this.updateMusicVolumes()
  }

  dispose() {
    this.awaitingUserGesture = false
    this.stopFade()
    this.music?.pause()
    for (const voice of this.voices.keys()) voice.pause()
    this.voices.clear()
    this.resetDucking()
  }
}

export function useGameAudio(status:MissionStatus, enemies:number, critical:boolean, enemyTypes:readonly string[]) {
  const player = useRef<GameAudio | null>(null)
  const [enabled, setEnabled] = useState(DEFAULT_AUDIO_ENABLED)
  const [volume, setVolume] = useState(0.5)
  const [error, setError] = useState('')
  const [combat, setCombat] = useState(false)
  const combatTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const music = selectMusic(status, enemies, critical, combat, enemyTypes)

  useEffect(() => {
    const audio = new GameAudio(setError, DEFAULT_AUDIO_ENABLED)
    player.current = audio
    if (!audio.isEnabled()) setEnabled(false)
    const visibility = () => audio.setHidden(document.hidden)
    const unlock = () => audio.unlockFromGesture()
    visibility()
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pointerdown', unlock, {passive:true})
    window.addEventListener('keydown', unlock, {passive:true})
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      if (combatTimer.current) clearTimeout(combatTimer.current)
      audio.dispose()
      player.current = null
    }
  }, [])

  useEffect(() => {
    player.current?.setMusic(music)
  }, [music])

  const toggle = useCallback(() => {
    const next = !enabled
    setError('')
    player.current?.setEnabled(next)
    setEnabled(player.current ? player.current.isEnabled() : next)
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
