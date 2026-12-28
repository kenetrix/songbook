/** Attachment that opens a dialog as a modal and returns the focus when it goes away. */
export function modal(node: HTMLDialogElement) {
  const previous = document.activeElement;
  node.showModal();
  return () => {
    if (previous instanceof HTMLElement) previous.focus();
  };
}
