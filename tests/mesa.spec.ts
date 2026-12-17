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
