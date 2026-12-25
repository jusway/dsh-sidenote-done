/**
 * Completion-unread dots, on a real isolated host:
 * a normally finished side chat lights the source row's trailing dot and the
 * conversation header dot together; clicking the header dot opens that side
 * chat and clears both. The controlled model completes without credentials.
 */
import { expect, test } from '@playwright/test'
import { freshParent, openSideChat, prepareSeedPage, registerSeedWorkspace, selectModel, sessionEventsOf, sideChatOf } from './journey'

test.beforeAll(registerSeedWorkspace)

test('a finished side chat lights both dots; clicking the header dot opens it and clears both', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(String(error)))
  await prepareSeedPage(page)

  const parent = await freshParent(page)
  const main = page.locator(`[data-conversation-session="${parent}"]`).first()
  await selectModel(page, main, 'Controlled E2E')
  const child = await openSideChat(page)
  const side = sideChatOf(page)
  await selectModel(page, side, 'Controlled E2E')

  const headerDot = page.locator('[data-sidenote-done="header"]:visible')
  const row = page.locator(`[role="treeitem"][data-row-key="session:${parent}"]`)
  const rowDot = row.locator('[data-sidenote-done="trailing"]')
  // Nothing has completed yet on this fresh parent.
  await expect(headerDot).toHaveCount(0)
  await expect(rowDot).toHaveCount(0)

  const prompt = 'Completion dot E2E'
  await side.locator('[data-composer-input]').fill(prompt)
  await side.locator('[data-composer-input]').press('Enter')
  await expect.poll(() => sessionEventsOf(child).at(-1)?.data.reason?.kind).toBe('completed')

  // Both surfaces read the same source and become visible together.
  await page.mouse.move(0, 0)
  await expect(headerDot).toBeVisible({ timeout: 15_000 })
  await expect(rowDot).toBeVisible({ timeout: 15_000 })
  await expect(headerDot).toHaveAttribute('title', /finished|已完成/)
  await expect(rowDot).toHaveAttribute('title', /finished|已完成/)
  await expect.poll(() => page.evaluate(id => localStorage.getItem(`dsh-sidenote-done:seen:v1:${id}`), child)).toBeNull()
  await page.screenshot({ path: info.outputPath('completion-dot-lit.png') })

  // Clicking the header dot opens/focuses the child and acknowledges it.
  await headerDot.click()
  await expect(side).toBeVisible()
  await expect(headerDot).toHaveCount(0)
  await expect(rowDot).toHaveCount(0)
  await expect.poll(() => page.evaluate(id => localStorage.getItem(`dsh-sidenote-done:seen:v1:${id}`), child)).not.toBeNull()
  await expect(page.getByRole('tab', { name: /^(Side|侧边)/ }).first()).toHaveAttribute('aria-selected', 'true')
  await page.screenshot({ path: info.outputPath('completion-dot-cleared.png') })

  expect(errors).toEqual([])
})

test('after the tab is closed, the row hover action reopens the original child and clears both dots', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(String(error)))
  await prepareSeedPage(page)
  const parent = await freshParent(page)
  const main = page.locator(`[data-conversation-session="${parent}"]`).first()
  await selectModel(page, main, 'Controlled E2E')
  const child = await openSideChat(page)
  const side = sideChatOf(page)
  await selectModel(page, side, 'Controlled E2E')
  await side.locator('[data-composer-input]').fill('Row dot click probe')
  await side.locator('[data-composer-input]').press('Enter')
  await expect.poll(() => sessionEventsOf(child).at(-1)?.data.reason?.kind).toBe('completed')
  await page.mouse.move(0, 0)
  const row = page.locator(`[role="treeitem"][data-row-key="session:${parent}"]`)
  const trailing = row.locator('[data-sidenote-done="trailing"]')
  const headerDot = page.locator('[data-sidenote-done="header"]:visible')
  await expect(trailing).toBeVisible({ timeout: 15_000 })
  await expect(headerDot).toBeVisible()

  // Closing the tab does not acknowledge the result; the dots stay until a dot is clicked.
  const tabId = await side.locator('xpath=ancestor::*[@data-sidebar-right-tab][1]').getAttribute('data-sidebar-right-tab')
  const tab = page.getByRole('tab').filter({ has: page.locator(`[data-sidebar-right-tab="${tabId}"]`) })
  await tab.hover()
  await tab.getByRole('button', { name: /^(Close|关闭)$/ }).click()
  await expect(side).toHaveCount(0)
  await page.mouse.move(0, 0)
  await expect(trailing).toBeVisible()

  // DSH hides the resting trailing strip while the row is hovered and shows the
  // action strip instead; the same dot is there so the click is reachable.
  await row.hover()
  await expect(trailing).toBeHidden()
  const action = row.locator('[data-sidenote-done="action"]')
  await expect(action).toBeVisible()
  await action.click()

  await expect(side).toHaveAttribute('data-sidenote-chat-session', child, { timeout: 30_000 })
  await expect(side).toBeVisible()
  await page.mouse.move(0, 0)
  await expect(headerDot).toHaveCount(0)
  await expect(row.locator('[data-sidenote-done]')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('completion-dot-row-reopened.png') })
  expect(errors).toEqual([])
})
