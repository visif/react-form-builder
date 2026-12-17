/**
 * useFormValidation Hook
 *
 * Validates form fields using FormContext as the single source of truth.
 */
import { useCallback, useMemo } from 'react'

import { useFormContext } from '../../../contexts/FormContext'
import type { FormElementData, FormFieldValue, FormValues, ReactFormGeneratorProps } from '../../../types/form'
import { isSignedSignatureValue } from '../../../utils/signatureCollect'
import { convertAnswerData } from '../utils/formHelpers'

export type CollectedFormItem = {
  id?: string
  element?: string
  value?: unknown
}

const isFilledSectionInput = (item: CollectedFormItem): boolean => {
  if (
    !item ||
    item.element === 'Section' ||
    item.element === 'Table' ||
    item.element === 'Dropdown' ||
    item.element === 'Range'
  ) {
    return false
  }

  const { value } = item
  if (Array.isArray(value) && value.length > 0) {
    return true
  }
  if (typeof value !== 'object' && !Array.isArray(value) && !!value) {
    return true
  }
  if (
    item.element === 'FileUpload' &&
    value &&
    typeof value === 'object' &&
    Array.isArray((value as { fileList?: unknown[] }).fileList) &&
    (value as { fileList: unknown[] }).fileList.length > 0
  ) {
    return true
  }
  if (
    item.element === 'ImageUpload' &&
    value &&
    typeof value === 'object' &&
    !!(value as { filePath?: string }).filePath
  ) {
    return true
  }
  if (item.element === 'Signature' || item.element === 'Signature2') {
    return isSignedSignatureValue(value)
  }
  // DataSource and Dataset store the chosen text on `value`, not as a string.
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const selected = (value as { value?: unknown }).value
    if (Array.isArray(selected)) {
      return selected.length > 0
    }
    return selected != null && String(selected).trim() !== ''
  }
  return false
}

const isReadOnlyDataItem = (item: FormElementData | undefined): boolean =>
  Boolean(item?.readOnly)

const cellRefId = (cell: unknown): string => {
  if (cell == null || cell === '') {
    return ''
  }
  if (typeof cell === 'object') {
    const id = (cell as { id?: unknown }).id
    return id == null || id === '' ? '' : String(id)
  }
  return String(cell)
}

/** Ids actually drawn in a column row. A removed row can leave the cell in the flat list. */
export const collectPlacedChildIds = (data: FormElementData[]): Set<string> => {
  const placed = new Set<string>()
  data.forEach((item) => {
    const grid = item.childItems
    if (!Array.isArray(grid)) {
      return
    }
    const rows = Array.isArray(grid[0]) ? (grid as unknown[][]) : [grid as unknown[]]
    rows.forEach((row) => {
      if (!Array.isArray(row)) {
        return
      }
      row.forEach((cell) => {
        const id = cellRefId(cell)
        if (id) {
          placed.add(id)
        }
      })
    })
  })
  return placed
}

/**
 * Column cells render from the parent grid. A cell that still has parentId
 * after its row was deleted is not on the form, so it cannot be required.
 */
export const isRenderedFormItem = (
  item: FormElementData | undefined,
  dataById: Map<string, FormElementData>,
  placedChildIds: Set<string>
): boolean => {
  if (!item?.parentId) {
    return true
  }
  const parent = dataById.get(String(item.parentId))
  if (!parent || !Array.isArray(parent.childItems)) {
    return true
  }
  return item.id != null && item.id !== '' && placedChildIds.has(String(item.id))
}

export type FilledSectionOptions = {
  /** Require fields only in sections whose values differ from the loaded answers. */
  filledSectionOnly?: boolean
  originalValues?: FormValues
  /**
   * Field names in the section this workflow step assigns.
   * Saved answers in an earlier section must not replace that section.
   */
  activeSectionFieldNames?: string[]
  /** Section item ids the form scrolled to. Outlined even with no required fields. */
  activeSectionIds?: string[]
}

