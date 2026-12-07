import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import DxfParser from 'dxf-parser'

const keypad=(page:Page)=>page.getByRole('region',{name:'Measurement keypad'})
const edge=(page:Page,name:string)=>page.locator('[data-shape]').first().locator('[data-edge="'+name+'"]')
const dimension=(page:Page,name:string)=>edge(page,name).locator('[data-dimension]')
const measure=(page:Page)=>page.getByRole('textbox',{name:'Cabinet size',exact:true})
async function enter(page:Page,...keys:string[]){
  for (const name of keys) await keypad(page).getByRole('button',{name,exact:true}).tap()
}
async function createVanity(page:Page){
  await page.goto('/tools/site-measure')
  await page.getByRole('button',{name:'New project',exact:true}).click()
  await page.getByRole('button',{name:'Add a part'}).tap()
  await page.getByRole('group',{name:'Add a part'}).getByRole('button',{name:'＋ Vanity',exact:true}).tap()
}
async function cabinetDifference(page:Page){
  await dimension(page,'back').tap()
  await enter(page,'1','0','0')
  await dimension(page,'front').tap()
  await expect(keypad(page)).toContainText('Front edge')
  await expect(measure(page)).toHaveValue('')
  await enter(page,'1','0','0','Space','1','/','4')
  await expect(measure(page)).toHaveValue('100 1/4')
  await expect(edge(page,'back').locator('.sm-edge-value')).toHaveText('Cab 100″')
  await dimension(page,'right').tap()
  await enter(page,'2','4')
  await expect(page.locator('[data-shape]')).toHaveAttribute('data-geometry-status','incomplete')
  await expect(page.locator('.sm-top')).toHaveCount(0)
}
test('two readings give a rectangle and a third can release only the incompatible template relations',async({page})=>{
  await page.setViewportSize({width:1024,height:768})
  await createVanity(page)
  await dimension(page,'front').tap()
  await enter(page,'3','0')
  await dimension(page,'right').tap()
  await enter(page,'2','5','Space','1','/','2')
  await expect(page.locator('[data-shape]')).toHaveAttribute('data-geometry-status','template')
  await expect(page.locator('.sm-top')).toHaveCount(1)
  await expect(page.getByRole('button',{name:'Front reference datum'})).toBeVisible()
  await expect(edge(page,'back').locator('.sm-edge-value')).toHaveText('30″')
  await dimension(page,'right').tap()
  await enter(page,'Clear','2','1')
  await dimension(page,'left').tap()
  await enter(page,'2','0','Space','3','/','4')
  await expect(page.locator('.sm-dimension-result strong')).toHaveText('22 1/4″')
  await expect(edge(page,'right').locator('.sm-edge-value')).toHaveText('22 1/2″')
  await expect(page.locator('[data-shape]')).toHaveAttribute('data-geometry-status','constrained')
  await expect(page.getByRole('button',{name:'Back parallel constraint'})).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Front left corner'})).toHaveAttribute('data-relation-source','template')
  await expect(page.getByRole('button',{name:'Front right corner'})).toHaveAttribute('data-relation-source','template')
})

