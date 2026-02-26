import { describe, it, expect } from 'vitest'
import { buildTree } from './TasksClient'
import type { TaskNode } from '../types'

describe('buildTree', () => {
  it('returns root tasks with no parent', () => {
    const flat: TaskNode[] = [
      { id: 'a', title: 'A', status: 'needsAction', position: '1', children: [] },
      { id: 'b', title: 'B', status: 'needsAction', position: '2', children: [] }
    ]
    const result = buildTree(flat)
    expect(result).toHaveLength(2)
    expect(result[0].id).toBe('a')
    expect(result[1].id).toBe('b')
  })

  it('nests children under their parent', () => {
    const flat: TaskNode[] = [
      { id: 'a', title: 'A', status: 'needsAction', position: '1', children: [] },
      { id: 'b', title: 'B', status: 'needsAction', position: '2', parent: 'a', children: [] },
      { id: 'c', title: 'C', status: 'needsAction', position: '3', parent: 'a', children: [] }
    ]
    const result = buildTree(flat)
    expect(result).toHaveLength(1)
    expect(result[0].children).toHaveLength(2)
    expect(result[0].children[0].id).toBe('b')
    expect(result[0].children[1].id).toBe('c')
  })

  it('handles empty list', () => {
    expect(buildTree([])).toEqual([])
  })

  it('ignores children whose parent does not exist', () => {
    const flat: TaskNode[] = [
      { id: 'a', title: 'A', status: 'needsAction', position: '1', parent: 'missing', children: [] }
    ]
    const result = buildTree(flat)
    // orphan tasks (parent not in list) should be treated as roots
    expect(result).toHaveLength(1)
  })
})
