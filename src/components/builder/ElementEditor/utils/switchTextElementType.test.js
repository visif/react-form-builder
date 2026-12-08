import { describe, expect, it } from 'vitest'

import {
  buildSwitchedTextElement,
  getTextSwitchTargets,
  isSwitchableTextElement,
  isTextElementTypeSwap,
  resolveTextElementTitle,
} from './switchTextElementType'

describe('switchTextElementType', () => {
  it('identifies text, multiline, datasource, signature, and date as switchable', () => {
    expect(isSwitchableTextElement('TextInput')).toBe(true)
    expect(isSwitchableTextElement('TextArea')).toBe(true)
    expect(isSwitchableTextElement('DataSource')).toBe(true)
    expect(isSwitchableTextElement('Signature2')).toBe(true)
    expect(isSwitchableTextElement('DatePicker')).toBe(true)
    expect(isSwitchableTextElement('NumberInput')).toBe(false)
    expect(isSwitchableTextElement('Signature')).toBe(false)
    expect(isSwitchableTextElement('Checkboxes')).toBe(false)
    expect(getTextSwitchTargets('TextInput')).toEqual([
      'TextArea',
      'DataSource',
      'Signature2',
      'DatePicker',
    ])
    expect(getTextSwitchTargets('TextArea')).toEqual([
      'TextInput',
      'DataSource',
      'Signature2',
      'DatePicker',
    ])
    expect(getTextSwitchTargets('Dropdown')).toEqual([])
    expect(isTextElementTypeSwap('TextInput', 'DatePicker')).toBe(true)
    expect(isTextElementTypeSwap('TextArea', 'Signature2')).toBe(true)
    expect(isTextElementTypeSwap('TextInput', 'TextInput')).toBe(false)
    expect(isTextElementTypeSwap('TextInput', 'Dropdown')).toBe(false)
  })

  it('converts Text Input to Data Source, Signature, and Date while preserving identity', () => {
    const current = {
      id: 'text-1',
      element: 'TextInput',
      text: 'Text Input',
      field_name: 'text_input_abc',
      label: '<p>Patient name</p>',
      required: true,
      formularKey: 'patient_name',
      canHaveAnswer: true,
      parentId: 'row-1',
      row: 2,
      col: 0,
      cellName: 'r3c1',
      value: 'Ada',
      formFieldtext_1: true,
    }

    const multiline = buildSwitchedTextElement(current, current, 'TextArea')
    expect(multiline.element).toBe('TextArea')
    expect(multiline.text).toBe('Multi-line Input')
    expect(multiline.id).toBe('text-1')
    expect(multiline.field_name).toBe('text_input_abc')
    expect(multiline.label).toBe('<p>Patient name</p>')
    expect(multiline.required).toBe(true)
    expect(multiline.canHaveAnswer).toBe(true)
    expect('formularKey' in multiline).toBe(false)
    expect('value' in multiline).toBe(false)

    const backToText = buildSwitchedTextElement(multiline, multiline, 'TextInput')
    expect(backToText.element).toBe('TextInput')
    expect(backToText.text).toBe('Text Input')
    expect(backToText.formularKey).toBe('')
    expect(backToText.label).toBe('<p>Patient name</p>')

    const dataSource = buildSwitchedTextElement(current, current, 'DataSource')
    expect(dataSource.id).toBe('text-1')
    expect(dataSource.element).toBe('DataSource')
    expect(dataSource.text).toBe('DataSource')
    expect(dataSource.field_name).toBe('text_input_abc')
    expect(dataSource.label).toBe('<p>Patient name</p>')
    expect(dataSource.required).toBe(true)
    expect(dataSource.parentId).toBe('row-1')
    expect(dataSource.row).toBe(2)
    expect(dataSource.cellName).toBe('r3c1')
    expect(dataSource.sourceType).toBe('name')
    expect(dataSource.formSource).toBe('')
    expect(dataSource.formField).toEqual({})
    expect(dataSource.canHaveAnswer).toBe(true)
    expect('formularKey' in dataSource).toBe(false)
    expect('value' in dataSource).toBe(false)
    expect('formFieldtext_1' in dataSource).toBe(false)

    const signature = buildSwitchedTextElement(current, current, 'Signature2')
    expect(signature.element).toBe('Signature2')
    expect(signature.text).toBe('Signature')
    expect(signature.position).toBe('Placeholder Text')
    expect(signature.specificRole).toBe('specific')
    expect(signature.label).toBe('<p>Patient name</p>')
    expect('formularKey' in signature).toBe(false)
    expect('canHaveAnswer' in signature).toBe(false)

    const date = buildSwitchedTextElement(current, current, 'DatePicker')
    expect(date.element).toBe('DatePicker')
    expect(date.text).toBe('Date')
    expect(date.dateFormat).toBe('DD MMM YYYY')
    expect(date.timeFormat).toBe('hh:mm aa')
    expect(date.showTimeSelect).toBe(false)
    expect(date.showTimeSelectOnly).toBe(false)
    expect(date.overdueNotification).toBe(false)
    expect(date.defaultToday).toBe(false)
    expect(date.readOnly).toBe(false)
    expect('formularKey' in date).toBe(false)
  })

  it('converts back to Text Input and uses toolbar titles and date format', () => {
    const toolbarItems = [
      { key: 'TextInput', name: 'ข้อความ', formularKey: '', canHaveAnswer: true },
      { key: 'DataSource', name: 'แหล่งข้อมูล', sourceType: 'name', formSource: '', canHaveAnswer: true },
      { key: 'Signature2', name: 'ลายเซ็น', position: 'ผู้ตรวจ' },
      {
        key: 'DatePicker',
        name: 'วันที่',
        dateFormat: 'dd MMM yyyy',
        timeFormat: 'hh:mm aa',
        showTimeSelect: false,
        showTimeSelectOnly: false,
      },
    ]

    expect(resolveTextElementTitle('DataSource', toolbarItems)).toBe('แหล่งข้อมูล')
    expect(resolveTextElementTitle('Signature2', toolbarItems)).toBe('ลายเซ็น')
    expect(resolveTextElementTitle('DatePicker', toolbarItems)).toBe('วันที่')

    const date = {
      id: 'date-1',
      element: 'DatePicker',
      text: 'วันที่',
      field_name: 'date_picker_1',
      label: '<p>Visit date</p>',
      dateFormat: 'dd MMM yyyy',
      showTimeSelect: false,
      showTimeSelectOnly: false,
      overdueNotification: false,
      position: 'should be removed',
      sourceType: 'name',
    }
    const live = {
      ...date,
      label: '<p>Visit date edited</p>',
    }

    const switched = buildSwitchedTextElement(date, live, 'TextInput', toolbarItems)
    expect(switched.element).toBe('TextInput')
    expect(switched.text).toBe('ข้อความ')
    expect(switched.label).toBe('<p>Visit date</p>')
    expect(switched.formularKey).toBe('')
    expect(switched.canHaveAnswer).toBe(true)
    expect('dateFormat' in switched).toBe(false)
    expect('position' in switched).toBe(false)
    expect('sourceType' in switched).toBe(false)

    const asDate = buildSwitchedTextElement(
      { ...switched, element: 'TextInput' },
      switched,
      'DatePicker',
      toolbarItems
    )
    expect(asDate.dateFormat).toBe('dd MMM yyyy')
    expect('defaultToday' in asDate).toBe(false)
    expect('readOnly' in asDate).toBe(false)

    const asSignature = buildSwitchedTextElement(switched, switched, 'Signature2', toolbarItems)
    expect(asSignature.position).toBe('ผู้ตรวจ')
    expect(asSignature.specificRole).toBe('specific')
    expect(asSignature.text).toBe('ลายเซ็น')
  })

  it('prefers the open editor label over the stored element and rejects invalid targets', () => {
    const current = {
      id: 'ds-1',
      element: 'DataSource',
      text: 'DataSource',
      label: '<p>Edited label</p>',
      sourceType: 'form',
      formSource: 9,
      formFieldcode: true,
    }
    const live = {
      ...current,
      label: '<p>Stored label</p>',
      sourceType: 'name',
    }

    expect(buildSwitchedTextElement(current, live, 'DataSource')).toBeNull()
    expect(buildSwitchedTextElement(current, live, 'NumberInput')).toBeNull()
    expect(buildSwitchedTextElement({ element: 'Dropdown' }, null, 'TextInput')).toBeNull()

    const switched = buildSwitchedTextElement(current, live, 'TextInput')
    expect(switched.label).toBe('<p>Edited label</p>')
    expect(switched.element).toBe('TextInput')
    expect('sourceType' in switched).toBe(false)
    expect('formFieldcode' in switched).toBe(false)
  })
})
