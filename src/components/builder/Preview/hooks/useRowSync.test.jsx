import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { buildSwitchedTextElement } from '../../ElementEditor/utils/switchTextElementType'
import { useRowSync } from './useRowSync'

const targets = [
  ['TextArea', ['canHaveAnswer']],
  ['DataSource', ['sourceType', 'formSource', 'formField']],
  ['Signature2', ['position', 'specificRole']],
  [
    'DatePicker',
    [
      'dateFormat',
      'timeFormat',
      'showTimeSelect',
      'showTimeSelectOnly',
      'defaultToday',
      'readOnly',
    ],
  ],
]

describe('useRowSync text element type switches', () => {
  it.each(targets)(
    'converts every synchronized sibling from TextInput to %s',
    (targetType, targetKeys) => {
      const parent = {
        id: 'table-1',
        element: 'DynamicColumnRow',
        columns: [{ isSync: true }],
        childItems: [['text-1'], ['text-2']],
      }
      const first = {
        id: 'text-1',
        element: 'TextInput',
        text: 'Text Input',
        field_name: 'text_1',
        label: 'Name',
        formularKey: 'name_1',
        parentId: parent.id,
        row: 0,
        col: 0,
        cellName: 'r1c1',
      }
      const sibling = {
        ...first,
        id: 'text-2',
        field_name: 'text_2',
        formularKey: 'name_2',
        row: 1,
        cellName: 'r2c1',
        value: 'Per-row answer',
      }
      const changed = buildSwitchedTextElement(first, first, targetType)
      const items = new Map([
        [parent.id, parent],
        [first.id, changed],
        [sibling.id, sibling],
      ])
      const updateElement = vi.fn((updated) => {
        items.set(updated.id, updated)
      })
      const getDataById = (id) => items.get(id)
      const { result } = renderHook(() => useRowSync(getDataById, updateElement))

      act(() => {
        result.current.syncRowChanges(changed)
      })

      expect(updateElement).toHaveBeenCalledTimes(1)
      const updatedSibling = updateElement.mock.calls[0][0]
      expect(updatedSibling.element).toBe(targetType)
      expect(updatedSibling.id).toBe('text-2')
      expect(updatedSibling.field_name).toBe('text_2')
      expect(updatedSibling.parentId).toBe(parent.id)
      expect(updatedSibling.row).toBe(1)
      expect(updatedSibling.col).toBe(0)
      expect(updatedSibling.cellName).toBe('r2c1')
      expect(updatedSibling.label).toBe('Name')
      expect(updatedSibling.value).toBeUndefined()
      targetKeys.forEach((key) => {
        expect(updatedSibling).toHaveProperty(key)
      })
      if (targetType !== 'TextInput') {
        expect(updatedSibling.formularKey).toBeUndefined()
      }
    }
  )

  it('does not convert siblings when synchronization is disabled', () => {
    const parent = {
      id: 'table-1',
      element: 'DynamicColumnRow',
      columns: [{ isSync: false }],
      childItems: [['text-1'], ['text-2']],
    }
    const first = {
      id: 'text-1',
      element: 'TextInput',
      parentId: parent.id,
      row: 0,
      col: 0,
    }
    const sibling = {
      ...first,
      id: 'text-2',
      row: 1,
    }
    const changed = buildSwitchedTextElement(first, first, 'DatePicker')
    const items = new Map([
      [parent.id, parent],
      [first.id, changed],
      [sibling.id, sibling],
    ])
    const updateElement = vi.fn()
    const { result } = renderHook(() =>
      useRowSync((id) => items.get(id), updateElement)
    )

    act(() => {
      result.current.syncRowChanges(changed)
    })

    expect(updateElement).not.toHaveBeenCalled()
  })
})
