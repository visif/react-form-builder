/**
 * Preview - Form builder preview and editing panel
 *
 * @component
 * @description Main preview component that displays the form being built. Handles drag-and-drop
 * reordering, element editing, undo/redo functionality, and form state management.
 *
 * @param {Object} props - Component props
 * @param {Array} props.data - Initial form data
 * @param {string} [props.url] - URL to load form data
 * @param {string} [props.saveUrl] - URL to save form data
 * @param {Function} [props.onLoad] - Callback when form loads
 * @param {Function} [props.onPost] - Callback when form saves
 * @param {Function} [props.onChange] - Callback when form changes
 * @param {Function} [props.onSubmit] - Custom submit handler
 * @param {Function} [props.renderEditForm] - Custom edit form renderer
 * @param {boolean} [props.editMode] - Initial edit mode state
 * @param {Object} [props.editElement] - Element to edit initially
 *
 * @returns {React.ReactElement} The form preview with drag-drop and edit capabilities
 *
 * @since 1.0.0
 * @requires SortableFormElements for drag-drop functionality
 * @requires useUndoRedo hook for undo/redo state management
 */
import React, { useEffect, useRef, useState } from 'react'

import { RedoOutlined, UndoOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import update from 'immutability-helper'
import { useDrop } from 'react-dnd'

import ItemTypes from '../../../constants/itemTypes'
import store from '../../../contexts/FormBuilderContext'
import useUndoRedo, { ACTION } from '../../../hooks/useUndoRedo'
import {
  applyAutoCellName,
  applyAutoCellNamesAfterSwap,
  defaultCellName,
  ensureUniqueAutoCellName,
} from '../../../utils/dynamic-column-row-names'
import FormElementsEdit from '../ElementEditor/FormElementsEdit'
import {
  buildSwitchedTextElement,
  isTextElementTypeSwap,
} from '../ElementEditor/utils/switchTextElementType'
import SortableFormElements from './SortableFormElements'

const defaultGetDataSource = (data) => {
  if (data.sourceType === 'name') {
    return [
      { id: 1, name: 'NameA lastNameA' },
      { id: 2, name: 'NameB lastNameB' },
    ]
  }
  if (data.sourceType === 'department') {
    return [
      { id: 1, name: 'departmentA' },
      { id: 2, name: 'departmentB' },
    ]
  }
  if (data.sourceType === 'role') {
    return [
      { id: 1, name: 'roleA' },
      { id: 2, name: 'roleB' },
    ]
  }
  if (data.sourceType === 'form') {
    return [
      { id: 1, name: 'formA' },
      { id: 2, name: 'formB' },
    ]
  }
  if (data.sourceType === 'dataset') {
    return [
      { id: 1, name: 'datasetA' },
      { id: 2, name: 'datasetB' },
    ]
  }
  return []
}
const defaultOnUploadFile = (file) => `${file.name}-${Math.random() * 10000000}`
const defaultOnUploadImage = (file) => `path/${file.name}-${Math.random() * 10000000}`
const defaultOnDownloadFile = (file) => `download_${file.name}-${Math.random() * 10000000}`

const Preview = (props) => {
  const [data, setData] = useState([])
  const [answerData, setAnswerData] = useState({})
  const editForm = useRef(null)
  // Latest element list. Updated synchronously so editing element B cannot
  // dispatch a snapshot that drops edits already made to element A.
  const dataRef = useRef(Array.isArray(props.data) ? props.data : [])

  const { updateState, undo, redo } = useUndoRedo()

  // Keep a ref to the latest _onChange so the subscription always calls
  // the current version, avoiding stale-closure bugs.
  const onChangeRef = useRef(null)

  const seqRef = useRef(0)

  useEffect(() => {
    const { onLoad, onPost, data, url, saveUrl } = props
    store.setExternalHandler(onLoad, onPost)
    dataRef.current = Array.isArray(data) ? data : []
    setData(data || [])
    setAnswerData({})
    seqRef.current = 0

    const unsubscribe = store.subscribe((state) => {
      onChangeRef.current(state.payload)
    })

    store.dispatch('load', { loadUrl: url, saveUrl, data: data || [] })

    const editModeOff = (e) => {
      if (editForm.current && !editForm.current.contains(e.target)) {
        manualEditModeOff()
      }
    }

    document.addEventListener('mousedown', editModeOff)

    return () => {
      document.removeEventListener('mousedown', editModeOff)
      if (typeof unsubscribe === 'function') {
        unsubscribe()
      }
    }
  }, [])

  const manualEditModeOff = () => {
    const { editElement } = props
    if (editElement && editElement.dirty) {
      editElement.dirty = false
      updateElement(editElement)
      // Keep synced DynamicColumnRow cells consistent when pending edits
      // are flushed by clicking outside the edit panel
      if (
        editElement.parentId &&
        editElement.row !== undefined &&
        editElement.col !== undefined
      ) {
        syncRowChanges(editElement)
      }
    }
    props.manualEditModeOff()
  }

  const updateElement = (element) => {
    const source = Array.isArray(dataRef.current) ? dataRef.current : []
    const index = source.findIndex((item) => item && element && item.id === element.id)
    if (index !== -1) {
      const newData = source.slice()
      newData[index] = element
      dataRef.current = newData
      seqRef.current = seqRef.current > 100000 ? 0 : seqRef.current + 1
      store.dispatch('updateOrder', newData)
    }
  }

  const _onChange = (payload) => {
    const { data, action } = payload

    // Safety check: ensure data is an array
    if (!data || !Array.isArray(data)) {
      console.warn('_onChange received invalid data:', data)
      return
    }

    dataRef.current = data

    const answerData = {}
    data.forEach((item) => {
      if (
        item &&
        item.readOnly &&
        item.variableKey &&
        props.variables &&
        props.variables[item.variableKey]
      ) {
        answerData[item.field_name] = props.variables[item.variableKey]
      }
    })
    setData(data)
    setAnswerData(answerData)
    if (typeof props.onChange === 'function') {
      props.onChange(data)
    }

    if (action !== ACTION.UNDO && action !== ACTION.REDO) {
      updateState(data)
    }
  }

  // Always keep the ref pointing to the latest _onChange
  onChangeRef.current = _onChange

  const _onDestroy = (item) => {
    if (item.childItems) {
      item.childItems.forEach((x) => {
        const child = getDataById(x)
        if (child) {
          store.dispatch('delete', child)
        }
      })
    }
    store.dispatch('delete', item)
  }

  const getDataById = (id) => {
    const source = Array.isArray(dataRef.current) ? dataRef.current : data
    const item = source.find((x) => x && x.id === id)
    return item
  }

  const findChildSlot = (parent, childId) => {
    if (!parent || !Array.isArray(parent.childItems) || !childId) {
      return null
    }
    for (let rowIndex = 0; rowIndex < parent.childItems.length; rowIndex += 1) {
      const rowItems = parent.childItems[rowIndex]
      if (!Array.isArray(rowItems)) {
        continue
      }
      const colIndex = rowItems.indexOf(childId)
      if (colIndex !== -1) {
        return { row: rowIndex, col: colIndex }
      }
    }
    return null
  }

  const copyCellPlacement = (from, to) => {
    if (!from || !to || from === to) {
      return
    }
    to.row = from.row
    to.col = from.col
    to.parentId = from.parentId
    to.parentIndex = from.parentIndex
    to.hideLabel = from.hideLabel
    to.cellName = from.cellName
    to.cellNameCustom = from.cellNameCustom
  }

  const swapChildren = (item, child, row, col) => {
    const moving = (child?.id && getDataById(child.id)) || child
    const movingParentId = moving?.parentId || child?.parentId
    const slot = findChildSlot(item, moving?.id)
    const movingRow = slot ? slot.row : moving?.row
    const movingCol = slot ? slot.col : moving?.col

    if (
      movingRow !== undefined &&
      movingCol !== undefined &&
      item.id !== movingParentId
    ) {
      return false
    }

    if (
      movingRow === undefined ||
      movingCol === undefined ||
      (Number(movingRow) === Number(row) && Number(movingCol) === Number(col)) ||
      !item.childItems?.[row]?.[col] ||
      item.childItems[row][col] === moving?.id
    ) {
      return false
    }

    const oldId = item.childItems[row][col]
    const oldItem = getDataById(oldId)
    if (!oldItem) {
      return false
    }
    const oldRow = Number(movingRow)
    const oldCol = Number(movingCol)

    item.childItems[oldRow][oldCol] = oldId
    oldItem.row = oldRow
    oldItem.col = oldCol

    item.childItems[row][col] = moving.id
    moving.row = row
    moving.col = col
    moving.parentId = item.id

    if (item.element === 'DynamicColumnRow') {
      applyAutoCellNamesAfterSwap(moving, row, col, oldItem, oldRow, oldCol)
      ensureUniqueAutoCellName(dataRef.current, item.id, moving, row, col)
      ensureUniqueAutoCellName(dataRef.current, item.id, oldItem, oldRow, oldCol)
    }

    copyCellPlacement(moving, child)
    store.dispatch('updateOrder', dataRef.current)
    return true
  }

  const setAsChild = (item, child, row, col) => {
    if (swapChildren(item, child, row, col)) {
      return
    }

    // Keep track of all data modifications
    let updatedData = [...dataRef.current]

    // Drag payload can be a detached copy after the editor saves a snapshot.
    // Names have to change on the object that is actually stored.
    const moving = (child?.id && getDataById(child.id)) || child
    const sourceSlot = findChildSlot(getDataById(moving.parentId) || item, moving.id)
    const oldParent = getDataById(moving.parentId)
    const oldRow = sourceSlot ? sourceSlot.row : moving.row
    const oldCol = sourceSlot ? sourceSlot.col : moving.col

    // Update the child properties
    item.childItems[row][col] = moving.id
    moving.row = row
    moving.col = col
    moving.parentId = item.id
    moving.parentIndex = updatedData.indexOf(item)

    // Set hideLabel to true ONLY for elements in Dynamic Columns, not other column types
    if (item.element === 'DynamicColumnRow') {
      moving.hideLabel = true
      applyAutoCellName(moving, row, col, oldRow, oldCol)
    } else if (item.element?.includes('ColumnRow')) {
      if (moving.hideLabel === true) {
        delete moving.hideLabel
      }
    }

    // Clear every previous slot. element.row/col can lag behind the grid after a move.
    if (oldParent && Array.isArray(oldParent.childItems)) {
      oldParent.childItems.forEach((rowItems, rowIndex) => {
        if (!Array.isArray(rowItems)) {
          return
        }
        rowItems.forEach((cellId, colIndex) => {
          const keptHere = oldParent === item && rowIndex === row && colIndex === col
          if (cellId === moving.id && !keptHere) {
            oldParent.childItems[rowIndex][colIndex] = null
          }
        })
      })
    }

    copyCellPlacement(moving, child)

    // If this element isn't in our data array yet (new element), add it
    if (moving?.id && !getDataById(moving.id)) {
      updatedData.push(moving)
    }

    if (item.childItems.length > 1 && item.columns[col].isSync !== false) {
      const rowsToUpdate = []

      for (let rowIndex = 0; rowIndex < item.childItems.length; rowIndex++) {
        // Skip the current row as it already has the element.
        // Row can arrive as a string from saved JSON; 5 !== "5" would clone
        // a second cell with the same r{row}c{col} name.
        if (Number(rowIndex) !== Number(row)) {
          const existingElementId = item.childItems[rowIndex][col]
          if (existingElementId) {
            const existingElement = getDataById(existingElementId)
            if (existingElement) {
              updatedData = updatedData.filter((x) => x !== existingElement)
            }
          }

          // Create a new instance of the same element type with minimal shared properties
          const elementType = child.element

          // Create a fresh timestamp to ensure uniqueness in IDs
          const timestamp = Date.now() + rowIndex

          // Create a fresh element of the same type
          const newElement = {
            // Core properties that define the element type
            element: elementType,

            // Create a truly unique ID for this instance
            id: `${elementType}_${timestamp}_${rowIndex}_${Math.floor(Math.random() * 10000)}`,

            // Position properties
            row: rowIndex,
            col,
            parentId: item.id,
            parentIndex: updatedData.indexOf(item),

            // Only hide labels in DynamicColumnRow, not other column types
            ...(item.element === 'DynamicColumnRow'
              ? {
                  hideLabel: true,
                  cellName: defaultCellName(rowIndex, col),
                  cellNameCustom: false,
                }
              : {}),

            // Copy specific type-related properties from the original element
            // but leave data fields empty or with defaults
            field_name: `${elementType}_${rowIndex}_${col}_${timestamp}`,

            // Each element gets its own separate local state for user input
            dirty: false,
          }

          // Copy all styling and display properties
          const propertiesToCopy = [
            'label',
            'required',
            'bold',
            'italic',
            'center',
            'className',
            'inline',
            'readOnly',
            'canHaveDisplayHorizontal',
            'content',
            'showDescription',
            'description',
            'text',
            'showTimeSelect',
            'showTimeSelectOnly',
            'step',
            'min_value',
            'max_value',
            'customCSS',
            'defaultValue',
            'default_today',
          ]

          propertiesToCopy.forEach((prop) => {
            if (child[prop] !== undefined) {
              newElement[prop] = child[prop]
            }
          })

          // Handle specific element types
          switch (elementType) {
            case 'Checkboxes':
            case 'RadioButtons':
            case 'Dropdown':
              // For checkboxes and radio buttons, completely recreate the options array
              // with the same text values but reset all selected states
              if (child.options && Array.isArray(child.options)) {
                newElement.options = child.options.map((option) => ({
                  value: option.value,
                  text: option.text,
                  key: `${timestamp}_${Math.random().toString(36).substring(2, 9)}`,
                  checked: false,
                  selected: false,
                }))

                // Set default display properties
                newElement.inline = child.inline || false
                newElement.canHaveDisplayHorizontal = child.canHaveDisplayHorizontal
                newElement.canHaveOptionCorrect = child.canHaveOptionCorrect
                newElement.canHaveOptionValue = child.canHaveOptionValue
                if (child.canHaveInfo) newElement.canHaveInfo = child.canHaveInfo
              }
              break

            case 'FormulaInput':
              // Formula inputs need to copy formula and formularKey properties
              if (child.formula !== undefined) {
                newElement.formula = child.formula
              }
              if (child.formularKey !== undefined) {
                newElement.formularKey = child.formularKey
              }
              break

            case 'TextInput':
            case 'NumberInput':
            case 'TextArea':
              // Text inputs need to copy formularKey if it exists
              if (child.formularKey !== undefined) {
                newElement.formularKey = child.formularKey
              }
              break

            default:
              // For other elements with options, do a generic clone
              if (child.options) {
                newElement.options = JSON.parse(JSON.stringify(child.options))

                // Ensure options have unique keys
                if (Array.isArray(newElement.options)) {
                  newElement.options = newElement.options.map((opt) => ({
                    ...opt,
                    key: `${timestamp}_${Math.random().toString(36).substring(2, 9)}`,
                  }))
                }
              }
          }

          // Always copy formula properties to ensure they're available for all element types that need them
          const formulaProps = ['formula', 'formularKey']
          formulaProps.forEach((prop) => {
            if (child[prop] !== undefined) {
              newElement[prop] = child[prop]
            }
          })

          if (item.element === 'DynamicColumnRow') {
            ensureUniqueAutoCellName(
              updatedData.concat(rowsToUpdate.map((entry) => entry.newElement)),
              item.id,
              newElement,
              rowIndex,
              col
            )
          }

          // Add to our tracking array
          rowsToUpdate.push({ rowIndex, newElement })
        }
      }

      // Apply all element clones at once
      rowsToUpdate.forEach(({ rowIndex, newElement }) => {
        item.childItems[rowIndex][col] = newElement.id
        updatedData.push(newElement)
      })
    }

    // Clean up any orphaned elements
    const list = updatedData.filter((x) => x && x.parentId === item.id)
    const flatChildItems = item.childItems.flat().filter(Boolean)
    const toRemove = list.filter((x) => !flatChildItems.includes(x.id))

    if (toRemove.length) {
      updatedData = updatedData.filter((x) => toRemove.indexOf(x) === -1)
    }

    if (item.element === 'DynamicColumnRow') {
      ensureUniqueAutoCellName(updatedData, item.id, moving, row, col)
      copyCellPlacement(moving, child)
    }

    // Update sequence number
    seqRef.current = seqRef.current > 100000 ? 0 : seqRef.current + 1

    // Update the state once with all changes
    dataRef.current = updatedData
    setData(updatedData)

    // Dispatch the final update to the store
    store.dispatch('updateOrder', updatedData)
  }

  const removeChild = (item, row = 0, col) => {
    // Create a working copy of the data
    let newData = [...dataRef.current]
    // Track any elements that need to be removed
    const elementsToRemove = []

    // Loop through all rows in the grid
    for (let rowIndex = 0; rowIndex < item.childItems.length; rowIndex++) {
      // Get the element ID in this column for the current row
      const elementId = item.childItems[rowIndex][col]

      if (elementId) {
        // Find the element to be removed
        const elementToRemove = getDataById(elementId)
        if (elementToRemove) {
          // Add it to our list of elements to remove
          elementsToRemove.push(elementToRemove)
          // Set the reference to null in the childItems array
          item.childItems[rowIndex][col] = null
        }
      }
    }

    // Remove all collected elements from the data array
    if (elementsToRemove.length > 0) {
      newData = newData.filter((x) => !elementsToRemove.includes(x))

      // Update sequence number
      seqRef.current = seqRef.current > 100000 ? 0 : seqRef.current + 1

      // Update the state and store
      dataRef.current = newData
      store.dispatch('updateOrder', newData)
      setData(newData)
    }
  }

  const restoreCard = (item, id) => {
    const parent = getDataById(item.data.parentId)
    const oldItem = getDataById(id)
    if (parent && oldItem) {
      const newIndex = dataRef.current.indexOf(oldItem)
      const newData = [...dataRef.current]
      if (Array.isArray(parent.childItems)) {
        if (Array.isArray(parent.childItems[0])) {
          if (oldItem.row !== undefined && oldItem.col !== undefined) {
            parent.childItems[oldItem.row][oldItem.col] = null
          }
        } else if (oldItem.col !== undefined) {
          parent.childItems[oldItem.col] = null
        }
      }
      delete oldItem.parentId
      delete oldItem.parentIndex
      delete oldItem.row
      delete oldItem.col
      delete item.setAsChild
      delete item.parentIndex
      item.index = newIndex
      seqRef.current = seqRef.current > 100000 ? 0 : seqRef.current + 1
      dataRef.current = newData
      store.dispatch('updateOrder', newData)
      setData(newData)
    }
  }

  const insertCard = (item, hoverIndex, id) => {
    // Validate inputs
    if (!item) {
      console.warn('insertCard: item is null or undefined')
      return
    }

    if (typeof hoverIndex !== 'number' || hoverIndex < 0) {
      console.warn('insertCard: invalid hoverIndex', hoverIndex)
      return
    }

    if (id) {
      restoreCard(item, id)
    } else {
      // Ensure we have a valid data array
      const currentData = store.state.payload.data || []

      // Clamp hoverIndex to valid range
      const validIndex = Math.min(hoverIndex, currentData.length)

      // Create new data array with the item inserted
      const newData = update(currentData, {
        $splice: [[validIndex, 0, item]],
      })

      // Validate the new data before updating state
      if (Array.isArray(newData) && newData.length > 0) {
        setData(newData)
        store.dispatch('updateOrder', newData)
      } else {
        console.warn('insertCard: failed to create valid newData', {
          item,
          hoverIndex,
          newData,
        })
      }
    }
  }

  const moveCard = (dragIndex, hoverIndex, dragId) => {
    // Use ID-based lookup to ensure we get the correct element
    // even if the data array has changed since drag started
    const currentData = store.state.payload.data || []

    // Find the actual element by ID to avoid stale references
    const dragCard = dragId
      ? currentData.find((item) => item && item.id === dragId)
      : currentData[dragIndex]

    if (!dragCard) {
      console.warn('moveCard: Could not find drag element', {
        dragIndex,
        dragId,
        currentData,
      })
      return
    }

    // Find the actual current index of the drag card in case it has moved
    const actualDragIndex = currentData.indexOf(dragCard)

    if (actualDragIndex === -1) {
      console.warn('moveCard: Drag element not found in current data', {
        dragCard,
        currentData,
      })
      return
    }

    saveData(dragCard, actualDragIndex, hoverIndex)
  }

  const cardPlaceHolder = (dragIndex, hoverIndex) => {
    // Dummy
  }

  const saveData = (dragCard, dragIndex, hoverIndex) => {
    const currentData = store.state.payload.data || []

    // Double-check that we have the right element at dragIndex
    if (currentData[dragIndex] !== dragCard) {
      console.warn('saveData: Element mismatch detected', {
        expected: dragCard,
        actual: currentData[dragIndex],
        dragIndex,
        hoverIndex,
      })
      // Find the correct index
      const correctIndex = currentData.indexOf(dragCard)
      if (correctIndex === -1) {
        console.error('saveData: Could not find drag element in current data')
        return
      }
      dragIndex = correctIndex
    }

    const newData = update(currentData, {
      $splice: [
        [dragIndex, 1],
        [hoverIndex, 0, dragCard],
      ],
    })
    setData(newData)
    store.dispatch('updateOrder', newData)
  }

  // Function to synchronize changes across all elements in a column
  // Defined early to avoid hoisting issues
  const syncRowChanges = React.useCallback(
    (changedElement) => {
      // Verify that this is an element in a multi-column row
      if (
        !changedElement.parentId ||
        changedElement.row === undefined ||
        changedElement.col === undefined
      ) {
        return
      }

      // Skip if this is an initial sync to prevent loops
      if (changedElement.isInitialSync) {
        return
      }

      // Skip if this change happened very recently (prevent rapid sync cycles)
      const currentTime = Date.now()
      if (changedElement.timestamp && currentTime - changedElement.timestamp < 100) {
        return
      }

      // Get the parent element (the row)
      const parentElement = getDataById(changedElement.parentId)
      if (
        !parentElement ||
        !parentElement.childItems ||
        parentElement.columns?.[changedElement.col].isSync === false
      ) {
        return
      }

      // Skip synchronization for non-dynamic columns - only synchronize in DynamicColumnRow elements
      if (parentElement.element !== 'DynamicColumnRow') {
        return
      }

      // Get the column index where this element resides
      const { col } = changedElement

      // Check if this is a user selection change (not structure change)
      // For RadioButtons and Checkboxes, we don't want to sync the checked/selected states
      const isSelectionChange =
        (changedElement.element === 'RadioButtons' || changedElement.element === 'Checkboxes') &&
        changedElement.options &&
        changedElement.options.some((opt) => opt.checked)

      // For DataSource, only sync user selections, not initialization
      const isDataSourceUserSelection =
        (changedElement.element === 'DataSource' || changedElement.element === 'Dataset') &&
        changedElement.isUserSelection === true

      // If this is just a selection change in a form element, don't sync it to other rows
      // Exception: DataSource user selections should be synced
      if (isSelectionChange && !isDataSourceUserSelection) {
        return
      }

      parentElement.childItems.forEach((row, rowIndex) => {
        // Skip the row that triggered the change
        if (rowIndex === changedElement.row) return

        const itemId = row[col]
        if (!itemId) return

        const itemData = getDataById(itemId)
        const isChoiceTypeSwap =
          (changedElement.element === 'Checkboxes' || changedElement.element === 'RadioButtons') &&
          (itemData?.element === 'Checkboxes' || itemData?.element === 'RadioButtons')
        const isTextTypeSwap = isTextElementTypeSwap(
          itemData?.element,
          changedElement.element
        )
        if (
          !itemData ||
          (itemData.element !== changedElement.element &&
            !isChoiceTypeSwap &&
            !isTextTypeSwap)
        ) {
          return
        }

        const updatedItem = isTextTypeSwap
          ? buildSwitchedTextElement(
              itemData,
              itemData,
              changedElement.element,
              props.toolbarItems
            )
          : { ...itemData }
        if (!updatedItem) return
        let changed = false

        if (isChoiceTypeSwap && itemData.element !== changedElement.element) {
          updatedItem.element = changedElement.element
          updatedItem.text = changedElement.text
          if (changedElement.element === 'RadioButtons') {
            updatedItem.formularKey = changedElement.formularKey ?? itemData.formularKey ?? ''
            if (Array.isArray(updatedItem.value) && updatedItem.value.length > 1) {
              updatedItem.value = updatedItem.value.slice(0, 1)
            }
          } else if (!changedElement.formularKey && updatedItem.formularKey === '') {
            delete updatedItem.formularKey
          }
          changed = true
        }
        if (isTextTypeSwap) {
          changed = true
        }

        const commonProps = [
          'label',
          'required',
          'readOnly',
          'description',
          'showDescription',
          'className',
          'customCSS',
          'formSource',
        ]

        commonProps.forEach((prop) => {
          if (changedElement[prop] !== undefined && changedElement[prop] !== itemData[prop]) {
            updatedItem[prop] = changedElement[prop]
            changed = true
          }
        })

        // Special synchronization rules for different element types
        switch (changedElement.element) {
          case 'Checkboxes':
          case 'RadioButtons':
            if (changedElement.options && itemData.options) {
              const newOptions = []

              changedElement.options.forEach((newOpt, idx) => {
                if (idx < itemData.options.length) {
                  newOptions.push({
                    ...itemData.options[idx],
                    text: newOpt.text,
                    value: newOpt.value,
                  })
                } else {
                  const newOption = {
                    text: newOpt.text,
                    value: newOpt.value,
                    key: `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                  }

                  if (
                    changedElement.element === 'Checkboxes' ||
                    changedElement.element === 'RadioButtons'
                  ) {
                    newOption.checked = false
                    newOption.selected = false
                  }

                  newOptions.push(newOption)
                }
              })

              // Only update if options changed
              if (
                newOptions.length !== itemData.options.length ||
                newOptions.some(
                  (opt, i) =>
                    opt.text !== itemData.options[i]?.text ||
                    opt.value !== itemData.options[i]?.value
                )
              ) {
                updatedItem.options = newOptions
                changed = true
              }
            }

            // Sync display properties (but not option-specific ones)
            if (changedElement.inline !== itemData.inline) {
              updatedItem.inline = changedElement.inline
              changed = true
            }

            // Sync capability flags but don't sync individual option selections
            ['canHaveOptionCorrect', 'canHaveOptionValue', 'canHaveInfo'].forEach((prop) => {
              if (changedElement[prop] !== undefined && changedElement[prop] !== itemData[prop]) {
                updatedItem[prop] = changedElement[prop]
                changed = true
              }
            })
            break
          case 'TextInput':
          case 'NumberInput':
          case 'TextArea':
            // For text inputs, copy formularKey
            if (
              changedElement.formularKey !== undefined &&
              changedElement.formularKey !== itemData.formularKey
            ) {
              updatedItem.formularKey = changedElement.formularKey
              changed = true
            }
            break
          case 'DatePicker':
            // Sync date-specific properties
            ['showTimeSelect', 'showTimeSelectOnly', 'defaultToday'].forEach((prop) => {
              if (changedElement[prop] !== undefined && changedElement[prop] !== itemData[prop]) {
                updatedItem[prop] = changedElement[prop]
                changed = true
              }
            })
            break

          case 'Range':
            // Sync range-specific properties
            ['min_value', 'max_value', 'step', 'default_value', 'min_label', 'max_label'].forEach(
              (prop) => {
                if (changedElement[prop] !== undefined && changedElement[prop] !== itemData[prop]) {
                  updatedItem[prop] = changedElement[prop]
                  changed = true
                }
              }
            )
            break

          case 'Signature':
          case 'Signature2':
            // Role / Position stays on the edited cell. Copying it makes every
            // signature in the column show the same text.
            if (
              changedElement.specificRole !== undefined &&
              changedElement.specificRole !== itemData.specificRole
            ) {
              updatedItem.specificRole = changedElement.specificRole
              changed = true
            }
            break
          case 'Image':
            ['center', 'width', 'height'].forEach((prop) => {
              if (changedElement[prop] !== undefined && changedElement[prop] !== itemData[prop]) {
                updatedItem[prop] = changedElement[prop]
                changed = true
              }
            })
            break

          case 'Paragraph':
          case 'Header':
            // Sync text styling properties
            ['bold', 'italic', 'content'].forEach((prop) => {
              if (changedElement[prop] !== undefined && changedElement[prop] !== itemData[prop]) {
                updatedItem[prop] = changedElement[prop]
                changed = true
              }
            })
            break

          case 'FormulaInput':
            // Sync formula properties
            ['formula', 'formularKey'].forEach((prop) => {
              if (changedElement[prop] !== undefined && changedElement[prop] !== itemData[prop]) {
                updatedItem[prop] = changedElement[prop]
                changed = true
              }
            })
            break

          case 'DataSource':
          case 'Dataset':
            // For DataSource, only sync structural properties and user selections
            // but handle them carefully to prevent infinite loops
            if (changedElement.isUserSelection) {
              // If this is a user selection, update the target element's state directly
              // but mark it as a sync operation to prevent cascading updates
              updatedItem.selectedItem = changedElement.selectedItem
              updatedItem.value = changedElement.value
              updatedItem.isSyncUpdate = true // Flag to prevent infinite loops
              changed = true
            } else {
              // Sync structural properties like sourceType, formSource, etc.
              ['sourceType', 'formSource'].forEach((prop) => {
                if (changedElement[prop] !== undefined && changedElement[prop] !== itemData[prop]) {
                  updatedItem[prop] = changedElement[prop]
                  changed = true
                }
              })
            }
            break

          default:
            // For other element types, do a generic property sync
            if (changedElement.options && itemData.options) {
              updatedItem.options = [...itemData.options] // Clone options but don't change them
              changed = true
            }
        }

        // If any properties were changed, update the element
        if (changed) {
          updatedItem.dirty = true
          updateElement(updatedItem)
        }
      })
    },
    [getDataById, props.toolbarItems, updateElement]
  )

  const getElement = (item, index) => {
    if (item.custom) {
      if (!item.component || typeof item.component !== 'function') {
        item.component = props.registry.get(item.key)
      }
    }
    const SortableFormElement = SortableFormElements[item.element]
    if (SortableFormElement === null) {
      return null
    }
    return (
      <SortableFormElement
        id={item.id}
        key={item.id}
        seq={seqRef.current}
        index={index}
        moveCard={moveCard}
        insertCard={insertCard}
        mutable // Set to true to make inputs interactive
        preview // Add preview prop to identify preview mode
        parent={props.parent}
        editModeOn={props.editModeOn}
        isDraggable
        sortData={item.id}
        data={item}
        getDataById={getDataById}
        setAsChild={setAsChild}
        removeChild={removeChild}
        _onDestroy={_onDestroy}
        getActiveUserProperties={props.getActiveUserProperties}
        onElementChange={syncRowChanges} // Add callback for syncing changes in preview
        updateElement={updateElement} // Pass updateElement for state changes
        getDataSource={props.getDataSource || defaultGetDataSource}
        getFormSource={props.getFormSource}
        getFormContent={props.getFormContent}
        onUploadFile={props.onUploadFile || defaultOnUploadFile}
        onUploadImage={props.onUploadImage || defaultOnUploadImage}
        onDownloadFile={props.onDownloadFile || defaultOnDownloadFile}
        onViewFile={props.onViewFile}
      />
    )
  }

  const showEditForm = () => {
    const handleUpdateElement = (element) => {
      updateElement(element)

      // Directly call syncRowChanges here if the element is part of a multi-column row
      if (element.parentId && element.row !== undefined && element.col !== undefined) {
        syncRowChanges(element)
      }
    }

    // Create a preview object with all required methods directly accessible
    const previewObject = {
      syncRowChanges,
      updateElement: handleUpdateElement,
      getDataById,
      state: { data },
    }

    const formElementEditProps = {
      showCorrectColumn: props.showCorrectColumn,
      files: props.files,
      toolbarItems: props.toolbarItems,
      manualEditModeOff,
      // Pass the enhanced preview object
      preview: previewObject,
      element: props.editElement,
      updateElement: handleUpdateElement,
      getFormSource: props.getFormSource,
      getFormContent: props.getFormContent,
      onImageUpload: props.onImageUpload,
      t: props.t,
    }
    return props.renderEditForm(formElementEditProps)
  }

  let classes = props.className
  if (props.editMode) {
    classes += ' is-editing'
  }

  const items = data
    .filter((item) => !!item && !item.parentId)
    .map((item, index) => getElement(item, index))

  // The Sortable container is itself a drop target so toolbar items can be dropped
  // in the gaps between elements (where no child drop target exists).
  const sortableRef = useRef(null)

  const [{ isOverSortable }, sortableDrop] = useDrop({
    accept: [ItemTypes.CARD, ItemTypes.BOX],
    drop: (item, monitor) => {
      if (monitor.didDrop()) return

      // Walk child elements to find right insertion index from cursor Y
      const el = sortableRef.current
      let insertIndex = items.length

      if (el) {
        const clientY = monitor.getClientOffset()?.y
        if (clientY !== undefined) {
          for (let i = 0; i < el.children.length; i++) {
            const rect = el.children[i].getBoundingClientRect()
            if (clientY < rect.top + rect.height / 2) {
              insertIndex = i
              break
            }
          }
        }
      }

      // Restore items dragged out of a multi-column cell onto empty canvas space
      if (item.data?.parentId && typeof insertCard === 'function') {
        insertCard(item, insertIndex, item.id)
        return
      }

      if (!item.isNew || !item.data || item.isProcessed) return
      if (typeof item.onCreate !== 'function') return

      const newItem = item.onCreate(item.data)
      if (!newItem) return

      item.isProcessed = true
      insertCard(newItem, insertIndex)
    },
    collect: (monitor) => ({
      isOverSortable: monitor.isOver({ shallow: true }),
    }),
  })

  const combinedSortableRef = (el) => {
    sortableRef.current = el
    sortableDrop(el)
  }

  return (
    <div className={classes} style={{ height: '100%', scrollbarWidth: 'none' }}>
      <div
        className="preview-toolbar"
        style={{
          display: 'flex',
          gap: '8px',
          padding: '12px',
          backgroundColor: '#fafafa',
          borderBottom: '1px solid #d9d9d9',
        }}
      >
        <Button icon={<UndoOutlined />} onClick={undo}>
          Undo
        </Button>
        <Button icon={<RedoOutlined style={{ transform: 'scaleX(-1)' }} />} onClick={redo}>
          Redo
        </Button>
      </div>
      <div className="edit-form" ref={editForm}>
        {props.editElement !== null && showEditForm()}
      </div>
      <div
        className="Sortable"
        ref={combinedSortableRef}
        style={{
          minHeight: '200px',
          transition: 'background-color 0.2s',
          backgroundColor: isOverSortable ? '#f0f8ff' : 'transparent',
        }}
      >
        {items}
      </div>
      <SortableFormElements.PlaceHolder
        id="form-place-holder"
        show={items.length === 0}
        index={items.length}
        moveCard={moveCard}
        insertCard={insertCard}
        data={{}}
      />
    </div>
  )
}

Preview.defaultProps = {
  showCorrectColumn: false,
  files: [],
  editMode: false,
  editElement: null,
  className: 'react-form-builder-preview',
  renderEditForm: (props) => <FormElementsEdit {...props} />,
}

export default Preview
