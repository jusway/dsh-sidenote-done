// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Context } from '../src/client/host/contracts.ts'
import { SIDE_TAB_TYPE } from '../src/client/sidechat/model.ts'
import { clearNativeRuntime, sideChatOpening } from '../src/client/sidechat/native.ts'
import { writeSideChatMeta } from '../src/client/sidechat/metaStore.ts'
import { clearCompletionReveals, openFinishedSideChat, sessionSettled } from '../src/client/sidechat/completion-reveal.ts'
import {
  finishedSideChats,
  isUnreadCompletion,
  markSideChatRead,
  markSideChatSeen,
  sideChatTitle,
  sideChildren,
  subscribeSeen,
  type CompletionStatus,
} from '../src/client/sidechat/completion.ts'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  document.body.innerHTML = ''
  clearNativeRuntime()
  vi.useFakeTimers()
  vi.setSystemTime(1000)
})

afterEach(() => {
  clearCompletionReveals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

// ── Derivation ───────────────────────────────────────────────────────────────

describe('completion derivation', () => {
  const rows = [
    { id: 'older', origin: 'side', parentId: 'parent', displayTitle: 'Older', updatedAt: 10 },
    { id: 'newer', origin: 'side', parentId: 'parent', title: 'Newer', updatedAt: 20 },
    { id: 'failed', origin: 'side', parentId: 'parent', displayTitle: 'Failed', updatedAt: 30 },
    { id: 'archived', origin: 'side', parentId: 'parent', displayTitle: 'Archived', updatedAt: 40 },
    { id: 'main', origin: 'main', parentId: 'parent', displayTitle: 'Main', updatedAt: 50 },
    { id: 'elsewhere', origin: 'side', parentId: 'other', displayTitle: 'Elsewhere', updatedAt: 60 },
  ]
  const list = { byId: Object.fromEntries(rows.map(row => [row.id, row])) }
  const statuses = new Map<string, CompletionStatus>([
    ['older', { completionUnread: true }],
    ['newer', { completionUnread: true }],
    ['failed', { completionUnread: true, completionFailed: true }],
    ['archived', { completionUnread: true }],
    ['main', { completionUnread: true }],
  ])

  it('collects only side children of the asked parent', () => {
    expect(sideChildren(list, 'parent').map(row => row.id)).toEqual(['older', 'newer', 'failed', 'archived'])
    expect(sideChildren(list, 'nobody')).toEqual([])
    expect(sideChildren(undefined, 'parent')).toEqual([])
  })

  it('keeps normally completed, unread, non-archived side chats newest first', () => {
    const finished = finishedSideChats(sideChildren(list, 'parent'), statuses, new Set(['archived']))
    expect(finished.map(row => row.id)).toEqual(['newer', 'older'])
  })

  it('only a normal unread completion counts', () => {
    expect(isUnreadCompletion(undefined)).toBe(false)
    expect(isUnreadCompletion({})).toBe(false)
    expect(isUnreadCompletion({ completionUnread: false })).toBe(false)
    expect(isUnreadCompletion({ completionUnread: true })).toBe(true)
    expect(isUnreadCompletion({ completionUnread: true, completionFailed: true })).toBe(false)
  })

  it('a local acknowledgement hides the dot until updatedAt moves forward', () => {
    const listeners = new Set<() => void>()
    const listener = vi.fn()
    const unsubscribe = subscribeSeen(() => { listener(); for (const fn of listeners) fn() })
    const seenRows = [
      { id: 'seen-newer', origin: 'side', parentId: 'parent', displayTitle: 'Newer', updatedAt: 20 },
      { id: 'seen-older', origin: 'side', parentId: 'parent', displayTitle: 'Older', updatedAt: 10 },
    ]
    const seenList = { byId: Object.fromEntries(seenRows.map(row => [row.id, row])) }
    const seenStatuses = new Map<string, CompletionStatus>([
      ['seen-newer', { completionUnread: true }],
      ['seen-older', { completionUnread: true }],
    ])
    markSideChatSeen('seen-newer', 20)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(finishedSideChats(sideChildren(seenList, 'parent'), seenStatuses, new Set())).toEqual([seenRows[1]])
    const advanced = { byId: { ...seenList.byId, 'seen-newer': { ...seenRows[0], updatedAt: 30 } } }
    expect(finishedSideChats(sideChildren(advanced, 'parent'), seenStatuses, new Set()).map(row => row.id)).toEqual(['seen-newer', 'seen-older'])
    unsubscribe()
  })

  it('titles prefer the durable title and stop at 48 characters', () => {
    expect(sideChatTitle({ id: 'a', title: 'Title', displayTitle: 'Display' }, 'Side')).toBe('Title')
    expect(sideChatTitle({ id: 'a', displayTitle: 'Display' }, 'Side')).toBe('Display')
    expect(sideChatTitle({ id: 'a' }, 'Side')).toBe('Side')
    expect(sideChatTitle({ id: 'a', title: 'x'.repeat(50) }, 'Side')).toBe('x'.repeat(47) + '…')
  })
})

// ── Reading acknowledgement ─────────────────────────────────────────────────

describe('markSideChatRead', () => {
  it('uses the dedicated status service when present', () => {
    const mark = vi.fn(() => Promise.resolve())
    const ctx = { get: (name: string) => name === 'uiSession.sessionStatus' ? { mark } : undefined } as unknown as Context
    markSideChatRead(ctx, 'child-read')
    expect(mark).toHaveBeenCalledWith('child-read', false)
  })

  it('falls back to the legacy uiSession status face', () => {
    const mark = vi.fn(() => Promise.resolve())
    const ctx = { get: (name: string) => name === 'uiSession' ? { sessionStatus: { mark } } : undefined } as unknown as Context
    markSideChatRead(ctx, 'child-legacy')
    expect(mark).toHaveBeenCalledWith('child-legacy', false)
  })

  it('warns without throwing when no status face exists', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const ctx = { get: () => undefined } as unknown as Context
    expect(() => markSideChatRead(ctx, 'child-none')).not.toThrow()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('uiSession.sessionStatus is unavailable'))
  })
})

