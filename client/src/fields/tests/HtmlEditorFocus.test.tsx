import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { FIELD_ID, fieldElement, makeData, makeProps, startEditor } from './editorFieldHarness';
import { resetTinyMce } from './tinymceHarness';

vi.mock('../../lib/loadTinyMce', async () => {
  const { loadTinyMce } = await import('./tinymceHarness');
  return { loadTinyMce };
});

afterEach(() => {
  cleanup();
  resetTinyMce();
});

test('focus on the iframe goes into the editor', async () => {
  render(fieldElement(makeProps({ data: makeData() })));
  const editor = await startEditor();
  editor.focus.mockClear();
  const iframe = document.getElementById(`${FIELD_ID}_ifr`);
  if (!iframe) {
    throw new Error('The editor has no iframe');
  }
  fireEvent.focus(iframe);
  expect(editor.focus).toHaveBeenCalled();
});
