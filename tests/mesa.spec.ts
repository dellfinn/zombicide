import {test,expect} from '@playwright/test'
test('mesa, mapas e fichas',async({page},info)=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('/?sala=teste-'+Date.now())
  await expect(page.getByText('Comprar (22)')).toBeVisible({timeout:20000})
  await expect(page.locator('canvas')).toBeVisible()
  await page.waitForTimeout(2000)
  await page.screenshot({path:info.outputPath('mesa.png')})
  await page.getByText('Comprar (22)').click()
  await expect(page.getByText('Comprar (21)')).toBeVisible()
  await expect(page.getByText("Comprar (21)")).toBeDisabled()
  for(const n of [2,3,1]){
    await page.getByText('Nível '+n).click()
    await expect(page.locator('.location')).toContainText('0'+n)
  }
  await page.getByRole('button',{name:'Líria'}).click()
  await expect(page.locator('.sheet')).toContainText('Líria')
  expect(errors).toEqual([])
})
test('encaixar, girar e exportar peças locais',async({page})=>{
  await page.goto('/mapas.html')
  await page.locator('input').setInputFiles(['1A','2B'].map(name=>({
    name:name+'.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="red"/></svg>')
  })))
  await expect(page.locator('figure')).toHaveCount(2)
  await page.getByText('Girar').first().click()
  await expect(page.locator('figure').first()).toContainText('90°')
  await page.getByText('Avançar').first().click()
  await expect(page.locator('figure').first()).toContainText('2B')
  const download=page.waitForEvent('download')
  await page.getByText('Exportar PNG').click()
  expect((await download).suggestedFilename()).toBe('mapa.png')
})
