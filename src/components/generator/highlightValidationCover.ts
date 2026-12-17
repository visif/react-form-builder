const COVER_CLASS = 'rfb-validation-cover'
const COVER_START_CLASS = 'rfb-validation-cover-start'
const COVER_END_CLASS = 'rfb-validation-cover-end'
const PREVIEW_CLASS = 'rfb-validation-cover--preview'
const ERROR_CLASS = 'rfb-validation-cover--error'

export type ValidationCoverTone = 'preview' | 'error'

const TONE_CLASS: Record<ValidationCoverTone, string> = {
  preview: PREVIEW_CLASS,
  error: ERROR_CLASS,
}

const isSectionNode = (element: Element): boolean =>
  element.classList.contains('rfb-section-item')

const isToolbar = (element: Element): boolean =>
  element.classList.contains('btn-toolbar')

const headingText = (element: Element): string =>
  (element.getAttribute('data-section') || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * A Header that starts the next numbered part, such as "ส่วนที่ 2".
 * A subtitle inside the current Section, such as "รายละเอียดการเปลี่ยนแปลง", does not.
 */
const isNextPartHeader = (element: Element): boolean => {
  if (!element.hasAttribute('data-section') || isSectionNode(element)) {
    return false
  }
  return /^(ส่วนที่|section|part)(\s|\d|$)/i.test(headingText(element))
}

export const clearValidationCover = (root: ParentNode): void => {
  root.querySelectorAll(`.${COVER_CLASS}`).forEach((element) => {
    element.classList.remove(
      COVER_CLASS,
      COVER_START_CLASS,
      COVER_END_CLASS,
      PREVIEW_CLASS,
      ERROR_CLASS
    )
  })
}

const markCover = (nodes: Element[], tone: ValidationCoverTone): void => {
  if (nodes.length === 0) {
    return
  }
  nodes.forEach((element) => {
    element.classList.add(COVER_CLASS, TONE_CLASS[tone])
  })
  nodes[0].classList.add(COVER_START_CLASS)
  nodes[nodes.length - 1].classList.add(COVER_END_CLASS)
}

const nodesBeforeFirstSection = (form: HTMLFormElement): Element[] => {
  const nodes: Element[] = []
  for (const child of Array.from(form.children)) {
    if (isSectionNode(child) || isToolbar(child)) {
      break
    }
    nodes.push(child)
  }
  return nodes
}

const nodesForSection = (form: HTMLFormElement, sectionId: string): Element[] => {
  const sectionEl = form.querySelector(`[data-rfb-id="${sectionId}"]`)
  if (!sectionEl) {
    return []
  }
  // The first Section runs until the next Section widget. A numbered part
  // heading such as "ส่วนที่ 2" ends it early. A subtitle stays inside.
  const stopAtNextPart = sectionEl === form.querySelector('.rfb-section-item')
  const nodes = [sectionEl]
  let sibling = sectionEl.nextElementSibling
  while (sibling) {
    if (
      isSectionNode(sibling) ||
      isToolbar(sibling) ||
      (stopAtNextPart && isNextPartHeader(sibling))
    ) {
      break
    }
    nodes.push(sibling)
    sibling = sibling.nextElementSibling
  }
  return nodes
}

const scrollCoverIntoView = (element: Element): void => {
  const pane = element.closest('.vdc-online-form-task-drawer__form-pane')
  if (pane instanceof HTMLElement) {
    const paneRect = pane.getBoundingClientRect()
    const elementRect = element.getBoundingClientRect()
    pane.scrollTo({
      top: pane.scrollTop + (elementRect.top - paneRect.top) - 24,
      behavior: 'smooth',
    })
    return
  }
  if (typeof element.scrollIntoView === 'function') {
    element.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

export type ValidationCoverOptions = {
  /** Blue while the form is open. Red after a failed submit. */
  tone?: ValidationCoverTone
  /** Scroll the covered block into view. Off for the open-state highlight. */
  scroll?: boolean
}

/**
 * Outline every block the submit check actually reads, from each Section
 * header through the fields that belong to it.
 */
export const highlightValidationCover = (
  form: HTMLFormElement,
  sectionIds: string[],
  options?: ValidationCoverOptions
): void => {
  const tone = options?.tone ?? 'error'
  const scroll = options?.scroll !== false
  clearValidationCover(form)

  // [] means nothing to outline. The empty id explicitly selects fields
  // before the first section, including a form with no sections at all.
  const firstSectionEl = form.querySelector('.rfb-section-item')
  const groups: Element[][] = []
  sectionIds.forEach((sectionId, index) => {
    const nodes = sectionId
      ? nodesForSection(form, sectionId)
      : firstSectionEl
        ? nodesBeforeFirstSection(form)
        : Array.from(form.querySelectorAll(':scope > .rfb-item'))
    if (nodes.length === 0) {
      return
    }
    const previous = groups[groups.length - 1]
    const continuesFirstSection =
      sectionIds[index - 1] === '' &&
      nodes[0] === firstSectionEl &&
      previous != null &&
      previous.length > 0
    if (continuesFirstSection && previous) {
      previous.push(...nodes)
      return
    }
    groups.push(nodes)
  })

  groups.forEach((nodes) => markCover(nodes, tone))

  const first = groups.flat().find(Boolean)
  if (scroll && first) {
    scrollCoverIntoView(first)
  }
}
