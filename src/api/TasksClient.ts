import { google } from '@googleapis/tasks'
import type { OAuth2Client } from 'google-auth-library'
import type { TaskList, Task, TaskNode } from '../types'

export class TasksClient {
  private client: ReturnType<typeof google.tasks>

  constructor(auth: OAuth2Client) {
    this.client = google.tasks({ version: 'v1', auth })
  }

  async getLists(): Promise<TaskList[]> {
    const res = await this.client.tasklists.list()
    return (res.data.items ?? []).map(l => ({ id: l.id!, title: l.title! }))
  }

  async getTasks(listId: string): Promise<TaskNode[]> {
    const res = await this.client.tasks.list({
      tasklist: listId,
      showCompleted: true,
      showHidden: false
    })
    const flat: TaskNode[] = (res.data.items ?? []).map(t => ({
      id: t.id!,
      title: t.title ?? '',
      status: (t.status ?? 'needsAction') as Task['status'],
      parent: t.parent ?? undefined,
      position: t.position ?? '',
      children: []
    }))
    return buildTree(flat)
  }

  async createTask(listId: string, title: string, parentId?: string): Promise<void> {
    await this.client.tasks.insert({
      tasklist: listId,
      requestBody: { title, ...(parentId ? { parent: parentId } : {}) }
    })
  }

  async updateTask(listId: string, taskId: string, updates: { title: string }): Promise<void> {
    await this.client.tasks.patch({
      tasklist: listId,
      task: taskId,
      requestBody: updates
    })
  }

  async setTaskStatus(listId: string, taskId: string, status: 'needsAction' | 'completed'): Promise<void> {
    await this.client.tasks.patch({
      tasklist: listId,
      task: taskId,
      requestBody: { status }
    })
  }

  async deleteTask(listId: string, taskId: string): Promise<void> {
    await this.client.tasks.delete({ tasklist: listId, task: taskId })
  }
}

export function buildTree(flat: TaskNode[]): TaskNode[] {
  const map = new Map(flat.map(t => [t.id, t]))
  const roots: TaskNode[] = []
  for (const task of flat) {
    if (task.parent && map.has(task.parent)) {
      map.get(task.parent)!.children.push(task)
    } else {
      roots.push(task)
    }
  }
  return roots
}
