import { expect, test, type Page } from '@playwright/test'

const keypad = (page: Page) => page.getByRole('region', { name: 'Measurement keypad' })
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true })
const dimension = (page: Page, edge: string) => page.locator('[data-shape]').first().locator('[data-edge="' + edge + '"] [data-dimension]')

async function openRectangle(page: Page) {
  await page.goto('/tools/site-measure')
  await page.getByRole('button', { name: 'New project', exact: true }).click()
  await page.getByRole('button', { name: 'Add a part' }).click()
  await page.getByRole('group', { name: 'Add a part' }).getByRole('button', { name: '＋ Rectangle', exact: true }).click()
}

async function enter(page: Page, ...keys: string[]) {
  for (const name of keys) await keypad(page).getByRole('button', { name, exact: true }).tap()
}

for (const [name, viewport] of [
  ['landscape tablet', { width: 1024, height: 768 }],
  ['portrait phone', { width: 390, height: 844 }],
] as const) {
  test(name + ' keeps one keypad open across cabinet, overhang and the next canvas dimension', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize(viewport)
    await openRectangle(page)
    await dimension(page, 'back').tap()
    await expect(field(page, 'Cabinet size')).toHaveAttribute('inputmode', 'none')
    await expect(keypad(page)).toContainText('Cabinet size · Back run')
    const sharedKeypad = await keypad(page).elementHandle()
    await enter(page, '6', '0', '1/2')
    await expect(field(page, 'Cabinet size')).toHaveValue('60 1/2')
    await page.locator('.sm-dimension-cell').filter({ hasText: 'Right · Wall' }).getByRole('button', { name: 'Set OPEN' }).tap()
    await field(page, 'Right overhang').tap()
    await expect(keypad(page)).toContainText('Right overhang')
    await enter(page, '3/4')
    await expect(field(page, 'Right overhang')).toHaveValue('3/4')
    await expect(page.locator('[data-edge="right"]')).toHaveAttribute('data-selected', 'true')
    await expect(page.locator('.sm-dimension-result')).toContainText('61 1/4')
    await dimension(page, 'right').tap()
    await expect(keypad(page)).toContainText('Cabinet size · Right end')
    expect(await keypad(page).evaluate((node, first) => node === first, sharedKeypad!)).toBe(true)
    await enter(page, '2', '2', '.', '5', 'Backspace', '7', '5')
    await expect(field(page, 'Cabinet size')).toHaveValue('22.75')
    await expect(page.locator('.sm-dimension-result')).toContainText('24 1/4')
    const canvas = page.locator('.sm-canvas')
    const box = (await canvas.boundingBox())!
    const view = await canvas.getAttribute('viewBox')
    const cdp = await page.context().newCDPSession(page)
    const point = { x: box.x + 20, y: box.y + 90 }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x + 45, y: point.y + 20 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
    await expect(canvas).not.toHaveAttribute('viewBox', view!)
    await expect(keypad(page)).toContainText('Cabinet size · Right end')
    await enter(page, 'Done')
    await expect(keypad(page)).toHaveCount(0)
    await expect(page.locator('.sm-edge[data-edge="back"] .sm-edge-value')).toHaveText('61 1/4″')
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(page.locator('.sm-edge[data-edge="back"] .sm-edge-value')).toHaveText('61 1/4″')
    await expect(page.locator('.sm-edge[data-edge="right"] .sm-edge-value')).toHaveText('?')
    expect(errors).toEqual([])
  })
}

test('sink direction, mixed fractions, physical typing and a normal notes field', async ({ page }) => {
  await openRectangle(page)
  await dimension(page, 'back').press('Enter')
  await field(page, 'Cabinet size').pressSequentially('60 1/4')
  await field(page, 'Cabinet size').press('Enter')
  await dimension(page, 'right').press('Enter')
  await field(page, 'Cabinet size').pressSequentially('21.5')
  await field(page, 'Cabinet size').press('Enter')

  await page.getByRole('button', { name: 'Part actions' }).click()
  await page.getByRole('toolbar', { name: 'Selected part actions' }).getByRole('button', { name: '＋ Sink' }).click()
  await expect(keypad(page)).toContainText('Sink 1 · X from left')
  await page.getByRole('combobox', { name: 'Sink X direction' }).selectOption('right')
  await expect(keypad(page)).toContainText('Sink 1 · X from right')
  await enter(page, '1', '5', 'Space', '9', '/', '1', '6')
  await expect(field(page, 'Sink Center distance')).toHaveValue('15 9/16')
  await expect(page.locator('.sm-sink-chain')).toContainText('15 9/16″ measured')
  await dimension(page, 'back').tap()
  await expect(field(page, 'Cabinet size')).toHaveValue('60 1/4')
  await enter(page, 'Done')

  await page.locator('[data-edge="front"]').press('Enter')
  await field(page, 'Front overhang').tap()
  await expect(keypad(page)).toContainText('Front overhang')
  await page.getByRole('button', { name: '＋ Note' }).tap()
  const note = field(page, 'Note on Front')
  await expect(note).toBeFocused()
  await expect(note).not.toHaveAttribute('inputmode', 'none')
  await expect(keypad(page)).toHaveCount(0)
  await note.fill('Check wall alignment')
  await page.getByRole('button', { name: 'Close direct editor' }).click()
  await expect(page.locator('.sm-direct-note-pin')).toContainText('Check wall alignment')
})

test('finished millimetres use the same decimal keys and update the drawing', async ({ page }) => {
  await openRectangle(page)
  await page.getByRole('button', { name: 'Workspace menu' }).click()
  await page.getByRole('combobox', { name: 'Display units' }).selectOption('mm')
  await page.getByRole('button', { name: 'Part actions' }).click()
  await page.getByRole('button', { name: '欄位設定' }).click()
  await page.getByRole('button', { name: /^More details/ }).click()
  await page.getByText('Part settings', { exact: true }).click()
  await page.getByRole('button', { name: 'Direct finished size' }).click()
  await dimension(page, 'back').tap()
  await expect(keypad(page)).toContainText('Finished size · Back run')
  await expect(keypad(page)).toContainText('mm')
  await expect(keypad(page).getByRole('group', { name: 'Fraction shortcuts' })).toHaveCount(0)
  await enter(page, '6', '1', '0', '.', '5', 'Done')
  await expect(page.locator('.sm-edge[data-edge="back"] .sm-edge-value')).toHaveText('610.5 mm')
})
