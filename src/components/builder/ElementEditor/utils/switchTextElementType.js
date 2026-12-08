/**
 * Converts a text-like element among Text Input, Multi-line Input, Data Source, Signature, and Date
 * inside the FormElementsEdit drawer while preserving its id, field_name, placement, and label.
 */

export const TEXT_SWITCH_TYPES = ['TextInput', 'TextArea', 'DataSource', 'Signature2', 'DatePicker']

const DATE_FORMAT = 'DD MMM YYYY'

const FALLBACK_ITEMS = {
  TextInput: {
    key: 'TextInput',
    name: 'Text Input',
    canHaveAnswer: true,
    label: 'Placeholder Label',
    formularKey: '',
  },
  TextArea: {
    key: 'TextArea',
    name: 'Multi-line Input',
    canHaveAnswer: true,
    label: 'Placeholder Label',
  },
  DataSource: {
    key: 'DataSource',
    name: 'DataSource',
    canHaveAnswer: true,
    label: 'Placeholder Label',
    sourceType: 'name',
    formSource: '',
    formField: {},
  },
  Signature2: {
    key: 'Signature2',
    name: 'Signature',
    position: 'Placeholder Text',
    specificRole: 'specific',
  },
  DatePicker: {
    key: 'DatePicker',
    name: 'Date',
    canDefaultToday: true,
    canReadOnly: true,
    dateFormat: DATE_FORMAT,
    timeFormat: 'hh:mm aa',
    showTimeSelect: false,
    showTimeSelectOnly: false,
    label: 'Placeholder Label',
  },
}

const EXCLUSIVE_EXACT_KEYS = new Set([
  'formularKey',
  'sourceType',
  'formSource',
  'formField',
  'position',
  'specificRole',
  'variableKey',
  'dateFormat',
  'timeFormat',
  'showTimeSelect',
  'showTimeSelectOnly',
  'defaultToday',
  'overdueNotification',
  'readOnly',
  'canHaveAnswer',
  'value',
  'selectedItem',
  'isUserSelection',
  'isSyncUpdate',
])

export const isExclusiveTextSwitchKey = (key) => {
  if (typeof key !== 'string') {
    return false
  }
  if (EXCLUSIVE_EXACT_KEYS.has(key)) {
    return true
  }
  return key.startsWith('formField') && key.length > 'formField'.length
}

export const isSwitchableTextElement = (elementType) => TEXT_SWITCH_TYPES.includes(elementType)

export const isTextElementTypeSwap = (sourceType, targetType) =>
  sourceType !== targetType &&
  isSwitchableTextElement(sourceType) &&
  isSwitchableTextElement(targetType)

export const getTextSwitchTargets = (elementType) => {
  if (!isSwitchableTextElement(elementType)) {
    return []
  }
  return TEXT_SWITCH_TYPES.filter((type) => type !== elementType)
}

export const findTextToolbarItem = (targetType, toolbarItems) => {
  if (!Array.isArray(toolbarItems)) {
    return null
  }
  return (
    toolbarItems.find((item) => item && (item.key === targetType || item.element === targetType)) ||
    null
  )
}

export const resolveTextElementTitle = (targetType, toolbarItems) => {
  const match = findTextToolbarItem(targetType, toolbarItems)
  if (match && typeof match.name === 'string' && match.name.trim()) {
    return match.name.trim()
  }
  return FALLBACK_ITEMS[targetType]?.name || targetType
}

const stripExclusiveKeys = (element) => {
  const next = { ...element }
  Object.keys(next).forEach((key) => {
    if (isExclusiveTextSwitchKey(key)) {
      delete next[key]
    }
  })
  return next
}

const applyTargetShape = (next, targetType, toolbarItems) => {
  const item = findTextToolbarItem(targetType, toolbarItems) || FALLBACK_ITEMS[targetType]
  if (!item) {
    return null
  }

  next.element = targetType
  next.text = resolveTextElementTitle(targetType, toolbarItems)
  next.dirty = false

  if (item.canHaveAnswer) {
    next.canHaveAnswer = true
  }
  if (item.canReadOnly) {
    next.readOnly = false
  }
  if (item.canDefaultToday) {
    next.defaultToday = false
  }

  if (targetType === 'TextInput') {
    next.formularKey = item.formularKey !== undefined ? item.formularKey : ''
    if (!item.canHaveAnswer) {
      next.canHaveAnswer = true
    }
  }

  if (targetType === 'TextArea') {
    next.canHaveAnswer = true
    if (item.formularKey !== undefined) {
      next.formularKey = item.formularKey
    }
  }

  if (targetType === 'DataSource') {
    next.sourceType = item.sourceType || 'name'
    next.formSource = item.formSource !== undefined ? item.formSource : ''
    next.formField = item.formField ? { ...item.formField } : {}
    if (!item.canHaveAnswer) {
      next.canHaveAnswer = true
    }
  }

  if (targetType === 'Signature2') {
    next.position = item.position || 'Placeholder Text'
    next.specificRole = item.specificRole || 'specific'
  }

  if (targetType === 'DatePicker') {
    next.dateFormat = item.dateFormat || DATE_FORMAT
    next.timeFormat = item.timeFormat || 'hh:mm aa'
    next.showTimeSelect = Boolean(item.showTimeSelect)
    next.showTimeSelectOnly = Boolean(item.showTimeSelectOnly)
    next.overdueNotification = false
  }

  if ((next.label == null || next.label === '') && item.label) {
    next.label = item.label
  }

  return next
}

export const buildSwitchedTextElement = (
  currentElement,
  liveElement,
  targetType,
  toolbarItems
) => {
  const source = currentElement || liveElement
  if (!source || !isSwitchableTextElement(source.element)) {
    return null
  }
  if (!isSwitchableTextElement(targetType) || targetType === source.element) {
    return null
  }

  const merged = stripExclusiveKeys({
    ...(liveElement || {}),
    ...source,
  })
  return applyTargetShape(merged, targetType, toolbarItems)
}

export const applySwitchedTextElement = (target, switched) => {
  if (!target || !switched || target.id !== switched.id) {
    return
  }
  Object.keys(target).forEach((key) => {
    if (isExclusiveTextSwitchKey(key) && !(key in switched)) {
      delete target[key]
    }
  })
  Object.assign(target, switched)
  target.dirty = false
}

export const syncExclusiveTextKeys = (target, source) => {
  if (!target || !source) {
    return target
  }
  Object.keys(target).forEach((key) => {
    if (isExclusiveTextSwitchKey(key) && !(key in source)) {
      delete target[key]
    }
  })
  Object.keys(source).forEach((key) => {
    if (isExclusiveTextSwitchKey(key)) {
      target[key] = source[key]
    }
  })
  return target
}
