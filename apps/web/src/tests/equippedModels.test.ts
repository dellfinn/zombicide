import assert from 'node:assert/strict'
import { it } from 'node:test'
import {createSoloMatch, dispatchSoloCommand} from '../../../../packages/engine/singleplayer/index.ts'
import { getEquipmentAsset, equippedModels } from '../visual/assets/assetRegistry.ts'

it('resolve os IDs do motor para os modelos já disponíveis', () => {
  for (const [id, model] of Object.entries({
    'short-sword':'espada-curta', 'battle-axe':'machado', longbow:'arco-longo',
    dagger:'adaga', 'fire-bolt':'grimorio', buckler:'escudo', torch:'tocha', crossbow:'besta',
  })) assert.equal(getEquipmentAsset(id)?.path, 'equipamentos/'+model+'.glb')
})

it('usa só equipamento ativo, sem sobrepor o escudo à mão ocupada', () => {
  const sword = { definitionId:'short-sword' }
  const armor = { definitionId:'buckler' }
  const backpack = [{ definitionId:'torch' }]
  const inventory = {hands:[sword], armor, backpack}
  assert.deepEqual(equippedModels(inventory), ['short-sword','buckler'])
  assert.deepEqual(equippedModels({...inventory,hands:[sword,...backpack]}), ['short-sword','torch'])
  assert.deepEqual(equippedModels({...inventory,hands:[{definitionId:'longbow'}]}), ['longbow'])
  assert.deepEqual(equippedModels({hands:[]}), [])
})

it('troca escudo por tocha somente após equipar e volta ao guardar', () => {
  const initial = createSoloMatch({
    scenarioId:1, characterIds:['clovis','nelly','baldric'], difficulty:'normal', seed:2,
  })
  const search = dispatchSoloCommand(initial, {type:'search', preferSlot:'backpack'})
  const item = search.state.match.inventories.clovis.backpack[0]
  assert.equal(item.definitionId, 'torch')
  assert.deepEqual(equippedModels(search.state.match.inventories.clovis), ['short-sword','buckler'])
  const equip = dispatchSoloCommand(search.state, {type:'equip', instanceId:item.instanceId, targetSlot:'hands'})
  assert.ok(equip.ok)
  assert.deepEqual(equippedModels(equip.state.match.inventories.clovis), ['short-sword','torch'])
  const store = dispatchSoloCommand(equip.state, {type:'unequip', instanceId:item.instanceId})
  assert.ok(store.ok)
  assert.deepEqual(equippedModels(store.state.match.inventories.clovis), ['short-sword','buckler'])
})
