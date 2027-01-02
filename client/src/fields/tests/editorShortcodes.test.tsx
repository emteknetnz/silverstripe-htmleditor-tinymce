/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { fieldElement, makeData, makeProps, renderField, startEditor } from './editorFieldHarness';
import { resetTinyMce, type FakeEditor } from './tinymceHarness';

vi.mock('../../lib/loadTinyMce', async () => {
  const { loadTinyMce } = await import('./tinymceHarness');
  return { loadTinyMce };
});

afterEach(() => {
  cleanup();
  resetTinyMce();
});

const STORED = `<p>One [image id='5' foo="x" src="/a.png"] two</p>[embed width=480]https://example.com/v[/embed]`;

// The line break between the blocks is what the editor adds
const WRITTEN =
  '<p>One [image src="/a.png" id="5" foo="x"] two</p>\n[embed url="https://example.com/v" width="480"]https://example.com/v[/embed]';

const getBody = (editor: FakeEditor): HTMLElement => {
  const body = editor.getBody();
  if (!body) {
    throw new Error('The editor has no body');
  }
  return body;
};

const images = (editor: FakeEditor) =>
  Array.from(getBody(editor).querySelectorAll('img[data-shortcode="image"]'));

const embeds = (editor: FakeEditor) =>
  Array.from(getBody(editor).querySelectorAll('div[data-shortcode="embed"]'));

const startStored = async () => {
  const view = renderField({ value: STORED });
  const editor = await startEditor();
  return { ...view, editor };
};

test('an opened form shows pictures and stays clean', async () => {
  const { editor, readForm } = await startStored();
  act(() => {
    editor.dispatch('change');
    editor.dispatch('SetContent');
  });
  expect(images(editor)).toHaveLength(1);
  expect(images(editor)[0]?.getAttribute('data-id')).toBe('5');
  expect(images(editor)[0]?.getAttribute('src')).toBe('/a.png');
  expect(embeds(editor)).toHaveLength(1);
  expect(getBody(editor).textContent).not.toContain('[image');
  expect(getBody(editor).textContent).not.toContain('[embed');
  expect(readForm()).toEqual({ value: STORED, isDirty: false });
});

test('a typed word keeps every code, and an undo gives the stored value back', async () => {
  const { editor, readForm } = await startStored();
  act(() => {
    getBody(editor).querySelector('p')?.append(' typed');
    editor.dispatch('input');
  });
  expect(readForm()).toEqual({
    value: WRITTEN.replace(' two</p>', ' two typed</p>'),
    isDirty: true,
  });
  act(() => {
    editor.undoManager.add();
  });
  act(() => {
    editor.undoManager.undo();
  });
  expect(readForm()).toEqual({ value: STORED, isDirty: false });
  expect(images(editor)).toHaveLength(1);
  expect(embeds(editor)).toHaveLength(1);
});

test('only content of the format html is turned', async () => {
  const { editor } = await startStored();
  const body = getBody(editor);
  expect(editor.getContent({ format: 'raw' })).toBe(body.innerHTML);
  expect(editor.getContent({ format: 'raw' })).toContain('data-shortcode="image"');
  expect(editor.getContent({ format: 'text' })).toBe(body.textContent);
  expect(editor.getContent()).toBe(WRITTEN);
  const code = '[image id="5"]';
  const element = '<img data-id="5" data-shortcode="image">';
  ['raw', 'text'].forEach((format) => {
    expect(editor.dispatch('BeforeSetContent', { format, content: code }).content).toBe(code);
    expect(editor.dispatch('GetContent', { format, content: element }).content).toBe(element);
  });
});

test('a new value from beside the editor shows its pictures', async () => {
  const onChange = vi.fn();
  const element = (value: string) => fieldElement(makeProps({ data: makeData(), value, onChange }));
  const view = render(element('<p>One</p>'));
  const editor = await startEditor();
  view.rerender(element('<p>[image src="/b.png" id="6"]</p>'));
  expect(images(editor).map((image) => image.getAttribute('src'))).toEqual(['/b.png']);
  view.rerender(element('<p>[image src="/c.png" id="6"]</p>'));
  expect(images(editor).map((image) => image.getAttribute('src'))).toEqual(['/c.png']);
  expect(onChange).not.toHaveBeenCalled();
});

test('HTML that is inserted at the selection is turned too', async () => {
  const { readForm } = renderField({ value: '<p>One</p>' });
  const editor = await startEditor();
  const text = getBody(editor).querySelector('p')?.firstChild;
  if (!text) {
    throw new Error('The paragraph has no text');
  }
  editor.selection.setCursorLocation(text, 3);
  act(() => editor.insertContent('[image src="/a.png" id="5"]'));
  expect(images(editor)).toHaveLength(1);
  expect(readForm()).toEqual({ value: '<p>One[image src="/a.png" id="5"]</p>', isDirty: true });
});

test('every editor on the page turns its codes', async () => {
  const startOne = async (id: string, value: string) => {
    render(fieldElement(makeProps({ id, name: id, data: makeData(), value })));
    return startEditor();
  };
  const first = await startOne('a', '<p>[image id="1"]</p>');
  const second = await startOne('b', '<p>[image id="2"]</p>');
  expect(images(first).map((image) => image.getAttribute('data-id'))).toEqual(['1']);
  expect(images(second).map((image) => image.getAttribute('data-id'))).toEqual(['2']);
  expect(first.getContent()).toBe('<p>[image id="1"]</p>');
  expect(second.getContent()).toBe('<p>[image id="2"]</p>');
});
