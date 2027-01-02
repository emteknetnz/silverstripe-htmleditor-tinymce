import { openModal } from '@silverstripe/admin';
import type { ComponentType } from 'react';
import type { Editor } from 'tinymce';

/**
 * Opens a dialog of the editor, and gives focus and the selection back when it closes. Resolves to
 * false when the editor was removed meanwhile
 */
export const openEditorDialog = async <P extends object>(
  editor: Editor,
  Component: ComponentType<P & { onClose: () => void }>,
  props: P,
  options: Parameters<typeof openModal>[2],
): Promise<boolean> => {
  const bookmark = editor.selection.getBookmark(2, true);
  await openModal(Component, props, options);
  if (editor.removed) {
    return false;
  }
  // After the modal closed, so that its focus trap and its return of focus do not win
  editor.focus();
  editor.selection.moveToBookmark(bookmark);
  return true;
};
