import { describe, expect, it } from 'vitest'

import { clearValidationCover, highlightValidationCover } from './highlightValidationCover'

const mountForm = () => {
  document.body.innerHTML = `
    <form class="react-form-builder-form">
      <div class="rfb-item rfb-section-item" data-rfb-id="s1">Creative</div>
      <div class="rfb-item">creative fields</div>
      <div class="rfb-item rfb-section-item" data-rfb-id="s2">QA</div>
      <div class="rfb-item">qa fields</div>
      <div class="btn-toolbar"></div>
    </form>
  `
  return document.querySelector('form')
}

describe('highlightValidationCover', () => {
  it('outlines only the section validation checks, through its fields', () => {
    const form = mountForm()
    highlightValidationCover(form, ['s2'])

    const covered = [...form.querySelectorAll('.rfb-validation-cover')].map(
      (element) => element.textContent
    )
    expect(covered).toEqual(['QA', 'qa fields'])
    expect(form.querySelector('[data-rfb-id="s2"]').classList.contains('rfb-validation-cover-start')).toBe(true)
    expect(form.querySelector('[data-rfb-id="s2"]').classList.contains('rfb-validation-cover--error')).toBe(true)
    expect(form.querySelector('.btn-toolbar').classList.contains('rfb-validation-cover')).toBe(false)
  })

  it('uses a separate color when the form is opened', () => {
    const form = mountForm()
    highlightValidationCover(form, ['s2'], { tone: 'preview', scroll: false })

    const start = form.querySelector('[data-rfb-id="s2"]')
    expect(start.classList.contains('rfb-validation-cover--preview')).toBe(true)
    expect(start.classList.contains('rfb-validation-cover--error')).toBe(false)
    expect(form.querySelector('.rfb-item:nth-child(4)').classList.contains('rfb-validation-cover--preview')).toBe(true)
  })

  it('clears the outline', () => {
    const form = mountForm()
    highlightValidationCover(form, ['s1'])
    clearValidationCover(form)
    expect(form.querySelector('.rfb-validation-cover')).toBeNull()
  })
})
