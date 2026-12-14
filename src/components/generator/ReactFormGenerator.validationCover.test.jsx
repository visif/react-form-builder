import { fireEvent, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import ReactFormGenerator from './ReactFormGenerator'

const { validated, collected } = vi.hoisted(() => ({
  validated: vi.fn(),
  collected: vi.fn(),
}))

vi.mock('./hooks/useFormValidation', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    useFormValidation(props, collectFormItems) {
      const validation = actual.useFormValidation(props, (items) => {
        collected()
        return collectFormItems(items)
      })
      return {
        ...validation,
        validateForm() {
          validated()
          return validation.validateForm()
        },
      }
    },
  }
})

const field = (id, extra = {}) => ({
  id, element: 'TextInput', field_name: id, label: id, ...extra,
})
const section = (id) => ({ id, element: 'Section', header: id })

describe('required-field outline', () => {
  beforeEach(() => {
    // A failed submit deliberately leaves the form's draft in storage.
    ReactFormGenerator.clearDraftData({})
  })

  it.each([
    ['optional fields', field('name'), {}],
    ['a locked field', field('name', { required: true, readOnly: true }), {}],
    ['a read-only form', field('name', { required: true }), { readOnly: true }],
  ])('does not outline a sectionless form with %s', (_, item, props) => {
    const { container } = render(<ReactFormGenerator hideActions data={[item]} {...props} />)
    expect(container.querySelector('.rfb-validation-cover')).toBeNull()
  })

  it('updates a sectionless outline when required status changes and on failed submit', () => {
    const required = [field('name', { required: true })]
    const { container, rerender } = render(<ReactFormGenerator hideActions data={required} />)
    expect(container.querySelector('.rfb-validation-cover--preview')).not.toBeNull()
    fireEvent.submit(container.querySelector('form'))
    expect(container.querySelector('.rfb-validation-cover--error')).not.toBeNull()
    rerender(<ReactFormGenerator hideActions data={[field('name')]} />)
    expect(container.querySelector('.rfb-validation-cover')).toBeNull()
  })

  it('keeps explicit workflow targets even when the assigned section is optional', () => {
    const data = [section('first'), field('note'), section('second'), field('reason')]
    const { container, rerender } = render(
      <ReactFormGenerator hideActions data={data} activeSectionIds={['first']} />
    )
    const target = () => container.querySelector('.rfb-validation-cover-start')?.dataset.rfbId
    expect(target()).toBe('first')
    rerender(<ReactFormGenerator hideActions data={data} activeSectionFieldNames={['reason']} />)
    expect(target()).toBe('second')
    rerender(<ReactFormGenerator hideActions data={data} activeSectionIds={['missing']} />)
    expect(target()).toBeUndefined()
  })

  it.each([false, true])('omits filled optional blocks (changed sections only: %s)', (onlyChanged) => {
    const data = [
      section('optional'), field('note'), field('locked', { required: true, readOnly: true }),
      section('required'), field('reason'), field('name', { required: true }),
    ]
    const { container } = render(
      <ReactFormGenerator hideActions data={data} validateFilledSectionOnly={onlyChanged} />
    )
    const edit = (name) =>
      fireEvent.change(container.querySelector(`[name="${name}"]`), { target: { value: 'edited' } })
    edit('note')
    expect(container.querySelector('.rfb-validation-cover')).toBeNull()
    edit('reason')
    expect(container.querySelector('.rfb-validation-cover--preview')?.dataset.rfbId).toBe('required')
    fireEvent.submit(container.querySelector('form'))
    expect(container.querySelector('.rfb-validation-cover--error')?.dataset.rfbId).toBe('required')
    expect(container.querySelectorAll('.rfb-validation-cover-start')).toHaveLength(1)
  })

  it('does not recollect on unrelated renders or run submit checks while editing', () => {
    const data = [section('details'), field('name', { required: true })]
    const onSubmit = vi.fn()
    const { container, rerender } = render(<ReactFormGenerator hideActions data={data} />)
    collected.mockClear()
    validated.mockClear()
    rerender(<ReactFormGenerator hideActions data={[...data]} actionName="Save" onSubmit={onSubmit} />)
    expect.soft(collected).not.toHaveBeenCalled()
    fireEvent.change(container.querySelector('[name="name"]'), { target: { value: 'Ada' } })
    expect.soft(validated).not.toHaveBeenCalled()
    fireEvent.submit(container.querySelector('form'))
    expect(validated).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('still checks optional answers for correctness without a required-field outline', () => {
    const data = [section('quiz'), field('answer', { canHaveAnswer: true, correct: 'yes' })]
    const onSubmit = vi.fn()
    const { container } = render(
      <ReactFormGenerator hideActions data={data} validateForCorrectness onSubmit={onSubmit} />
    )
    fireEvent.change(container.querySelector('[name="answer"]'), { target: { value: 'no' } })
    fireEvent.submit(container.querySelector('form'))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(container.querySelector('.rfb-validation-cover')).toBeNull()
  })
})
