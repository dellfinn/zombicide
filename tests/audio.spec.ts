import {expect, test} from '@playwright/test'
import {cueFiles, tracks} from '../apps/web/src/audio/catalog'
import type {Page} from '@playwright/test'

async function startMatch(page:Page) {
  await page.goto('/', {waitUntil:'domcontentloaded'})
  await page.getByRole('button', {name:'Iniciar Partida Solo'}).click()
}

test('distribui todos os arquivos do catálogo de áudio', async ({request}) => {
  const filenames = [...new Set([...Object.values(cueFiles), ...Object.values(tracks)].flat())]
  const responses = await Promise.all(filenames.map(filename => request.head(`/audio/${filename}`)))
  for (const [index, response] of responses.entries()) {
    expect(response.ok(), filenames[index]).toBeTruthy()
    expect(response.headers()['content-type'], filenames[index]).toMatch(/^audio\//)
    expect(Number(response.headers()['content-length']), filenames[index]).toBeGreaterThan(0)
  }
})

test('decodifica gravações de armas, equipamento e criaturas no navegador', async ({page}) => {
  await page.goto('/', {waitUntil:'domcontentloaded'})
  const files = [...cueFiles.sword, ...cueFiles.axe, ...cueFiles.dagger, ...cueFiles.bow, ...cueFiles.crossbow, ...cueFiles.equipment, ...tracks.necromancy, ...tracks.abomination]
  const decoded = await page.evaluate(async (names:string[]) => {
    const context = new AudioContext()
    try {
      return await Promise.all(names.map(async name => {
        const response = await fetch(`/audio/${name}`)
        if (!response.ok) throw new Error(`Falha ao carregar ${name}: ${response.status}`)
        const buffer = await context.decodeAudioData(await response.arrayBuffer())
        return {name, duration:buffer.duration}
      }))
    } finally {
      await context.close()
    }
  }, files)
  expect(decoded).toHaveLength(files.length)
  for (const clip of decoded) expect(clip.duration, clip.name).toBeGreaterThan(0)
})

test('preserva efeitos críticos quando as vozes estão ocupadas', async ({page}) => {
  await page.goto('/', {waitUntil:'domcontentloaded'})
  const result = await page.evaluate(async () => {
    const modulePath = '/src/audio/useGameAudio.ts'
    const {GameAudio} = await import(/* @vite-ignore */ modulePath)
    const instances:{src:string, paused:boolean}[] = []
    const original = window.Audio
    class FakeAudio {
      volume = 0
      paused = false
      constructor(readonly src:string) { instances.push(this) }
      play() { return Promise.resolve() }
      pause() { this.paused = true }
      addEventListener() {}
    }
    Object.defineProperty(window, 'Audio', {configurable:true, value:FakeAudio})
    try {
      const audio = new GameAudio((message:string) => { throw new Error(message) })
      audio.setEnabled(true)
      for (const type of ['move', 'door', 'search', 'turn'] as const) {
        audio.emit({type})
        audio.emit({type})
        audio.emit({type})
      }
      const countBefore = instances.length
      audio.emit({type:'injury'})
      const result = {
        countBefore,
        countAfter:instances.length,
        stopped:instances.filter(instance => instance.paused).map(instance => instance.src),
        last:instances.at(-1)?.src,
      }
      audio.dispose()
      return result
    } finally {
      Object.defineProperty(window, 'Audio', {configurable:true, value:original})
    }
  })
  expect(result.countBefore).toBe(8)
  expect(result.countAfter).toBe(9)
  expect(result.stopped).toHaveLength(1)
  expect(result.stopped[0]).toContain('footstep')
  expect(result.last).toContain('impact')
})

test('reduz a música durante dano crítico e restaura ao terminar', async ({page}) => {
  await page.goto('/', {waitUntil:'domcontentloaded'})
  const result = await page.evaluate(async () => {
    const modulePath = '/src/audio/useGameAudio.ts'
    const {GameAudio} = await import(/* @vite-ignore */ modulePath)
    class FakeAudio {
      volume = 0
      ended = false
      listeners:Record<string, () => void> = {}
      constructor(readonly src:string) { players.push(this) }
      play() { return Promise.resolve() }
      pause() {}
      addEventListener(type:string, listener:() => void) { this.listeners[type] = listener }
    }
    const players:FakeAudio[] = []
    const original = window.Audio
    Object.defineProperty(window, 'Audio', {configurable:true, value:FakeAudio})
    try {
      const audio = new GameAudio((message:string) => { throw new Error(message) })
      audio.setMusic('exploration')
      audio.setEnabled(true)
      const music = players[0]
      const initial = music.volume
      audio.emit({type:'injury'})
      await new Promise(resolve => setTimeout(resolve, 350))
      const ducked = music.volume
      players[1].listeners.ended()
      await new Promise(resolve => setTimeout(resolve, 350))
      const restored = music.volume
      audio.dispose()
      return {initial, ducked, restored}
    } finally {
      Object.defineProperty(window, 'Audio', {configurable:true, value:original})
    }
  })
  expect(result.initial).toBeGreaterThan(0)
  expect(result.ducked).toBeLessThan(result.initial)
  expect(result.restored).toBeCloseTo(result.initial)
})

test('mantém atenuação em efeitos sobrepostos e transição, e limpa ao silenciar', async ({page}) => {
  await page.goto('/', {waitUntil:'domcontentloaded'})
  const result = await page.evaluate(async () => {
    const modulePath = '/src/audio/useGameAudio.ts'
    const {GameAudio} = await import(/* @vite-ignore */ modulePath)
    class FakeAudio {
      volume = 0
      listeners:Record<string, () => void> = {}
      constructor(readonly src:string) { players.push(this) }
      play() { return Promise.resolve() }
      pause() {}
      addEventListener(type:string, listener:() => void) { this.listeners[type] = listener }
    }
    const players:FakeAudio[] = []
    const original = window.Audio
    Object.defineProperty(window, 'Audio', {configurable:true, value:FakeAudio})
    try {
      const audio = new GameAudio((message:string) => { throw new Error(message) })
      audio.setMusic('exploration')
      audio.setEnabled(true)
      audio.emit({type:'injury'})
      audio.emit({type:'objective'})
      audio.setMusic('tension')
      await new Promise(resolve => setTimeout(resolve, 1200))
      audio.setVolume(0.8)
      const duringTransition = players[3].volume
      players[1].listeners.ended()
      await new Promise(resolve => setTimeout(resolve, 300))
      const remaining = players[3].volume
      audio.setEnabled(false)
      audio.setEnabled(true)
      const unmuted = players[3].volume
      audio.dispose()
      return {duringTransition, remaining, unmuted}
    } finally {
      Object.defineProperty(window, 'Audio', {configurable:true, value:original})
    }
  })
  expect(result.duringTransition).toBeCloseTo(0.8 * 0.3 * 0.45)
  expect(result.remaining).toBeCloseTo(result.duringTransition)
  expect(result.unmuted).toBeCloseTo(0.8 * 0.3)
})

test('áudio acompanha ações confirmadas e respeita o silêncio', async ({page}) => {
  await page.addInitScript(() => {
    const calls:string[] = []
    Object.assign(window, {audioCalls:calls})
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function() {
      calls.push(this.currentSrc || this.src)
      return play.call(this)
    }
  })
  await startMatch(page)
  const calls = () => page.evaluate(() => (window as Window & {audioCalls:string[]}).audioCalls)
  await page.keyboard.press('m')
  await expect(page.getByRole('button', {name:/Clovis — Turno ativo · 2 PA/})).toBeVisible()
  expect(await calls()).toEqual([])

  await page.getByRole('button', {name:'Ativar áudio'}).click()
  await expect(page.getByRole('button', {name:'Silenciar áudio'})).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('m')
  await expect.poll(calls).toContainEqual(expect.stringContaining('/audio/footstep.ogg'))
  await page.keyboard.press('m')
  await expect.poll(calls).toContainEqual(expect.stringContaining('/audio/footstep-alt.ogg'))
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button', {name:'Silenciar áudio'}).click()
  const count = (await calls()).length
  await page.getByRole('button', {name:'ENCERRAR TURNO (Enter)'}).click()
  expect(await calls()).toHaveLength(count)
})

test('avança para outra música da mesma situação ao terminar', async ({page}) => {
  await page.addInitScript(() => {
    const players:HTMLMediaElement[] = []
    Object.assign(window, {audioPlayers:players})
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function() {
      players.push(this)
      return play.call(this)
    }
  })
  await startMatch(page)
  await page.getByRole('button', {name:'Ativar áudio'}).click()
  const musicSources = () => page.evaluate(() =>
    (window as Window & {audioPlayers:HTMLMediaElement[]}).audioPlayers.map(player => player.src))
  const initial = await musicSources()
  expect(initial).toHaveLength(1)
  await page.waitForFunction(() => {
    const {audioPlayers} = window as Window & {audioPlayers:HTMLMediaElement[]}
    return Number.isFinite(audioPlayers[0]?.duration) && audioPlayers[0].duration > 1
  })
  await page.evaluate(() => {
    const {audioPlayers} = window as Window & {audioPlayers:HTMLMediaElement[]}
    audioPlayers[0].currentTime = audioPlayers[0].duration - 0.1
  })
  await expect.poll(musicSources, {timeout:15000}).toHaveLength(2)
  const next = await musicSources()
  expect(next[1]).not.toBe(next[0])
})

test('buscas e fim de turno produzem apenas efeitos de ações aceitas', async ({page}) => {
  await page.addInitScript(() => {
    const calls:string[] = []
    Object.assign(window, {audioCalls:calls})
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function() {
      calls.push(this.currentSrc || this.src)
      return play.call(this)
    }
  })
  await startMatch(page)
  await page.getByRole('button', {name:'Ativar áudio'}).click()
  const calls = () => page.evaluate(() => (window as Window & {audioCalls:string[]}).audioCalls)
  await page.getByRole('button', {name:'ATACAR', exact:true}).click()
  expect((await calls()).filter(src => src.includes('/audio/melee'))).toHaveLength(0)
  await page.getByRole('button', {name:'BUSCAR', exact:true}).click()
  await page.getByRole('button', {name:'BUSCAR', exact:true}).click()
  await expect.poll(calls).toContainEqual(expect.stringContaining('/audio/card.ogg'))
  await expect.poll(calls).toContainEqual(expect.stringContaining('/audio/card-alt.ogg'))
  await expect.poll(calls).toContainEqual(expect.stringContaining('/audio/equipment-cloth.wav'))
  await page.getByRole('button', {name:'ENCERRAR TURNO (Enter)'}).click()
  await expect.poll(calls).toContainEqual(expect.stringContaining('/audio/turn.ogg'))
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('desequipar item confirmado produz efeito de equipamento', async ({page}) => {
  await page.addInitScript(() => {
    const calls:string[] = []
    Object.assign(window, {audioCalls:calls})
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function() {
      calls.push(this.currentSrc || this.src)
      return play.call(this)
    }
  })
  await startMatch(page)
  await page.getByRole('button', {name:'Ativar áudio'}).click()
  await page.getByRole('button', {name:/^Espada Curta/}).focus()
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', {name:/Clovis — Turno ativo · 2 PA/})).toBeVisible()
  await expect.poll(() => page.evaluate(() =>
    (window as Window & {audioCalls:string[]}).audioCalls)).toContainEqual(expect.stringContaining('/audio/equipment-cloth.wav'))
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('pausa na aba oculta sem reproduzir efeitos atrasados ao retornar', async ({page}) => {
  await page.addInitScript(() => {
    const calls:string[] = []
    Object.assign(window, {audioCalls:calls})
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function() {
      calls.push(this.currentSrc || this.src)
      return play.call(this)
    }
  })
  await startMatch(page)
  await page.getByRole('button', {name:'Ativar áudio'}).click()
  const calls = () => page.evaluate(() => (window as Window & {audioCalls:string[]}).audioCalls)
  await expect.poll(calls).toHaveLength(1)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {configurable:true, value:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.getByRole('button', {name:'BUSCAR', exact:true}).click()
  expect(await calls()).toHaveLength(1)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {configurable:true, value:false})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(calls).toHaveLength(2)
  expect((await calls())[1]).toBe((await calls())[0])
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('controles de áudio funcionam em tela estreita', async ({page}) => {
  await page.setViewportSize({width:390, height:844})
  await startMatch(page)
  await page.getByRole('button', {name:'Ativar áudio'}).click({timeout:15000})
  await expect(page.getByRole('button', {name:'Silenciar áudio'})).toBeVisible()
  await page.getByLabel('Volume do áudio').fill('0.2')
  await expect(page.getByLabel('Volume do áudio')).toHaveValue('0.2')
  await expect(page.getByRole('alert')).toHaveCount(0)
})
