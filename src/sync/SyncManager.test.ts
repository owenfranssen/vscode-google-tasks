import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { SyncManager } from './SyncManager'
import type { TasksClient } from '../api/TasksClient'

function makeClient(): TasksClient {
  return {
    getLists: vi.fn().mockResolvedValue([{ id: 'list1', title: 'My Tasks' }]),
    getTasks: vi.fn().mockResolvedValue([]),
    createTask: vi.fn(),
    updateTask: vi.fn(),
    completeTask: vi.fn(),
    deleteTask: vi.fn()
  } as unknown as TasksClient
}

describe('SyncManager', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('calls onState immediately on start', async () => {
    const client = makeClient()
    const onState = vi.fn()
    const { workspace } = await import('vscode')
    vi.mocked(workspace.getConfiguration).mockReturnValue({ get: () => 5 } as any)

    const mgr = new SyncManager(client, onState)
    await mgr.start('list1')

    expect(client.getLists).toHaveBeenCalledOnce()
    expect(client.getTasks).toHaveBeenCalledWith('list1')
    expect(onState).toHaveBeenCalledOnce()
  })

  it('calls onState again after interval elapses', async () => {
    const client = makeClient()
    const onState = vi.fn()
    const { workspace } = await import('vscode')
    vi.mocked(workspace.getConfiguration).mockReturnValue({ get: () => 1 } as any)

    const mgr = new SyncManager(client, onState)
    await mgr.start('list1')
    expect(onState).toHaveBeenCalledTimes(1)

    // Advance exactly 1 minute — fires the timer and flushes microtasks
    await vi.advanceTimersByTimeAsync(60_000)

    expect(onState).toHaveBeenCalledTimes(2)
    mgr.stop() // stop to prevent further scheduling
  })

  it('refresh triggers an immediate fetch', async () => {
    const client = makeClient()
    const onState = vi.fn()
    const { workspace } = await import('vscode')
    vi.mocked(workspace.getConfiguration).mockReturnValue({ get: () => 5 } as any)

    const mgr = new SyncManager(client, onState)
    await mgr.start('list1')
    await mgr.refresh()

    expect(onState).toHaveBeenCalledTimes(2)
  })

  it('stop cancels the interval', async () => {
    const client = makeClient()
    const onState = vi.fn()
    const { workspace } = await import('vscode')
    vi.mocked(workspace.getConfiguration).mockReturnValue({ get: () => 1 } as any)

    const mgr = new SyncManager(client, onState)
    await mgr.start('list1')
    mgr.stop()

    vi.advanceTimersByTime(60_000)
    await Promise.resolve()

    // Only the initial call — interval was stopped
    expect(onState).toHaveBeenCalledTimes(1)
  })

  it('switchList updates currentListId and re-fetches', async () => {
    const client = makeClient()
    const onState = vi.fn()
    const { workspace } = await import('vscode')
    vi.mocked(workspace.getConfiguration).mockReturnValue({ get: () => 5 } as any)

    const mgr = new SyncManager(client, onState)
    await mgr.start('list1')
    mgr.switchList('list2')
    // Flush microtasks for the fire-and-forget _fetch() in switchList
    await Promise.resolve()
    await Promise.resolve()
    mgr.stop()

    expect(client.getTasks).toHaveBeenCalledWith('list2')
  })
})