// ── Reveal flow ─────────────────────────────────────────────────────────────

function fixture() {
  let current = 'parent'
  let mounted: string | undefined = 'parent'
  let expanded = true
  const tabs: Array<{ id: string; kind: string; title: string }> = []
  let active = ''
  const face = {
    close: vi.fn(),
    openTab: vi.fn((kind: string) => {
      const id = `tab-${tabs.length + 1}`
      tabs.push({ id, kind, title: 'Side' })
      active = id
      expanded = true
    }),
    focus: vi.fn((id: string) => { active = id }),
    isExpanded: () => expanded,
    toggleExpanded: vi.fn(() => { expanded = !expanded }),
    active: () => tabs.find(tab => tab.id === active),
    tabsIn: () => tabs,
    mounted: { getSnapshot: () => mounted, subscribe: () => () => {} },
  }
  const uiWorkspace = {
    openSession: vi.fn((id: string) => { current = id; mounted = id }),
  }
  const ctx = {
    sessions: { list: { getSnapshot: () => ({ byId: {}, current }), subscribe: () => () => {} } },
    workspaces: { list: { getSnapshot: () => ({ archivedSessionIds: [] }), subscribe: () => () => {} } },
    get: (name: string) => name === 'sidebarRight' ? face : name === 'uiWorkspace' ? uiWorkspace : undefined,
  } as unknown as Context
  return {
    ctx,
    face,
    uiWorkspace,
    tabs,
    get expanded() { return expanded },
    setCurrent(id: string) { current = id; mounted = id },
    setMounted(id: string | undefined) { mounted = id },
    setExpanded(value: boolean) { expanded = value },
    addTab(id: string, childId?: string) {
      tabs.push({ id, kind: SIDE_TAB_TYPE, title: id })
      active = id
      writeSideChatMeta({ sessionId: 'parent', tabId: id, childId, number: tabs.length, createdAt: 1 })
    },
  }
}

describe('openFinishedSideChat', () => {
  it('opens the original child in a new tab and expands a collapsed column', async () => {
    const host = fixture()
    host.setExpanded(false)
    openFinishedSideChat(host.ctx, 'parent', 'child-new')
    expect(host.face.toggleExpanded).toHaveBeenCalledTimes(1)
    expect(host.face.openTab).toHaveBeenCalledWith(SIDE_TAB_TYPE, { params: { parentSessionId: 'parent', childId: 'child-new' } })
    expect(sideChatOpening('parent', 'tab-1')?.childId).toBe('child-new')
    await vi.advanceTimersByTimeAsync(150)
    expect(host.face.active()?.id).toBe('tab-1')
    expect(host.expanded).toBe(true)
    expect(host.face.openTab).toHaveBeenCalledTimes(1)
  })

  it('focuses an open tab already bound to the child instead of opening another', async () => {
    const host = fixture()
    host.addTab('tab-old', 'child-old')
    host.addTab('tab-other', 'child-other')
    // addTab made the other child active; the old child must be focused, not duplicated.
    openFinishedSideChat(host.ctx, 'parent', 'child-old')
    expect(host.face.openTab).not.toHaveBeenCalled()
    expect(host.face.focus).toHaveBeenCalledWith('tab-old')
    await vi.advanceTimersByTimeAsync(150)
    expect(host.face.active()?.id).toBe('tab-old')
  })

  it('switches the main view to the source session before opening', async () => {
    const host = fixture()
    host.setCurrent('other')
    openFinishedSideChat(host.ctx, 'parent', 'child-switch')
    expect(host.uiWorkspace.openSession).toHaveBeenCalledWith('parent')
    expect(host.face.openTab).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(150)
    expect(host.face.active()?.id).toBe('tab-1')
  })

  it('waits for the main view and the mounted sidebar to reach the source session', async () => {
    const host = fixture()
    host.setCurrent('other')
    host.uiWorkspace.openSession.mockImplementationOnce(() => {})
    openFinishedSideChat(host.ctx, 'parent', 'child-wait')
    expect(host.face.openTab).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(150)
    expect(host.face.openTab).not.toHaveBeenCalled()
    host.setCurrent('parent')
    host.setMounted('other')
    await vi.advanceTimersByTimeAsync(150)
    expect(host.face.openTab).not.toHaveBeenCalled()
    host.setMounted('parent')
    await vi.advanceTimersByTimeAsync(150)
    expect(host.face.openTab).toHaveBeenCalledTimes(1)
  })

  it('does not write into a sidebar still mounted for the old session', () => {
    const host = fixture()
    expect(sessionSettled(host.ctx, 'parent', host.face)).toBe(true)
    host.setMounted('other')
    expect(sessionSettled(host.ctx, 'parent', host.face)).toBe(false)
    host.setMounted('parent')
    host.setCurrent('other')
    expect(sessionSettled(host.ctx, 'parent', host.face)).toBe(false)
  })
})
