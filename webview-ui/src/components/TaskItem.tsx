import { useState } from 'react'
import type { TaskNode } from '../../../src/types'

interface Props {
  task: TaskNode
  listId: string
  indent?: boolean
  onComplete: (listId: string, taskId: string, completed: boolean) => void
  onUpdate: (listId: string, taskId: string, title: string) => void
  onDelete: (listId: string, taskId: string) => void
  onAddSubtask: (listId: string, parentId: string) => void
}

export function TaskItem({ task, listId, indent = false, onComplete, onUpdate, onDelete, onAddSubtask }: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(task.title)
  const [hovered, setHovered] = useState(false)

  const startEdit = () => {
    setDraft(task.title)
    setEditing(true)
  }

  const commitEdit = () => {
    const trimmed = draft.trim()
    if (trimmed && trimmed !== task.title) {
      onUpdate(listId, task.id, trimmed)
    }
    setEditing(false)
  }

  const cancelEdit = () => {
    setDraft(task.title)
    setEditing(false)
  }

  const isComplete = task.status === 'completed'

  return (
    <div
      className={`flex items-center gap-2 px-2 py-1 group ${indent ? 'pl-6' : ''}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <input
        type="checkbox"
        checked={isComplete}
        onChange={() => onComplete(listId, task.id, task.status === 'needsAction')}
        className="shrink-0 cursor-pointer"
        aria-label={`Mark "${task.title}" as complete`}
      />

      {editing ? (
        <input
          autoFocus
          className="flex-1 bg-transparent border-b border-[var(--vscode-focusBorder)] outline-none text-sm"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') commitEdit()
            if (e.key === 'Escape') cancelEdit()
          }}
          onBlur={() => { if (editing) commitEdit() }}
        />
      ) : (
        <span
          className={`flex-1 text-sm cursor-text ${isComplete ? 'line-through opacity-50' : ''}`}
          onClick={startEdit}
        >
          {task.title}
        </span>
      )}

      {hovered && !editing && (
        <div className="flex gap-1 opacity-60">
          <button
            className="text-xs hover:opacity-100"
            title="Add subtask"
            onClick={() => onAddSubtask(listId, task.id)}
          >
            ⤷
          </button>
          <button
            className="text-xs hover:opacity-100"
            title="Delete"
            onClick={() => onDelete(listId, task.id)}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  )
}
