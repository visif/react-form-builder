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

  it('continues fields before the first section through the end of that section', () => {
    document.body.innerHTML = `
      <form class="react-form-builder-form">
        <div class="rfb-item">intro</div>
        <div class="rfb-item rfb-section-item" data-rfb-id="s1">Section 1</div>
        <div class="rfb-item">section 1 fields</div>
        <div class="rfb-item rfb-section-item" data-rfb-id="s2">Section 2</div>
        <div class="rfb-item">section 2 fields</div>
      </form>
    `
    const form = document.querySelector('form')
    highlightValidationCover(form, ['', 's1'], { tone: 'preview', scroll: false })

    const covered = [...form.querySelectorAll('.rfb-validation-cover')].map(
      (element) => element.textContent
    )
    expect(covered).toEqual(['intro', 'Section 1', 'section 1 fields'])
    expect(form.querySelector('.rfb-item').classList.contains('rfb-validation-cover-start')).toBe(true)
    expect(form.querySelector('[data-rfb-id="s1"]').nextElementSibling.classList.contains('rfb-validation-cover-end')).toBe(true)
    expect(form.querySelector('[data-rfb-id="s1"]').classList.contains('rfb-validation-cover-start')).toBe(false)
    expect(form.querySelector('[data-rfb-id="s2"]').classList.contains('rfb-validation-cover')).toBe(false)
  })

  it('stops the first section at the next part heading', () => {
    document.body.innerHTML = `
      <form class="react-form-builder-form">
        <div class="rfb-item" data-section="(Refer. FM-ACC-02)">refer</div>
        <div class="rfb-item rfb-section-item" data-rfb-id="s1" data-section="ส่วนที่ 1">ส่วนที่ 1</div>
        <div class="rfb-item">name</div>
        <div class="rfb-item" data-section="ส่วนที่ 2 รายละเอียด">ส่วนที่ 2</div>
        <div class="rfb-item">request type</div>
        <div class="rfb-item rfb-section-item" data-rfb-id="s3" data-section="ส่วนที่ 3">ส่วนที่ 3</div>
      </form>
    `
    const form = document.querySelector('form')
    highlightValidationCover(form, ['s1'], { tone: 'preview', scroll: false })

    const covered = [...form.querySelectorAll('.rfb-validation-cover')].map(
      (element) => element.textContent
    )
    expect(covered).toEqual(['ส่วนที่ 1', 'name'])
    expect(form.querySelector('[data-section="ส่วนที่ 2 รายละเอียด"]').classList.contains('rfb-validation-cover')).toBe(false)
  })

  it('keeps a subtitle inside the first section', () => {
    document.body.innerHTML = `
      <form class="react-form-builder-form">
        <div class="rfb-item rfb-section-item" data-rfb-id="s1" data-section="หัวข้อการเปลี่ยนแปลง">หัวข้อ</div>
        <div class="rfb-item">reason</div>
        <div class="rfb-item" data-section="รายละเอียดการเปลี่ยนแปลงที่เกิดขึ้น">details heading</div>
        <div class="rfb-item">products</div>
        <div class="rfb-item rfb-section-item" data-rfb-id="s2" data-section="หัวหน้าส่วนงาน">next</div>
      </form>
    `
    const form = document.querySelector('form')
    highlightValidationCover(form, ['s1'], { tone: 'preview', scroll: false })

    const covered = [...form.querySelectorAll('.rfb-validation-cover')].map(
      (element) => element.textContent
    )
    expect(covered).toEqual(['หัวข้อ', 'reason', 'details heading', 'products'])
    expect(form.querySelector('[data-rfb-id="s2"]').classList.contains('rfb-validation-cover')).toBe(false)
  })

  it('keeps each later section as its own outline', () => {
    const form = mountForm()
    highlightValidationCover(form, ['s1', 's2'], { scroll: false })

    expect(form.querySelector('[data-rfb-id="s1"]').classList.contains('rfb-validation-cover-start')).toBe(true)
    expect(form.querySelector('[data-rfb-id="s2"]').classList.contains('rfb-validation-cover-start')).toBe(true)
  })

  it('clears the outline', () => {
    const form = mountForm()
    highlightValidationCover(form, ['s1'])
    clearValidationCover(form)
    expect(form.querySelector('.rfb-validation-cover')).toBeNull()
  })
})
