import * as vscode from 'vscode'
import type { TasksClient } from '../api/TasksClient'
import type { WebviewState } from '../types'

type StateCallback = (state: Omit<WebviewState, 'isAuthenticated'>) => void

export class SyncManager {
  private timer: ReturnType<typeof setTimeout> | null = null
  private currentListId: string = ''

  constructor(
    private readonly client: TasksClient,
    private readonly onState: StateCallback
  ) {}

  async start(listId: string): Promise<void> {
    this.currentListId = listId
    await this._fetch()
    this._scheduleOnce()
    vscode.window.onDidChangeWindowState(state => {
      if (state.focused) {
        this._fetch()
        this._scheduleOnce()
      } else {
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
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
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

  private _scheduleOnce(): void {
    this.stop()
    this.timer = setTimeout(() => {
      this.timer = null
      this._fetch()
    }, this._getIntervalMs())
  }
}
