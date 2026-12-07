import { expect, test, type Locator, type Page } from '@playwright/test'

const keypad = (page: Page) => page.getByRole('region', { name: 'Measurement keypad' })
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true })
const finished = (page: Page) => page.locator('.sm-measurement-context .sm-dimension-result')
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

async function expectVisibleReading(page: Page, reading: Locator) {
  await expect.poll(async () => {
    const [context, pad, value] = await Promise.all([
      page.locator('.sm-measurement-context').boundingBox(), keypad(page).boundingBox(), reading.boundingBox(),
    ])
    if (!context || !pad || !value) return false
    const separate = context.x + context.width <= pad.x + 1 || context.y + context.height <= pad.y + 1
    return separate && value.x >= context.x - 1 && value.y >= context.y - 1 &&
      value.x + value.width <= context.x + context.width + 1 &&
      value.y + value.height <= context.y + context.height + 1
  }).toBe(true)
}

for (const [name, viewport] of [
  ['landscape tablet', { width: 1024, height: 768 }],
  ['portrait phone', { width: 390, height: 844 }],
  ['short landscape', { width: 1024, height: 370 }],
  ['compact portrait', { width: 360, height: 640 }],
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
    const keys = await keypad(page).getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label') || button.textContent))
    expect(keys).toEqual(['7','8','9','Backspace','4','5','6','Space','1','2','3','Clear','.','0','/','Done'])
    const numberKey = (await keypad(page).getByRole('button', { name: '5', exact: true }).boundingBox())!
    expect(numberKey.width).toBeGreaterThanOrEqual(44)
    expect(numberKey.height).toBeGreaterThanOrEqual(44)
    await enter(page, '6', '0', 'Space', '1', '/', '2')
    await expect(field(page, 'Cabinet size')).toHaveValue('60 1/2')
    await page.locator('.sm-dimension-cell').filter({ hasText: 'Right · Wall' }).getByRole('button', { name: 'Set OPEN' }).tap()
    await field(page, 'Right overhang').tap()
    await expect(keypad(page)).toContainText('Right overhang')
    await enter(page, 'Clear', '1', '5', '/', '1', '6')
    await expect(field(page, 'Right overhang')).toHaveValue('15/16')
    await expectVisibleReading(page, field(page, 'Right overhang'))
    await expect(page.locator('[data-edge="right"]')).toHaveAttribute('data-selected', 'true')
    await expect(page.locator('.sm-dimension-result')).toContainText('61 7/16')
    await expectVisibleReading(page, finished(page))
    await dimension(page, 'right').tap()
    await expect(keypad(page)).toContainText('Cabinet size · Right end')
    expect(await keypad(page).evaluate((node, first) => node === first, sharedKeypad!)).toBe(true)
    await enter(page, '2', '2', '.', '5', 'Backspace', '7', '5')
    await expect(field(page, 'Cabinet size')).toHaveValue('22.75')
    await expect(finished(page)).toContainText('24 1/4')
    await expectVisibleReading(page, field(page, 'Cabinet size'))
    await expectVisibleReading(page, finished(page))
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
    await expect(page.locator('.sm-edge[data-edge="back"] .sm-edge-value')).toHaveText('61 7/16″')
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(page.locator('.sm-edge[data-edge="back"] .sm-edge-value')).toHaveText('61 7/16″')
    await expect(page.locator('.sm-edge[data-edge="right"] .sm-edge-value')).toHaveText('?')
    expect(errors).toEqual([])
  })
}

test('sink direction, mixed fractions, physical typing and a normal notes field', async ({ page }) => {
  await openRectangle(page)
  await dimension(page, 'back').press('Enter')
  await field(page, 'Cabinet size').pressSequentially('96 1/4')
  await field(page, 'Cabinet size').press('Enter')
  await dimension(page, 'right').press('Enter')
  await field(page, 'Cabinet size').pressSequentially('21.5')
  await field(page, 'Cabinet size').press('Enter')

  await page.getByRole('button', { name: 'Part actions' }).click()
  await page.getByRole('toolbar', { name: 'Selected part actions' }).getByRole('button', { name: '＋ Sink' }).click()
  await expect(keypad(page)).toContainText('Sink 1 · X from left')
  await page.getByRole('combobox', { name: 'Sink X direction' }).selectOption('right')
  await expect(keypad(page)).toContainText('Sink 1 · X from right')
  await enter(page, '7', '1', 'Space', '9', '/', '1', '6')
  await expect(field(page, 'Sink Center distance')).toHaveValue('71 9/16')
  await expect(page.locator('.sm-sink-chain')).toContainText('71 9/16″ measured')
  await expectVisibleReading(page, field(page, 'Sink Center distance'))
  await dimension(page, 'back').tap()
  await expect(field(page, 'Cabinet size')).toHaveValue('96 1/4')
  await enter(page, 'Done')

  await page.locator('[data-edge="front"]').press('Enter')
  await field(page, 'Front overhang').tap()
  await expect(keypad(page)).toContainText('Front overhang')
  await expectVisibleReading(page, field(page, 'Front overhang'))
  await expectVisibleReading(page, finished(page))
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
  await expect(keypad(page).getByRole('button')).toHaveCount(16)
  await expectVisibleReading(page, field(page, 'Finished size'))
  await enter(page, '6', '1', '0', '.', '5', 'Done')
  await expect(page.locator('.sm-edge[data-edge="back"] .sm-edge-value')).toHaveText('610.5 mm')
})

test('Clear empties only the active reading and Undo restores its value', async ({ page }) => {
  await openRectangle(page)
  await dimension(page, 'back').press('Enter')
  await enter(page, '6', '0', 'Done')
  await dimension(page, 'right').press('Enter')
  await enter(page, '2', '1', 'Done')
  await dimension(page, 'back').press('Enter')
  await enter(page, 'Clear')
  await expect(field(page, 'Cabinet size')).toHaveValue('')
  await expect(finished(page)).toHaveText('Finished?')
  await expect(page.locator('[data-edge="right"] .sm-edge-value')).toHaveText('22 1/2″')
  await enter(page, 'Done')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(page.locator('[data-edge="back"] .sm-edge-value')).toHaveText('60″')
})

test('reference measurements can still add readings without extra keypad keys', async ({ page }) => {
  await openRectangle(page)
  await page.getByRole('button', { name: 'Part actions' }).click()
  await page.getByRole('button', { name: '欄位設定' }).click()
  await page.getByRole('button', { name: /^More details/ }).click()
  await page.getByRole('button', { name: '＋ Reference measurement' }).click()
  await expect(keypad(page)).toContainText('Reference measurement')
  await enter(page, '7', 'Space', '1', '/', '2')
  await page.getByRole('button', { name: 'Add reading', exact: true }).tap()
  await enter(page, '1', '5', '/', '1', '6')
  await expect(field(page, 'Reference measurement')).toHaveValue('7 1/2 + 15/16')
  await expect(page.locator('.sm-reference-result')).toContainText('8 7/16')
})
