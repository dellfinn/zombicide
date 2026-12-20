import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  ENEMY_CARD_CATALOG,
  ENEMY_CATEGORY_LABELS,
  resolveEnemyCardImageUrl,
} from '../enemyCardCatalog.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const webPublicDir = path.resolve(__dirname, '../../../../public')

test('catálogo de zumbis contém todos os 122 inimigos e os 5 base de Black Plague primeiro', () => {
  assert.equal(ENEMY_CARD_CATALOG.length, 122)

  const blackPlague = ENEMY_CARD_CATALOG.filter(e => e.isBlackPlague)
  assert.equal(blackPlague.length, 5)

  const bpIds = new Set(blackPlague.map(e => e.id))
  for (const requiredId of [
    'walker',
    'runner',
    'brute',
    'standard_necromancer',
    'standard_abomination',
  ]) {
    assert.ok(bpIds.has(requiredId), `Inimigo base Black Plague ausente: ${requiredId}`)
  }

  // Os 5 inimigos base aparecem no topo da listagem
  for (let i = 0; i < 5; i += 1) {
    assert.equal(ENEMY_CARD_CATALOG[i]?.isBlackPlague, true)
  }
})

test('todas as 105 artes de inimigos catalogadas existem fisicamente em apps/web/public/cards/enemies/', () => {
  const withArt = ENEMY_CARD_CATALOG.filter(e => e.imagePath !== null)
  const withoutArt = ENEMY_CARD_CATALOG.filter(e => e.imagePath === null)

  assert.equal(withArt.length, 105)
  assert.equal(withoutArt.length, 17)

  const missingFiles: string[] = []
  for (const enemy of withArt) {
    const resolved = resolveEnemyCardImageUrl(enemy, '/')
    assert.ok(resolved?.startsWith('/cards/enemies/'), `Caminho inesperado para ${enemy.id}: ${resolved}`)
    const diskPath = path.join(webPublicDir, enemy.imagePath!.replace(/^\/+/, ''))
    if (!existsSync(diskPath)) {
      missingFiles.push(enemy.imagePath!)
    }
  }

  assert.deepEqual(missingFiles, [], `Arquivos ausentes em public/cards/enemies/: ${missingFiles.join(', ')}`)
})

test('resolveEnemyCardImageUrl respeita baseUrl customizado e retorna null para entradas sem arte', () => {
  const walker = ENEMY_CARD_CATALOG.find(e => e.id === 'walker')
  assert.ok(walker)
  assert.equal(resolveEnemyCardImageUrl(walker, '/'), '/cards/enemies/walkers/walker.webp')
  assert.equal(resolveEnemyCardImageUrl(walker, '/vigilia/'), '/vigilia/cards/enemies/walkers/walker.webp')

  const noArt = ENEMY_CARD_CATALOG.find(e => e.imagePath === null)
  assert.ok(noArt)
  assert.equal(resolveEnemyCardImageUrl(noArt, '/'), null)
})

test('todas as categorias presentes no catálogo possuem rótulo em português', () => {
  const categories = new Set(ENEMY_CARD_CATALOG.map(e => e.category))
  for (const cat of categories) {
    assert.ok(ENEMY_CATEGORY_LABELS[cat], `Categoria sem rótulo PT-BR: ${cat}`)
  }
})
