import React from 'react'
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { FormProvider } from '../../../contexts/FormContext'
import {
  resolveActiveCollectedItems,
  resolveValidationCoverage,
  useFormValidation,
} from './useFormValidation'

const createWrapper = (initialValues = {}) => {
  const Wrapper = ({ children }) => (
    <FormProvider initialValues={initialValues}>{children}</FormProvider>
  )
  return Wrapper
}

describe('useFormValidation', () => {
  const baseHookArgs = [{ data: [] }, () => []]

  it('marks empty required text fields as invalid', () => {
    const { result } = renderHook(() => useFormValidation(...baseHookArgs), {
      wrapper: createWrapper({ name_field: '' }),
    })

    expect(
      result.current.isInvalid({
        required: true,
        field_name: 'name_field',
        element: 'TextInput',
      })
    ).toBe(true)
  })

  it('accepts populated required text fields', () => {
    const { result } = renderHook(() => useFormValidation(...baseHookArgs), {
      wrapper: createWrapper({ name_field: 'Ada' }),
    })

    expect(
      result.current.isInvalid({
        required: true,
        field_name: 'name_field',
        element: 'TextInput',
      })
    ).toBe(false)
  })

  it('marks empty required checkbox groups as invalid', () => {
    const { result } = renderHook(() => useFormValidation(...baseHookArgs), {
      wrapper: createWrapper({ choices: [] }),
    })

    expect(
      result.current.isInvalid({
        required: true,
        field_name: 'choices',
        element: 'Checkboxes',
      })
    ).toBe(true)
  })

  it('does not require a read-only field from a previous section', () => {
    const { result } = renderHook(() => useFormValidation(...baseHookArgs), {
      wrapper: createWrapper({ previous_field: '' }),
    })

    expect(
      result.current.isInvalid({
        required: true,
        readOnly: true,
        field_name: 'previous_field',
        element: 'TextInput',
      })
    ).toBe(false)
  })

  it('ignores optional fields', () => {
    const { result } = renderHook(() => useFormValidation(...baseHookArgs), {
      wrapper: createWrapper({ optional_field: '' }),
    })

    expect(
      result.current.isInvalid({
        required: false,
        field_name: 'optional_field',
        element: 'TextInput',
      })
    ).toBe(false)
  })

  it('does not require a column cell that was removed from the grid', () => {
    const data = [
      { id: 'qa', element: 'Section', field_name: 'qa' },
      {
        id: 'table',
        element: 'DynamicColumnRow',
        field_name: 'table',
        childItems: [['detail', 'radio_visible', 'note']],
      },
      {
        id: 'detail',
        element: 'Label',
        parentId: 'table',
        field_name: 'detail',
        row: 0,
        col: 0,
      },
      {
        id: 'radio_visible',
        element: 'RadioButtons',
        parentId: 'table',
        field_name: 'radio_visible',
        label: 'ผลตรวจ รายละเอียด รูปแบบ ข้อความ',
        required: true,
        row: 0,
        col: 1,
      },
      {
        id: 'note',
        element: 'TextArea',
        parentId: 'table',
        field_name: 'note',
        row: 0,
        col: 2,
      },
      {
        id: 'radio_removed',
        element: 'RadioButtons',
        parentId: 'table',
        field_name: 'radio_removed',
        label: 'ผลตรวจ',
        required: true,
        row: 4,
        col: 1,
      },
    ]
    const answers = { radio_visible: [{ key: 'approve', value: '1' }] }
    const collect = (items) =>
      items.map((item) => ({
        id: item.id,
        element: item.element,
        value: answers[item.field_name],
      }))
    const { result } = renderHook(() => useFormValidation({ data }, collect), {
      wrapper: createWrapper(answers),
    })

    expect(result.current.validateForm().errors).toEqual([])
  })

  it('still requires a column cell that is on the grid', () => {
    const data = [
      { id: 'qa', element: 'Section', field_name: 'qa' },
      {
        id: 'table',
        element: 'DynamicColumnRow',
        field_name: 'table',
        childItems: [['radio_visible']],
      },
      {
        id: 'radio_visible',
        element: 'RadioButtons',
        parentId: 'table',
        field_name: 'radio_visible',
        label: 'ผลตรวจ รายละเอียด',
        required: true,
        row: 0,
        col: 0,
      },
    ]
    const collect = (items) =>
      items.map((item) => ({ id: item.id, element: item.element, value: [] }))
    const { result } = renderHook(() => useFormValidation({ data }, collect), {
      wrapper: createWrapper({ radio_visible: [] }),
    })

    expect(result.current.validateForm().errors).toEqual(['ผลตรวจ รายละเอียด is required!'])
  })

  it('checks correctness from FormContext values', () => {
    const { result } = renderHook(() => useFormValidation(...baseHookArgs), {
      wrapper: createWrapper({ answer_field: 'wrong' }),
    })

    expect(
      result.current.isIncorrect({
        canHaveAnswer: true,
        field_name: 'answer_field',
        element: 'TextInput',
        correct: 'right',
      })
    ).toBe(true)

    expect(
      result.current.isIncorrect({
        canHaveAnswer: true,
        field_name: 'answer_field',
        element: 'TextInput',
        correct: 'wrong',
      })
    ).toBe(false)
  })
})

