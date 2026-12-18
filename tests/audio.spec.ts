import {expect, test} from '@playwright/test'
import {cueFiles, tracks} from '../apps/web/src/audio/catalog'

test('distribui todos os arquivos do catálogo de áudio', async ({request}) => {
  const filenames = [...new Set([...Object.values(cueFiles), ...Object.values(tracks)].flat())]
  const responses = await Promise.all(filenames.map(filename => request.head(`/audio/${filename}`)))
  for (const [index, response] of responses.entries()) {
    expect(response.ok(), filenames[index]).toBeTruthy()
    expect(response.headers()['content-type'], filenames[index]).toMatch(/^audio\//)
    expect(Number(response.headers()['content-length']), filenames[index]).toBeGreaterThan(0)
  }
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
  await page.goto('/', {waitUntil:'domcontentloaded'})
  const calls = () => page.evaluate(() => (window as Window & {audioCalls:string[]}).audioCalls)
  const sheet = page.getByRole('complementary', {name:'Ficha do sobrevivente'})
  await sheet.getByRole('tab', {name:/Nelly/}).click()
  await page.getByRole('button', {name:'Movimento gratuito', exact:true}).click()
  expect(await calls()).toEqual([])

  await page.getByRole('button', {name:'Ativar áudio'}).click()
  await expect(page.getByRole('button', {name:'Silenciar áudio'})).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', {name:'Mover', exact:true}).click()
  await expect.poll(calls).toContainEqual(expect.stringContaining('/audio/footstep.ogg'))
  await page.getByRole('button', {name:'Mover', exact:true}).click()
  await expect.poll(calls).toContainEqual(expect.stringContaining('/audio/footstep-alt.ogg'))
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button', {name:'Silenciar áudio'}).click()
  const count = (await calls()).length
  await page.getByRole('button', {name:'Encerrar Turno', exact:true}).click()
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
  await page.goto('/', {waitUntil:'domcontentloaded'})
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
  await page.goto('/', {waitUntil:'domcontentloaded'})
  await page.getByRole('button', {name:'Ativar áudio'}).click()
  await expect(page.getByRole('button', {name:/Atacar — indisponível/})).toBeDisabled()
  const calls = () => page.evaluate(() => (window as Window & {audioCalls:string[]}).audioCalls)
  expect((await calls()).filter(src => src.includes('/audio/melee'))).toHaveLength(0)
  await page.getByRole('button', {name:'Buscar', exact:true}).click()
  await page.getByRole('button', {name:'Buscar', exact:true}).click()
  await expect.poll(calls).toContainEqual(expect.stringContaining('/audio/card.ogg'))
  await expect.poll(calls).toContainEqual(expect.stringContaining('/audio/card-alt.ogg'))
  await page.getByRole('button', {name:'Encerrar Turno', exact:true}).click()
  await expect.poll(calls).toContainEqual(expect.stringContaining('/audio/turn.ogg'))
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
  await page.goto('/', {waitUntil:'domcontentloaded'})
  await page.getByRole('button', {name:'Ativar áudio'}).click()
  const calls = () => page.evaluate(() => (window as Window & {audioCalls:string[]}).audioCalls)
  await expect.poll(calls).toHaveLength(1)
  await page.getByRole('tab', {name:/Nelly/}).click()
  expect(await calls()).toHaveLength(1)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {configurable:true, value:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.getByRole('button', {name:'Buscar', exact:true}).click()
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
  await page.goto('/', {waitUntil:'domcontentloaded'})
  await page.getByRole('button', {name:'Ativar áudio'}).click({timeout:15000})
  await expect(page.getByRole('button', {name:'Silenciar áudio'})).toBeVisible()
  await page.getByLabel('Volume do áudio').fill('0.2')
  await expect(page.getByLabel('Volume do áudio')).toHaveValue('0.2')
  await expect(page.getByRole('alert')).toHaveCount(0)
})