const canonicalAnswer = (value: unknown): string => {
  if (value == null) {
    return ''
  }
  if (typeof value === 'string') {
    const text = value.trim()
    return text.toLowerCase() === 'null' ? '' : text
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  if (Array.isArray(value)) {
    return value.length === 0 ? '' : JSON.stringify(value)
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    if (record.isSigned === false) {
      return ''
    }
    // Upload widgets rewrite width, height, and blobUrl on open. Compare the
    // stored file only, so a saved image does not look like a new edit.
    if (typeof record.filePath === 'string' || 'filePath' in record) {
      return typeof record.filePath === 'string' ? record.filePath.trim() : ''
    }
    if (Array.isArray(record.fileList)) {
      if (record.fileList.length === 0) {
        return ''
      }
      const names = record.fileList.map((file) => {
        if (file && typeof file === 'object') {
          const entry = file as Record<string, unknown>
          return String(entry.fileName || entry.name || entry.originalName || '')
        }
        return String(file ?? '')
      })
      return JSON.stringify(names)
    }
    if ('value' in record && (record.value == null || record.value === '')) {
      return ''
    }
    return JSON.stringify(value)
  }
  return String(value)
}

const answerChanged = (current: unknown, original: unknown): boolean =>
  canonicalAnswer(current) !== canonicalAnswer(original)

export type ValidationCoverage = {
  items: CollectedFormItem[]
  /**
   * Section element ids whose fields are checked.
   * An empty string means fields that sit before the first Section.
   */
  sectionIds: string[]
  /**
   * Outline shown before any section has been filled.
   * Empty until the user enters a value. Absent when a workflow target or a
   * filled section already chose the outline.
   */
  previewSectionIds?: string[]
  /** Matched a workflow target rather than inferring a block from answers. */
  assigned?: boolean
}

/**
 * Grouped workflow steps lock earlier Sections as read-only. Required fields
 * there must not block the current assignee. Start at the last Section this
 * user actually filled (an editable input) and do not walk back into previous
 * Sections. If nothing editable is filled yet, every editable field is still
 * checked, but nothing is outlined. A section is outlined only after this
 * user enters a value in it. Fields before the first Section are their own
 * block and are outlined only after one of those fields is filled.
 *
 * When the workflow Description matches no Section, filledSectionOnly keeps
 * required checks on the sections whose answers changed and skips the rest.
 */
export const resolveValidationCoverage = (
  formItems: CollectedFormItem[],
  dataById: Map<string, FormElementData>,
  options?: FilledSectionOptions
): ValidationCoverage => {
  const sectionItems = formItems.filter((item) => item.element === 'Section')
  if (sectionItems.length === 0) {
    return { items: formItems, sectionIds: [] }
  }

  const firstItem = formItems[0]
  let activeSectionKey = firstItem?.element === 'Section' ? firstItem.id : ''
  const sectionGroup: Record<string, CollectedFormItem[]> = {}
  sectionGroup[activeSectionKey || ''] = []

  formItems.forEach((item) => {
    if (item.element === 'Section') {
      activeSectionKey = item.id
      sectionGroup[activeSectionKey || ''] = []
      return
    }
    const key = activeSectionKey || ''
    if (!sectionGroup[key]) {
      sectionGroup[key] = []
    }
    sectionGroup[key].push(item)
  })

  const isEditableFilled = (item: CollectedFormItem): boolean => {
    const data = item.id != null ? dataById.get(String(item.id)) : undefined
    if (isReadOnlyDataItem(data)) {
      return false
    }
    return isFilledSectionInput(item)
  }

  const orderedKeys = ['']
  sectionItems.forEach((item) => {
    orderedKeys.push(item.id || '')
  })

  const requestedSectionIds = (options?.activeSectionIds || [])
    .map((id) => String(id))
    .filter(Boolean)
  if (requestedSectionIds.length > 0) {
    const known = new Set(sectionItems.map((item) => item.id || ''))
    const sectionIds = requestedSectionIds.filter((id) => known.has(id))
    if (sectionIds.length > 0) {
      const active = sectionIds.flatMap((id) =>
        Array.isArray(sectionGroup[id]) ? sectionGroup[id] : []
      )
      return { items: active, sectionIds, assigned: true }
    }
  }

  const activeNames = new Set(
    (options?.activeSectionFieldNames || []).map((name) => String(name)).filter(Boolean)
  )
  if (activeNames.size > 0) {
    const active: CollectedFormItem[] = []
    const sectionIds: string[] = []
    orderedKeys.forEach((key) => {
      const items = Array.isArray(sectionGroup[key]) ? sectionGroup[key] : []
      const assigned = items.some((item) => {
        const data = item.id != null ? dataById.get(String(item.id)) : undefined
        return Boolean(data?.field_name && activeNames.has(String(data.field_name)))
      })
      if (assigned) {
        sectionIds.push(key)
        active.push(...items)
      }
    })
    if (sectionIds.length > 0) {
      return { items: active, sectionIds, assigned: true }
    }
  }

  if (options?.filledSectionOnly) {
    const active: CollectedFormItem[] = []
    const sectionIds: string[] = []
    orderedKeys.forEach((key) => {
      const items = Array.isArray(sectionGroup[key]) ? sectionGroup[key] : []
      const userFilled = items.some((item) => {
        if (!item || item.element === 'Section') {
          return false
        }
        const data = item.id != null ? dataById.get(String(item.id)) : undefined
        if (isReadOnlyDataItem(data)) {
          return false
        }
        const fieldName = data?.field_name
        const original = fieldName ? options.originalValues?.[fieldName] : undefined
        if (!answerChanged(item.value, original)) {
          return false
        }
        return canonicalAnswer(item.value) !== ''
      })
      if (userFilled) {
        sectionIds.push(key)
        active.push(...items)
      }
    })
    return { items: active, sectionIds, previewSectionIds: sectionIds }
  }

  const reverseKeys = sectionItems.map((item) => item.id).reverse()
  for (const key of reverseKeys) {
    const sectionId = key || ''
    const items = Array.isArray(sectionGroup[sectionId]) ? sectionGroup[sectionId] : []
    if (items.some(isEditableFilled)) {
      return { items, sectionIds: [sectionId], previewSectionIds: [sectionId] }
    }
  }

  const leadingItems = Array.isArray(sectionGroup['']) ? sectionGroup[''] : []
  if (leadingItems.some(isEditableFilled)) {
    return { items: leadingItems, sectionIds: [''], previewSectionIds: [''] }
  }

  const editableItems = formItems.filter((item) => {
    if (item.element === 'Section') {
      return false
    }
    const data = item.id != null ? dataById.get(String(item.id)) : undefined
    return !isReadOnlyDataItem(data)
  })
  const sectionIds = orderedKeys.filter((key) => {
    const items = Array.isArray(sectionGroup[key]) ? sectionGroup[key] : []
    return items.some((item) => {
      const data = item.id != null ? dataById.get(String(item.id)) : undefined
      return !isReadOnlyDataItem(data) && data?.required === true
    })
  })
  return { items: editableItems, sectionIds, previewSectionIds: [] }
}

export const resolveActiveCollectedItems = (
  formItems: CollectedFormItem[],
  dataById: Map<string, FormElementData>,
  options?: FilledSectionOptions
): CollectedFormItem[] =>
  resolveValidationCoverage(formItems, dataById, options).items

const normalizeCorrectableValue = (item: FormElementData, value: FormFieldValue): string => {
  if (item.element === 'Rating') {
    return value == null ? '' : String(value)
  }
  if (typeof value === 'string') {
    return value
  }
  // Arrays are objects too, and they have no `value` field. Only plain records do.
  if (
    value != null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.prototype.hasOwnProperty.call(value, 'value')
  ) {
    return String(value.value ?? '')
  }
  if (value == null) {
    return ''
  }
  return String(value)
}

export const useFormValidation = (
  props: ReactFormGeneratorProps,
  collectFormItems: (data: FormElementData[]) => CollectedFormItem[]
) => {
  const formContext = useFormContext()

  const isIncorrect = useCallback(
    (item: FormElementData) => {
      if (!item.canHaveAnswer) {
        return false
      }

      const value = formContext.getValue(item.field_name)

      if (item.element === 'Checkboxes' || item.element === 'RadioButtons') {
        const selectedKeys = Array.isArray(value)
          ? value.map((option) => (typeof option === 'object' ? option.key : option))
          : []

        return item.options.some((option) => {
          const isSelected = selectedKeys.includes(option.key)
          const shouldBeSelected = Object.prototype.hasOwnProperty.call(option, 'correct')
          return (shouldBeSelected && !isSelected) || (!shouldBeSelected && isSelected)
        })
      }

      const answer = normalizeCorrectableValue(item, value)
      const expected = String(item.correct ?? '').trim()
      if (item.element === 'Rating') {
        return answer !== expected
      }
      return answer.toLowerCase() !== expected.toLowerCase()
    },
    [formContext]
  )

  const isInvalid = useCallback(
    (item: FormElementData) => {
      if (item.readOnly === true) {
        return false
      }
      let invalid = false
      if (item.required === true) {
        const value = formContext.getValue(item.field_name)

        if (item.element === 'Checkboxes' || item.element === 'RadioButtons') {
          if (!Array.isArray(value) || value.length < 1) {
            invalid = true
          }
        } else if (item.element === 'Rating') {
          if (value === 0 || value === undefined || value === null) {
            invalid = true
          }
        } else if (item.element === 'FileUpload') {
          const fileList =
            value && typeof value === 'object' && !Array.isArray(value) ? value.fileList : undefined
          if (!Array.isArray(fileList) || fileList.length <= 0) {
            invalid = true
          }
        } else if (item.element === 'ImageUpload') {
          const filePath =
            value && typeof value === 'object' && !Array.isArray(value) ? value.filePath : undefined
          if (!filePath) {
            invalid = true
          }
        } else if (item.element === 'Tags') {
          if (!Array.isArray(value) || value.length < 1) {
            invalid = true
          }
        } else if (item.element === 'Signature') {
          if (typeof value === 'string') {
            invalid = value.trim().length < 1
          } else {
            invalid = !isSignedSignatureValue(value)
          }
        } else if (item.element === 'Signature2') {
          invalid = !isSignedSignatureValue(value)
        } else if (value === undefined || value === null || value === '') {
          invalid = true
        } else if (typeof value === 'string' && value.trim().length < 1) {
          invalid = true
        }
      }
      return invalid
    },
    [formContext]
  )

  // Only sectioned forms need live answer collection. Index column children
  // once per schema instead of scanning the full form for every field on edit.
  const layout = useMemo(() => {
    const data = Array.isArray(props.data) ? props.data : []
    const placedChildIds = collectPlacedChildIds(data)
    const dataById = new Map<string, FormElementData>()
    data.forEach((item) => {
      if (item.id != null && item.id !== '') {
        dataById.set(String(item.id), item)
      }
    })
    const onForm = (item: FormElementData) => isRenderedFormItem(item, dataById, placedChildIds)
    const requiredSections = new Set<string>()
    if (!data.some((item) => item.element === 'Section')) {
      if (
        data.some(
          (item) => onForm(item) && item.required === true && !isReadOnlyDataItem(item)
        )
      ) {
        requiredSections.add('')
      }
      return { orderedItems: null, dataById, placedChildIds, requiredSections }
    }
    const children = new Map<unknown, FormElementData[]>()
    data.forEach((item) => {
      if (item.parentId && onForm(item)) {
        const group = children.get(item.parentId) ?? []
        group.push(item)
        children.set(item.parentId, group)
      }
    })
    const orderedItems: FormElementData[] = []
    data.forEach((item) => {
      const childItems = children.get(item.id)
      if (childItems) {
        childItems.forEach((child) => orderedItems.push(child))
      } else if (!item.parentId) {
        orderedItems.push(item)
      }
    })
    let sectionId = ''
    orderedItems.forEach((item) => {
      if (item.element === 'Section') {
        sectionId = item.id || ''
      } else if (item.required === true && !isReadOnlyDataItem(item)) {
        requiredSections.add(sectionId)
      }
    })
    return { orderedItems, dataById, placedChildIds, requiredSections }
  }, [props.data])

  const getValidationScope = () => {
    const { orderedItems, dataById, requiredSections } = layout
    if (!orderedItems) {
      const sectionIds = props.read_only ? [] : [...requiredSections]
      return { items: null, sectionIds, previewSectionIds: sectionIds }
    }
    const filledSectionOnly = Boolean(props.validateFilledSectionOnly)
    const coverage = resolveValidationCoverage(collectFormItems(orderedItems), dataById, {
      filledSectionOnly,
      originalValues: filledSectionOnly ? convertAnswerData(props.answer_data) : undefined,
      activeSectionFieldNames: props.activeSectionFieldNames,
      activeSectionIds: props.activeSectionIds,
    })
    // An empty form stays unmarked. A section the user has started is outlined
    // even when it has no required field. Workflow targets are outlined too.
    const outlineIds = coverage.assigned
      ? coverage.sectionIds
      : coverage.sectionIds.filter((id) => requiredSections.has(id))
    const previewSectionIds = props.read_only
      ? []
      : (coverage.previewSectionIds ?? outlineIds)
    return {
      items: coverage.items,
      sectionIds: props.read_only ? [] : outlineIds,
      previewSectionIds,
    }
  }

  const validateForm = () => {
    const errors: string[] = []
    let dataItems = props.data.filter((item) =>
      isRenderedFormItem(item, layout.dataById, layout.placedChildIds)
    )
    const coverage = getValidationScope()
    if (coverage.items) {
      const itemIds = new Set(coverage.items.map((item) => item.id).filter(Boolean))
      dataItems = dataItems.filter((item) => itemIds.has(item.id))
    }

    dataItems.forEach((item) => {
      if (isInvalid(item)) {
        errors.push(`${item.label || item.position} is required!`)
      }

      if (props.validateForCorrectness && isIncorrect(item)) {
        errors.push(`${item.label} was answered incorrectly!`)
      }
    })

    return {
      errors,
      sectionIds: coverage.sectionIds,
    }
  }

  return {
    isInvalid,
    isIncorrect,
    getPreviewSectionIds: () => getValidationScope().previewSectionIds,
    validateForm,
  }
}