describe('resolveActiveCollectedItems', () => {
  const items = [
    { id: 's1', element: 'Section' },
    { id: 'creative', element: 'TextInput', value: 'done' },
    { id: 's2', element: 'Section' },
    { id: 'manager', element: 'RadioButtons', value: [{ key: 'approve' }] },
    { id: 's3', element: 'Section' },
    { id: 'later', element: 'TextInput', value: '' },
  ]
  const dataById = new Map([
    ['creative', { id: 'creative', readOnly: true, required: true }],
    ['manager', { id: 'manager', required: true }],
    ['later', { id: 'later', readOnly: true, required: true }],
  ])

  it('validates only the current filled section, not the previous one', () => {
    const active = resolveActiveCollectedItems(items, dataById)
    expect(active.map((item) => item.id)).toEqual(['manager'])
  })

  it('checks required fields only in sections the user filled when the description matches none', () => {
    const items = [
      { id: 's1', element: 'Section' },
      { id: 'qa', element: 'TextInput', value: 'checked' },
      { id: 'qa_required', element: 'TextInput', value: '' },
      { id: 's2', element: 'Section' },
      { id: 'md', element: 'RadioButtons', value: [] },
      { id: 'md_sign', element: 'Signature2', value: { isSigned: false } },
    ]
    const dataById = new Map([
      ['qa', { id: 'qa', field_name: 'qa_note' }],
      ['qa_required', { id: 'qa_required', field_name: 'qa_required', required: true }],
      ['md', { id: 'md', field_name: 'md_decision', required: true }],
      ['md_sign', { id: 'md_sign', field_name: 'md_sign', required: true }],
    ])
    const active = resolveActiveCollectedItems(items, dataById, {
      filledSectionOnly: true,
      originalValues: { qa_note: '', qa_required: '', md_decision: [], md_sign: { isSigned: false } },
    })
    expect(active.map((item) => item.id)).toEqual(['qa', 'qa_required'])
  })

  it('does not require other sections when the user has not filled one in', () => {
    const items = [
      { id: 's1', element: 'Section' },
      { id: 'qa', element: 'TextInput', value: '' },
      { id: 's2', element: 'Section' },
      { id: 'md', element: 'RadioButtons', value: [] },
    ]
    const dataById = new Map([
      ['qa', { id: 'qa', field_name: 'qa_note', required: true }],
      ['md', { id: 'md', field_name: 'md_decision', required: true }],
    ])
    const active = resolveActiveCollectedItems(items, dataById, {
      filledSectionOnly: true,
      originalValues: {},
    })
    expect(active).toEqual([])
  })

  it('ignores a section whose saved answers did not change', () => {
    const items = [
      { id: 's1', element: 'Section' },
      { id: 'qa', element: 'TextInput', value: 'already' },
      { id: 's2', element: 'Section' },
      { id: 'md', element: 'TextInput', value: '' },
    ]
    const dataById = new Map([
      ['qa', { id: 'qa', field_name: 'qa_note', required: true }],
      ['md', { id: 'md', field_name: 'md_decision', required: true }],
    ])
    const active = resolveActiveCollectedItems(items, dataById, {
      filledSectionOnly: true,
      originalValues: { qa_note: 'already' },
    })
    expect(active).toEqual([])
  })

  it('outlines the scrolled section even when it has no required fields', () => {
    const sections = [
      { id: 's11', element: 'Section' },
      { id: 'manager_note', element: 'TextArea', value: 'already saved' },
      { id: 's21', element: 'Section' },
      { id: 'qc_action', element: 'TextArea', value: '' },
    ]
    const dataById = new Map([
      ['manager_note', { id: 'manager_note', field_name: 'manager_note' }],
      ['qc_action', { id: 'qc_action', field_name: 'qc_action' }],
    ])
    const coverage = resolveValidationCoverage(sections, dataById, {
      activeSectionIds: ['s21'],
    })
    expect(coverage.sectionIds).toEqual(['s21'])
  })

  it('outlines the assigned section even when an earlier section still has this user\'s answers', () => {
    const sections = [
      { id: 's11', element: 'Section' },
      { id: 'manager_note', element: 'TextArea', value: 'already saved' },
      { id: 's2', element: 'Section' },
      { id: 'qc_action', element: 'TextArea', value: '' },
    ]
    const dataById = new Map([
      ['manager_note', { id: 'manager_note', field_name: 'manager_note' }],
      ['qc_action', { id: 'qc_action', field_name: 'qc_action', required: true }],
    ])
    const coverage = resolveValidationCoverage(sections, dataById, {
      activeSectionFieldNames: ['qc_action'],
    })
    expect(coverage.sectionIds).toEqual(['s2'])
  })

  it('names the section that validation covers', () => {
    const coverage = resolveValidationCoverage(items, dataById)
    expect(coverage.sectionIds).toEqual(['s2'])
    expect(coverage.items.map((item) => item.id)).toEqual(['manager'])
  })

  it('does not outline every section for a saved image the user did not change', () => {
    const saved = {
      filePath: 'file_7908',
      fileName: 'file_7908',
      blobUrl: '',
      width: null,
      height: null,
    }
    const rewritten = { ...saved, width: 420, height: 80 }
    const sections = [
      { id: 's1', element: 'Section' },
      { id: 'img1', element: 'ImageUpload', value: rewritten },
      { id: 's2', element: 'Section' },
      { id: 'img2', element: 'ImageUpload', value: rewritten },
      { id: 's3', element: 'Section' },
      { id: 'note', element: 'TextInput', value: 'added now' },
    ]
    const dataById = new Map([
      ['img1', { id: 'img1', field_name: 'img1', element: 'ImageUpload' }],
      ['img2', { id: 'img2', field_name: 'img2', element: 'ImageUpload' }],
      ['note', { id: 'note', field_name: 'note', required: true }],
    ])
    const coverage = resolveValidationCoverage(sections, dataById, {
      filledSectionOnly: true,
      originalValues: { img1: saved, img2: saved, note: '' },
    })
    expect(coverage.sectionIds).toEqual(['s3'])
  })

  it('names every section the user changed when the description matches none', () => {
    const changed = [
      { id: 's1', element: 'Section' },
      { id: 'qa', element: 'TextInput', value: 'checked' },
      { id: 's2', element: 'Section' },
      { id: 'md', element: 'TextInput', value: '' },
    ]
    const changedData = new Map([
      ['qa', { id: 'qa', field_name: 'qa_note' }],
      ['md', { id: 'md', field_name: 'md_decision', required: true }],
    ])
    const coverage = resolveValidationCoverage(changed, changedData, {
      filledSectionOnly: true,
      originalValues: { qa_note: '', md_decision: '' },
    })
    expect(coverage.sectionIds).toEqual(['s1'])
  })

  it('does not outline a section until the user fills it in', () => {
    const blank = [
      { id: 's1', element: 'Section' },
      { id: 'qa', element: 'TextInput', value: '' },
      { id: 's2', element: 'Section' },
      { id: 'md', element: 'TextInput', value: '' },
    ]
    const blankData = new Map([
      ['qa', { id: 'qa', field_name: 'qa_note', required: true }],
      ['md', { id: 'md', field_name: 'md_decision', required: true }],
    ])
    const coverage = resolveValidationCoverage(blank, blankData)
    expect(coverage.previewSectionIds).toEqual([])
    expect(coverage.sectionIds).toEqual(['s1', 's2'])
    expect(coverage.items.map((item) => item.id)).toEqual(['qa', 'md'])

    const started = [
      { id: 's1', element: 'Section' },
      { id: 'qa', element: 'TextInput', value: 'Ada' },
      { id: 's2', element: 'Section' },
      { id: 'md', element: 'TextInput', value: '' },
    ]
    const startedCoverage = resolveValidationCoverage(started, blankData)
    expect(startedCoverage.sectionIds).toEqual(['s1'])
    expect(startedCoverage.previewSectionIds).toEqual(['s1'])
  })

  it('outlines the section when its data source has a selected value', () => {
    const started = [
      { id: 'date', element: 'DatePicker', value: '17/12/2569' },
      { id: 's1', element: 'Section' },
      {
        id: 'name',
        element: 'DataSource',
        value: { type: 'user', value: 'Chuenkamon Ruangjarasrote', selectedItem: { name: 'Chuenkamon' } },
      },
      { id: 's2', element: 'Section' },
      { id: 'later', element: 'TextInput', value: '' },
    ]
    const dataById = new Map([
      ['date', { id: 'date', field_name: 'request_date', required: true }],
      ['name', { id: 'name', field_name: 'requester_name', required: true }],
      ['later', { id: 'later', field_name: 'later_note', required: true }],
    ])
    const coverage = resolveValidationCoverage(started, dataById)
    expect(coverage.previewSectionIds).toEqual(['s1'])
  })

  it('outlines a filled section that has no required fields', () => {
    const started = [
      { id: 's1', element: 'Section' },
      { id: 'subject', element: 'TextArea', value: 'xxx' },
      { id: 's2', element: 'Section' },
      { id: 'later', element: 'TextArea', value: '' },
    ]
    const dataById = new Map([
      ['subject', { id: 'subject', field_name: 'change_subject' }],
      ['later', { id: 'later', field_name: 'later_note' }],
    ])
    const coverage = resolveValidationCoverage(started, dataById)
    expect(coverage.previewSectionIds).toEqual(['s1'])
  })

  it('outlines only the leading fields once those are filled', () => {
    const blank = [
      { id: 'intro', element: 'TextInput', value: '' },
      { id: 's1', element: 'Section' },
      { id: 'qa', element: 'TextInput', value: '' },
    ]
    const blankData = new Map([
      ['intro', { id: 'intro', field_name: 'intro_note', required: true }],
      ['qa', { id: 'qa', field_name: 'qa_note', required: true }],
    ])
    expect(resolveValidationCoverage(blank, blankData).previewSectionIds).toEqual([])

    const started = [
      { id: 'intro', element: 'TextInput', value: 'today' },
      { id: 's1', element: 'Section' },
      { id: 'qa', element: 'TextInput', value: '' },
    ]
    expect(resolveValidationCoverage(started, blankData).sectionIds).toEqual([''])
  })

  it('ignores a filled previous section when those fields are read-only', () => {
    const onlyPreviousFilled = [
      { id: 's1', element: 'Section' },
      { id: 'creative', element: 'TextInput', value: 'from sibling' },
      { id: 's2', element: 'Section' },
      { id: 'manager', element: 'RadioButtons', value: [] },
    ]
    const active = resolveActiveCollectedItems(onlyPreviousFilled, dataById)
    expect(active.map((item) => item.id)).toEqual(['manager'])
  })
})
