import type { Editor } from 'tinymce';
import { readLink } from './links';

/** The `a` with an `href` that holds all of the selection */
export const findLink = (editor: Editor): Element | null => {
  const { startContainer, endContainer } = editor.selection.getRng();
  const link = editor.dom.getParent(startContainer, 'a[href]');
  return link?.contains(endContainer) ? link : null;
};

/** The type and form values of a link of the content, as `readLink()` gives them */
export const readLinkElement = (editor: Editor, link: Element) =>
  readLink({
    href: editor.dom.getAttrib(link, 'href'),
    title: editor.dom.getAttrib(link, 'title') || null,
    target: editor.dom.getAttrib(link, 'target') || null,
  });

/** Takes away the link that holds the selection, and keeps its content and the selection */
export const removeLink = (editor: Editor): void => {
  const link = findLink(editor);
  const parent = link?.parentNode;
  if (!link || !parent) {
    return;
  }
  const range = editor.selection.getRng();
  const index = Array.from(parent.childNodes).indexOf(link);
  // An offset in the link itself counts its children, which move to its place in the parent
  const place = (node: Node, offset: number): [Node, number] =>
    node === link ? [parent, index + offset] : [node, offset];
  const start = place(range.startContainer, range.startOffset);
  const end = place(range.endContainer, range.endOffset);
  editor.undoManager.transact(() => {
    // Not the `unlink` command, which splits a link of which only a part is selected
    editor.dom.remove(link, true);
    range.setStart(...start);
    range.setEnd(...end);
    editor.selection.setRng(range);
  });
  editor.focus();
};
