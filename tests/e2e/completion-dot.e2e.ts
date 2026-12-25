/**
 * Completion-unread dots, on a real isolated host.
 *
 * A normally finished side chat is unread until its dot is clicked or its
 * panel is actually shown in the expanded right sidebar. Each side chat is
 * acknowledged on its own; the shared dot clears only after all of them are
 * read. The controlled model completes without credentials.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { freshParent, openSideChat, prepareSeedPage, registerSeedWorkspace, selectModel, sessionEventsOf, sideChatOf } from './journey'

test.beforeAll(registerSeedWorkspace)

const stop = /^(Stop generating|停止生成)$/
const headerDotOf = (page: Page) => page.locator('[data-sidenote-done="header"]:visible')
const rowOf = (page: Page, sessionId: string) => page.locator(`[role="treeitem"][data-row-key="session:${sessionId}"]`)
const tabOf = (page: Page, tabId: string) => page.getByRole('tab').filter({ has: page.locator(`[data-sidebar-right-tab="${tabId}"]`) })
const seenOf = (page: Page, childId: string) => page.evaluate(id => localStorage.getItem(`dsh-sidenote-done:seen:v1:${id}`), childId)
const collapseButton = (page: Page) => page.getByRole('button', { name: /^(Collapse right sidebar|收起右侧边栏)$/ }).first()
const expandButton = (page: Page) => page.getByRole('button', { name: /^(Open right sidebar|打开右侧边栏)$/ }).first()

async function tabIdOf(side: Locator): Promise<string> {
  return (await side.locator('xpath=ancestor::*[@data-sidebar-right-tab][1]').getAttribute('data-sidebar-right-tab'))!
}

async function createAnother(page: Page, parent: string): Promise<string> {
  const before = await sideChatOf(page).getAttribute('data-sidenote-chat-session')
  await page.locator(`[data-conversation-session="${parent}"] [data-composer-input]`).fill('/side')
  await page.getByRole('option', { name: /^side /i }).click()
  await page.getByRole('button', { name: /^(New side chat|新建侧边聊天)/ }).first().click()
  await expect.poll(() => sideChatOf(page).getAttribute('data-sidenote-chat-session')).not.toBe(before)
  await expect(sideChatOf(page).locator('[data-composer-input]')).toBeVisible()
  return (await sideChatOf(page).getAttribute('data-sidenote-chat-session'))!
}

test('a side chat hidden before finishing lights both dots; clicking the header dot opens it and clears both', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(String(error)))
  await prepareSeedPage(page)

  const parent = await freshParent(page)
  const main = page.locator(`[data-conversation-session="${parent}"]`).first()
  await selectModel(page, main, 'Controlled E2E')
  const child = await openSideChat(page)
  const side = sideChatOf(page)
  await selectModel(page, side, 'Controlled E2E')

  const headerDot = headerDotOf(page)
  const row = rowOf(page, parent)
  const rowDot = row.locator('[data-sidenote-done="trailing"]')
  await expect(headerDot).toHaveCount(0)
  await expect(rowDot).toHaveCount(0)

  await side.locator('[data-composer-input]').fill('Completion dot E2E [e2e:steer-window]')
  await side.locator('[data-composer-input]').press('Enter')
  await expect(side.getByRole('button', { name: stop })).toBeVisible()
  // Finish behind the collapsed column: nothing sees this reply yet.
  await collapseButton(page).click()
  await expect(side).toHaveCount(0)
  await expect.poll(() => sessionEventsOf(child).at(-1)?.data.reason?.kind).toBe('completed')

  await page.mouse.move(0, 0)
  await expect(headerDot).toBeVisible({ timeout: 15_000 })
  await expect(rowDot).toBeVisible()
  await expect(headerDot).toHaveAttribute('title', /finished|已完成/)
  await expect.poll(() => seenOf(page, child)).toBeNull()
  await page.screenshot({ path: info.outputPath('completion-dot-lit.png') })

  // Clicking the header dot expands the column, opens the child, and clears both.
  await headerDot.click()
  await expect(side).toHaveAttribute('data-sidenote-chat-session', child)
  await expect(side).toBeVisible()
  await expect.poll(() => seenOf(page, child)).not.toBeNull()
  await expect(headerDot).toHaveCount(0)
  await expect(rowDot).toHaveCount(0)
  await expect(page.getByRole('tab', { name: /^(Side|侧边)/ }).first()).toHaveAttribute('aria-selected', 'true')
  await page.screenshot({ path: info.outputPath('completion-dot-cleared.png') })

  expect(errors).toEqual([])
})

test('from another session, the row hover action opens the finished side chat and clears both dots', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(String(error)))
  await prepareSeedPage(page)

  const seed = process.env.DSH_E2E_SEED_SESSION!
  const parent = await freshParent(page)
  const main = page.locator(`[data-conversation-session="${parent}"]`).first()
  await selectModel(page, main, 'Controlled E2E')
  const child = await openSideChat(page)
  const side = sideChatOf(page)
  await selectModel(page, side, 'Controlled E2E')

  await side.locator('[data-composer-input]').fill('Row action E2E [e2e:steer-window]')
  await side.locator('[data-composer-input]').press('Enter')
  await expect(side.getByRole('button', { name: stop })).toBeVisible()
  // Leave the source session while the side chat is still replying: its panel
  // is no longer displayed, so completion has to stay unread.
  await page.locator(`[role="treeitem"][data-row-key="session:${seed}"]`).click()
  await expect(page.locator('[data-conversation-session]').first()).toHaveAttribute('data-conversation-session', seed)
  await expect.poll(() => sessionEventsOf(child).at(-1)?.data.reason?.kind).toBe('completed')

  const row = rowOf(page, parent)
  const trailing = row.locator('[data-sidenote-done="trailing"]')
  await page.mouse.move(0, 0)
  await expect(trailing).toBeVisible({ timeout: 15_000 })
  await expect(headerDotOf(page)).toHaveCount(0)
  await expect.poll(() => seenOf(page, child)).toBeNull()

  // DSH hides the trailing resting strip on hover and shows the action strip
  // instead. The same dot there is the clickable seat for the row.
  await row.hover()
  await expect(trailing).toBeHidden()
  const action = row.locator('[data-sidenote-done="action"]')
  await expect(action).toBeVisible()
  await page.screenshot({ path: info.outputPath('completion-dot-row-action.png') })
  await action.click()

  await expect(page.locator('[data-conversation-session]').first()).toHaveAttribute('data-conversation-session', parent)
  await expect(sideChatOf(page)).toHaveAttribute('data-sidenote-chat-session', child, { timeout: 30_000 })
  await expect(sideChatOf(page)).toBeVisible()
  await expect.poll(() => seenOf(page, child)).not.toBeNull()
  await page.mouse.move(0, 0)
  await expect(headerDotOf(page)).toHaveCount(0)
  await expect(row.locator('[data-sidenote-done]')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('completion-dot-row-opened.png') })

  expect(errors).toEqual([])
})

test('each displayed side chat is marked read on its own; the dots clear only when every one is read', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(String(error)))
  await prepareSeedPage(page)

  const parent = await freshParent(page)
  const main = page.locator(`[data-conversation-session="${parent}"]`).first()
  await selectModel(page, main, 'Controlled E2E')
  const first = await openSideChat(page)
  let side = sideChatOf(page)
  await selectModel(page, side, 'Controlled E2E')
  const firstTab = await tabIdOf(side)
  const second = await createAnother(page, parent)
  side = sideChatOf(page)
  await selectModel(page, side, 'Controlled E2E')
  const secondTab = await tabIdOf(side)

  const headerDot = headerDotOf(page)
  const row = rowOf(page, parent)

  // Chat 2 finishes while chat 1 is on screen instead: chat 2 is hidden and unread.
  await side.locator('[data-composer-input]').fill('Second unread side chat [e2e:steer-window]')
  await side.locator('[data-composer-input]').press('Enter')
  await expect(side.getByRole('button', { name: stop })).toBeVisible()
  await tabOf(page, firstTab).click()
  await expect(side).toHaveAttribute('data-sidenote-chat-session', first)
  await expect.poll(() => sessionEventsOf(second).at(-1)?.data.reason?.kind).toBe('completed')
  await page.mouse.move(0, 0)
  await expect(headerDot).toBeVisible({ timeout: 15_000 })
  await expect(side).toHaveAttribute('data-sidenote-chat-session', first)
  await expect.poll(() => seenOf(page, second)).toBeNull()

  // Chat 1 finishes after the column is collapsed: both chats are now unread.
  await side.locator('[data-composer-input]').fill('First unread side chat [e2e:steer-window]')
  await side.locator('[data-composer-input]').press('Enter')
  await expect(side.getByRole('button', { name: stop })).toBeVisible()
  await collapseButton(page).click()
  await expect(side).toHaveCount(0)
  await expect.poll(() => sessionEventsOf(first).at(-1)?.data.reason?.kind).toBe('completed')
  await page.mouse.move(0, 0)
  await expect(headerDot).toHaveAttribute('title', /2 (?:side chats|条侧边问答)/, { timeout: 15_000 })
  await expect.poll(() => seenOf(page, first)).toBeNull()
  await expect.poll(() => seenOf(page, second)).toBeNull()
  await page.screenshot({ path: info.outputPath('completion-dot-two-unread.png') })

  // Expanding shows the active tab (chat 1) only: chat 1 is read, chat 2 is
  // still unread, so the shared dot must stay.
  await expandButton(page).click()
  await expect(side).toHaveAttribute('data-sidenote-chat-session', first)
  await expect(side).toBeVisible()
  await expect.poll(() => seenOf(page, first)).not.toBeNull()
  await expect(headerDot).toBeVisible()
  await expect(headerDot).not.toHaveAttribute('title', /2 (?:side chats|条侧边问答)/)
  await expect.poll(() => seenOf(page, second)).toBeNull()
  await page.screenshot({ path: info.outputPath('completion-dot-one-of-two-read.png') })

  // Showing chat 2 reads it too; now every finished side chat is read and the
  // dot disappears immediately.
  await tabOf(page, secondTab).click()
  await expect(side).toHaveAttribute('data-sidenote-chat-session', second)
  await expect.poll(() => seenOf(page, second)).not.toBeNull()
  await expect(headerDot).toHaveCount(0)
  await page.mouse.move(0, 0)
  await expect(row.locator('[data-sidenote-done]')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('completion-dot-all-read.png') })

  expect(errors).toEqual([])
})
