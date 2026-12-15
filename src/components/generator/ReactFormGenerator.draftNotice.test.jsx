import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import ReactFormGenerator from './ReactFormGenerator'
import { buildDraftStorageKey } from './hooks/useDraftPersistence'

describe('restored draft notice', () => {
  beforeEach(() => {
    window.localStorage.clear()
    ReactFormGenerator.clearDraftData({})
  })

  const seedDraft = () => {
    const props = { task_id: 'task1' }
    window.localStorage.setItem(
      buildDraftStorageKey(props),
      JSON.stringify({ note: 'saved' }),
    )
  }

  it('uses the translated notice when a previous draft is restored', () => {
    seedDraft()
    const t = vi.fn((key, fallback) => (
      key === 'previousDraftRestored' ? 'ร่างกลับมาแล้ว' : fallback
    ))
    render(
      <ReactFormGenerator
        hide_actions
        task_id="task1"
        data={[{ id: 'note', element: 'TextInput', field_name: 'note', label: 'Note' }]}
        t={t}
      />,
    )
    expect(screen.getByText('ร่างกลับมาแล้ว')).toBeTruthy()
  })

  it('falls back to English when no translator is passed', () => {
    seedDraft()
    render(
      <ReactFormGenerator
        hide_actions
        task_id="task1"
        data={[{ id: 'note', element: 'TextInput', field_name: 'note', label: 'Note' }]}
      />,
    )
    expect(screen.getByText('Your previous draft has been restored.')).toBeTruthy()
  })
})
