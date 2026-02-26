import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { TaskList } from './TaskList'
import type { TaskNode } from '../../../src/types'

const tasks: TaskNode[] = [
  {
    id: 't1',
    title: 'Buy groceries',
    status: 'needsAction',
    position: '1',
    children: [
      { id: 't2', title: 'Milk', status: 'needsAction', position: '2', parent: 't1', children: [] }
    ]
  },
  { id: 't3', title: 'Call dentist', status: 'needsAction', position: '3', children: [] }
]

const makeHandlers = () => ({
  listId: 'l1',
  onAddTask: vi.fn(),
  onUpdateTask: vi.fn(),
  onCompleteTask: vi.fn(),
  onDeleteTask: vi.fn()
})

describe('TaskList', () => {
  it('renders all root tasks', () => {
    render(<TaskList tasks={tasks} {...makeHandlers()} />)
    expect(screen.getByText('Buy groceries')).toBeInTheDocument()
    expect(screen.getByText('Call dentist')).toBeInTheDocument()
  })

  it('renders subtasks', () => {
    render(<TaskList tasks={tasks} {...makeHandlers()} />)
    expect(screen.getByText('Milk')).toBeInTheDocument()
  })

  it('calls onAddTask when typing in the add-task input and pressing Enter', async () => {
    const h = makeHandlers()
    render(<TaskList tasks={[]} {...h} />)
    const input = screen.getByPlaceholderText(/add a task/i)
    await userEvent.type(input, 'New task{Enter}')
    expect(h.onAddTask).toHaveBeenCalledWith('l1', 'New task', undefined)
  })

  it('does not call onAddTask when input is empty', async () => {
    const h = makeHandlers()
    render(<TaskList tasks={[]} {...h} />)
    const input = screen.getByPlaceholderText(/add a task/i)
    await userEvent.type(input, '{Enter}')
    expect(h.onAddTask).not.toHaveBeenCalled()
  })

  it('clears the add-task input after submission', async () => {
    const h = makeHandlers()
    render(<TaskList tasks={[]} {...h} />)
    const input = screen.getByPlaceholderText(/add a task/i) as HTMLInputElement
    await userEvent.type(input, 'New task{Enter}')
    expect(input.value).toBe('')
  })
})
