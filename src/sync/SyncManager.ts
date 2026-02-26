import * as vscode from 'vscode'
import type { TasksClient } from '../api/TasksClient'
import type { WebviewState } from '../types'

type StateCallback = (state: Omit<WebviewState, 'isAuthenticated'>) => void

export class SyncManager {
  private timer: ReturnType<typeof setTimeout> | null = null
  private running = false
  private currentListId: string = ''
  private focusDisposable: { dispose(): void } | null = null

  constructor(
    private readonly client: TasksClient,
    private readonly onState: StateCallback
  ) {}

  async start(listId: string): Promise<void> {
    this.running = true
    this.currentListId = listId
    await this._fetch()
    this._schedule()
    this.focusDisposable = vscode.window.onDidChangeWindowState(state => {
      if (state.focused && !this.running) {
        this.running = true
        this._fetch()
        this._schedule()
      } else if (!state.focused) {
        this.stop()
      }
    })
  }

  async refresh(): Promise<void> {
    await this._fetch()
  }

  switchList(listId: string): void {
    this.currentListId = listId
    this._fetch()
  }

  stop(): void {
    this.running = false
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    this.focusDisposable?.dispose()
    this.focusDisposable = null
  }

  private async _fetch(): Promise<void> {
    if (!this.currentListId) return
    const [taskLists, tasks] = await Promise.all([
      this.client.getLists(),
      this.client.getTasks(this.currentListId)
    ])
    this.onState({ taskLists, currentListId: this.currentListId, tasks })
  }

  private _getIntervalMs(): number {
    const minutes = vscode.workspace
      .getConfiguration('googleTasks')
      .get<number>('syncIntervalMinutes') ?? 5
    return minutes * 60_000
  }

  private _schedule(): void {
    if (!this.running) return
    this.timer = setTimeout(() => {
      this.timer = null
      if (!this.running) return
      this._fetch().then(() => this._schedule())
    }, this._getIntervalMs())
  }
}
