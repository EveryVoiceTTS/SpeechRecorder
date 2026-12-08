/**
 * Helpers for page-wide keyboard shortcuts (the Record and Review pages),
 * so shortcuts don't fire while someone is typing, and don't take over keys
 * a focused control already uses.
 */

/** Whether the element takes typed text, so letter keys belong to it. */
export function isTextEntry(element: HTMLElement): boolean {
  return (
    element.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName) ||
    element.getAttribute('role') === 'combobox'
  );
}

/** Elements that already do something when Space or Enter is pressed on them. */
export function isActivatable(element: HTMLElement): boolean {
  return (
    ['BUTTON', 'A', 'AUDIO'].includes(element.tagName) || element.getAttribute('role') === 'button'
  );
}
