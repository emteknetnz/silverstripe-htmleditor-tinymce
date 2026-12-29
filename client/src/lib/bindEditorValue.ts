import type { Editor } from 'tinymce';

const collapseBetweenTags = (html: string): string => html.replace(/>\s+</g, '><');

/**
 * Keeps a TinyMCE editor and a form value in step. Call it from `setup`, and `apply()` on each new
 * form value. A form value that the editor only rewrites stays as it is.
 */
export const bindEditorValue = (
  editor: Editor,
  getValue: () => unknown,
  send: (value: unknown) => void,
) => {
  let isReady = false;
  let isSetting = false;
  let loaded: { value: unknown } | null = null;
  // The form value that the field and the editor last agreed on
  let known: unknown;
  let baseline = { value: known, content: '' };
  let lastContent = '';

  const takeBaseline = (value: unknown) => {
    known = value;
    lastContent = editor.getContent();
    baseline = { value, content: lastContent };
  };

  const apply = (value: unknown) => {
    if (!isReady || Object.is(value, known)) {
      return;
    }
    const html = typeof value === 'string' ? value : '';
    if (collapseBetweenTags(editor.getContent()) !== collapseBetweenTags(html)) {
      isSetting = true;
      editor.setContent(html);
      isSetting = false;
    }
    takeBaseline(value);
  };

  editor.on('input change undo redo SetContent', () => {
    if (!isReady) {
      // TinyMCE has just read the textarea
      loaded = { value: getValue() };
      return;
    }
    if (isSetting) {
      return;
    }
    const content = editor.getContent();
    if (content === lastContent) {
      return;
    }
    lastContent = content;
    known = content === baseline.content ? baseline.value : content;
    send(known);
  });

  editor.on('init', () => {
    isReady = true;
    takeBaseline(loaded ? loaded.value : getValue());
    apply(getValue());
  });

  return { apply };
};