for(const [label,viewport] of [
  ['landscape',{width:1024,height:768}],
  ['portrait',{width:800,height:1100}],
] as const){
  test(label+' tablet records independent endpoint offsets with the shared keypad',async({page})=>{
    await page.setViewportSize(viewport)
    await createVanity(page)
    await dimension(page,'front').tap()
    await enter(page,'3','0')
    await dimension(page,'left').tap()
    await enter(page,'2','1')
    await dimension(page,'right').tap()
    await enter(page,'2','1')
    for(const side of ['Left','Right']){
      await page.getByRole('button',{name:'Front '+side.toLowerCase()+' corner',exact:true}).tap()
      await page.getByRole('button',{name:side+' side offset',exact:true}).tap()
      await page.getByRole('button',{name:'Right →',exact:true}).tap()
      const offset=page.getByRole('textbox',{name:'Endpoint offset',exact:true})
      await offset.tap()
      await enter(page,'1','/','4')
      await expect(offset).toHaveValue('1/4')
      await expect(page.getByRole('textbox',{name:'Perpendicular depth',exact:true})).toHaveValue('')
      const editor=await page.locator('.sm-measurement-context').boundingBox()
      const keys=await keypad(page).boundingBox()
      expect(editor!.x+editor!.width<=keys!.x+1||editor!.y+editor!.height<=keys!.y+1).toBe(true)
      await enter(page,'Done')
    }
    await expect(page.locator('line[data-offset-side]')).toHaveCount(2)
    await expect(page.locator('[data-shape]')).toHaveAttribute('data-geometry-status','constrained')
    await page.getByRole('button',{name:/^Left offset/}).tap()
    await expect(page.getByRole('textbox',{name:'Endpoint offset',exact:true})).toHaveValue('1/4')
    await dimension(page,'left').tap()
    await expect(measure(page)).toHaveValue('21')
  })

  test(label+' tablet resolves a Vanity with both runs kept and a square right side',async({page})=>{
    const errors:string[]=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.setViewportSize(viewport)
    await createVanity(page)
    await cabinetDifference(page)
    await expect(keypad(page).getByRole('button')).toHaveCount(16)
    await page.getByRole('button',{name:'Front right corner',exact:true}).tap()
    await expect(keypad(page)).toHaveCount(0)
    await page.getByRole('button',{name:'Fix 90°',exact:true}).tap()
    await expect(page.locator('[data-shape]')).toHaveAttribute('data-geometry-status','constrained')
    await expect(page.locator('.sm-top')).toHaveCount(1)
    const cabinetPath=await page.locator('.sm-cabinet').getAttribute('d')
    const vertices=cabinetPath!.match(/[-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi)!.map(Number)
    expect(vertices[2]).toBeCloseTo(vertices[4],7)
    expect(vertices[0]-vertices[6]).toBeCloseTo(.25*25.4*.2,7)
    expect(vertices[5]-vertices[3]).toBeCloseTo(24*25.4*.2,7)
    await page.getByRole('button',{name:'Undo',exact:true}).tap()
    await expect(page.locator('.sm-top')).toHaveCount(0)
    await page.getByRole('button',{name:'Redo',exact:true}).tap()
    await expect(page.locator('.sm-top')).toHaveCount(1)
    const parallel=page.getByRole('button',{name:'Back parallel constraint',exact:true})
    await expect(parallel).toHaveAttribute('data-relation-source','template')
    await parallel.tap()
    await page.getByRole('button',{name:'Fix parallel',exact:true}).tap()
    await expect(parallel).toHaveAttribute('data-relation-source','explicit')

    await page.getByRole('button',{name:'Rename part Vanity 1',exact:true}).tap()
    const name=page.getByRole('textbox',{name:'Part name',exact:true})
    await expect(name).toBeFocused()
    await expect(name).not.toHaveAttribute('inputmode','none')
    await expect(keypad(page)).toHaveCount(0)
    await name.fill('Vanity angled wall')
    await name.press('Enter')
    await expect(page.locator('.sm-part-title')).toHaveText('Vanity angled wall')

    const menu=page.getByRole('button',{name:'Workspace menu'})
    await menu.click()
    await expect(page.locator('.sm-v2-status')).toContainText('Saved in this browser')
    const backed=page.waitForEvent('download')
    await page.getByRole('button',{name:'Download project backup'}).click()
    const project=JSON.parse(await readFile((await (await backed).path())!,'utf8'))
    const saved=project.areas[0].shapes[0]
    expect(saved.name).toBe('Vanity angled wall')
    expect(saved.dimensions.width.input).toBe('100')
    expect(saved.dimensions.height.input).toBe('24')
    expect(saved.quadrilateral.cabinet.front.input).toBe('100 1/4')
    expect(saved.quadrilateral.parallel.backFront).toBe(true)
    expect(saved.quadrilateral.square.frontRight).toBe(true)

    await page.reload()
    await page.locator('.sm-recent button').first().click()
    await expect(page.locator('.sm-part-title')).toHaveText('Vanity angled wall')
    await expect(page.locator('.sm-cabinet')).toHaveAttribute('d',cabinetPath!)
    if(label==='landscape'){
      await menu.click()
      await page.getByRole('button',{name:'PDF / DXF Export'}).click()
      const gettingPdf=page.waitForEvent('download')
      await page.getByRole('button',{name:'Export PDF',exact:true}).click()
      const pdf=await readFile((await (await gettingPdf).path())!)
      expect(pdf.subarray(0,5).toString()).toBe('%PDF-')
      const gettingDxf=page.waitForEvent('download')
      await page.getByRole('button',{name:'Export DXF',exact:true}).click()
      const dxf=new DxfParser().parseSync(await readFile((await (await gettingDxf).path())!,'utf8'))!
      const cabinet=dxf.entities.find(e=>e.type==='LWPOLYLINE'&&e.layer==='SM_CABINET') as unknown as {vertices:{x:number;y:number}[]}
      const [a,b,c,d]=cabinet.vertices
      expect(b.x).toBeCloseTo(c.x,6)
      expect(a.x-d.x).toBeCloseTo(6.35,6)
    }
    expect(errors).toEqual([])
  })
}
