import { useState } from 'react'
import { TaskItem } from './TaskItem'
import type { TaskNode } from '../../../src/types'

interface Props {
  listId: string
  tasks: TaskNode[]
  onAddTask: (listId: string, title: string, parentId?: string) => void
  onUpdateTask: (listId: string, taskId: string, title: string) => void
  onCompleteTask: (listId: string, taskId: string, completed: boolean) => void
  onDeleteTask: (listId: string, taskId: string) => void
}

export function TaskList({ listId, tasks, onAddTask, onUpdateTask, onCompleteTask, onDeleteTask }: Props) {
  const [addingSubtaskFor, setAddingSubtaskFor] = useState<string | null>(null)
  const [subtaskDraft, setSubtaskDraft] = useState('')
  const [newTaskDraft, setNewTaskDraft] = useState('')

  const commitSubtask = () => {
    const trimmed = subtaskDraft.trim()
    if (trimmed && addingSubtaskFor) {
      onAddTask(listId, trimmed, addingSubtaskFor)
    }
    setAddingSubtaskFor(null)
    setSubtaskDraft('')
  }

  const commitNewTask = () => {
    const trimmed = newTaskDraft.trim()
    if (trimmed) {
      onAddTask(listId, trimmed, undefined)
      setNewTaskDraft('')
    }
  }

  return (
    <div className="flex flex-col py-1">
      {tasks.map(task => (
        <div key={task.id}>
          <TaskItem
            task={task}
            listId={listId}
            onComplete={onCompleteTask}
            onUpdate={onUpdateTask}
            onDelete={onDeleteTask}
            onAddSubtask={(_, parentId) => {
              setAddingSubtaskFor(parentId)
              setSubtaskDraft('')
            }}
          />
          {task.children.map(child => (
            <TaskItem
              key={child.id}
              task={child}
              listId={listId}
              indent
              onComplete={onCompleteTask}
              onUpdate={onUpdateTask}
              onDelete={onDeleteTask}
              onAddSubtask={(_, parentId) => {
                setAddingSubtaskFor(parentId)
                setSubtaskDraft('')
              }}
            />
          ))}
          {addingSubtaskFor === task.id && (
            <div className="pl-6 pr-2 py-1">
              <input
                autoFocus
                className="w-full bg-transparent border-b border-[var(--vscode-focusBorder)] outline-none text-sm"
                placeholder="Subtask title"
                value={subtaskDraft}
                onChange={e => setSubtaskDraft(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') commitSubtask()
                  if (e.key === 'Escape') { setAddingSubtaskFor(null); setSubtaskDraft('') }
                }}
                onBlur={commitSubtask}
              />
            </div>
          )}
        </div>
      ))}

      <div className="px-2 py-1">
        <input
          className="w-full bg-transparent outline-none text-sm opacity-50 focus:opacity-100"
          placeholder="+ Add a task"
          value={newTaskDraft}
          onChange={e => setNewTaskDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') commitNewTask()
            if (e.key === 'Escape') setNewTaskDraft('')
          }}
        />
      </div>
    </div>
  )
}
