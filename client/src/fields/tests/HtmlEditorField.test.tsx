import type { FieldProps } from '@silverstripe/admin';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  CONFIG,
  FIELD_ID,
  fieldElement,
  makeData,
  makeProps,
  openEditor,
  renderField,
  settle,
  startEditor,
} from './editorFieldHarness';
import { createdEditors, loads, resetTinyMce, tinymce, type FakeEditor } from './tinymceHarness';

vi.mock('../../lib/loadTinyMce', async () => {
  const { loadTinyMce } = await import('./tinymceHarness');
  return { loadTinyMce };
});

afterEach(() => {
  cleanup();
  resetTinyMce();
});

const getTextarea = (name = 'Content') => {
  const textarea = screen.getByRole('textbox', { name });
  if (!(textarea instanceof HTMLTextAreaElement)) {
    throw new Error('Expected a textarea element');
  }
  return textarea;
};

const edit = (editor: FakeEditor, html: string, eventName?: string) =>
  act(() => editor.edit(html, eventName));

const typeInTextarea = (value: string) => fireEvent.change(getTextarea(), { target: { value } });

test('HtmlEditorField renders a textarea with the field id, name and value and follows new props', () => {
  const props = makeProps();
  const { rerender } = render(fieldElement(props));
  expect(getTextarea().id).toBe('Form_EditForm_Content');
  expect(getTextarea().name).toBe('Content');
  expect(getTextarea().value).toBe('<p>One</p>');
  rerender(fieldElement({ ...props, value: '<p>Two</p>' }));
  expect(getTextarea().value).toBe('<p>Two</p>');
  rerender(fieldElement({ ...props, value: null }));
  expect(getTextarea().value).toBe('');
  const tinymceScripts = Array.from(document.querySelectorAll('script')).filter((script) =>
    script.outerHTML.includes('tinymce'),
  );
  expect(tinymceScripts).toEqual([]);
});

test('HtmlEditorField calls onChange with the new string only, and onBlur on loss of focus', () => {
  const props = makeProps();
  render(fieldElement(props));
  fireEvent.change(getTextarea(), { target: { value: '<p>New</p>' } });
  fireEvent.blur(getTextarea());
  expect(props.onChange).toHaveBeenCalledTimes(1);
  expect(vi.mocked(props.onChange).mock.calls[0]).toEqual(['<p>New</p>']);
  expect(props.onBlur).toHaveBeenCalledTimes(1);
});

test('HtmlEditorField carries the read-only state, the error and its description', () => {
  const props = makeProps();
  const { rerender } = render(
    fieldElement({ ...props, readOnly: true, message: 'Wrong', describedBy: 'hint-a hint-b' }),
  );
  expect(getTextarea().readOnly).toBe(true);
  expect(getTextarea().getAttribute('aria-invalid')).toBe('true');
  expect(getTextarea().getAttribute('aria-describedby')).toBe('hint-a hint-b');
  rerender(fieldElement(props));
  expect(getTextarea().readOnly).toBe(false);
  expect(getTextarea().getAttribute('aria-invalid')).not.toBe('true');
  expect(getTextarea().getAttribute('aria-describedby')).toBeNull();
});

test('the editor starts on the textarea with the options of the server', async () => {
  renderField({ value: '<p>One</p>' });
  const editor = await startEditor();
  expect(loads.map((load) => load.baseUrl)).toEqual(['/tiny/base']);
  expect(createdEditors).toHaveLength(1);
  expect(Object.hasOwn(editor.options, 'selector')).toBe(false);
  expect(editor.options.target).toBe(document.getElementById(FIELD_ID));
  expect(editor.options.height).toBe('400px');
  expect(editor.options.iframe_aria_text).toBe('Content');
  expect(editor.options.readonly).not.toBe(true);
  expect(editor.options).toMatchObject({
    baseURL: CONFIG.baseURL,
    row_height: CONFIG.row_height,
    toolbar: CONFIG.toolbar,
    contextmenu: CONFIG.contextmenu,
    external_plugins: CONFIG.external_plugins,
    valid_elements: CONFIG.valid_elements,
    skin: CONFIG.skin,
  });
  expect(editor.getContent()).toBe('<p>One</p>');
});

test('options with no row_height keep their height', async () => {
  // JSON.stringify drops an undefined key, so the options hold no row_height
  renderField({ data: makeData({ ...CONFIG, row_height: undefined, height: 250 }) });
  const editor = await startEditor();
  expect(editor.options.height).toBe(250);
});

test.each([
  { name: 'a placeholder', value: '$Foo', content: '<p>$Foo</p>' },
  { name: 'two blocks', value: '<p>a</p><p>b</p>', content: '<p>a</p>\n<p>b</p>' },
  { name: 'no content', value: null, content: '' },
])('a form that nobody edited stays clean with $name', async ({ value, content }) => {
  const { readForm } = renderField({ value });
  const editor = await startEditor();
  act(() => {
    editor.dispatch('change');
    editor.dispatch('SetContent');
  });
  expect(editor.getContent()).toBe(content);
  expect(readForm()).toEqual({ value, isDirty: false });
});

test.each(['input', 'change', 'undo', 'redo', 'SetContent'])(
  'the %s event sends the content once',
  async (eventName) => {
    const onChange = vi.fn();
    render(fieldElement(makeProps({ data: makeData(), onChange })));
    const editor = await startEditor();
    edit(editor, '<p>Two</p>', eventName);
    edit(editor, '<p>Two</p>', 'change');
    expect(onChange.mock.calls).toEqual([['<p>Two</p>']]);
  },
);

test.each([
  { name: 'a placeholder', value: '$Foo' },
  { name: 'no content', value: null },
])('an edit that is undone leaves the form clean with $name', async ({ value }) => {
  const { readForm } = renderField({ value });
  const editor = await startEditor();
  const start = editor.getContent();
  edit(editor, '<p>Changed</p>');
  expect(readForm()).toEqual({ value: '<p>Changed</p>', isDirty: true });
  edit(editor, start, 'undo');
  expect(readForm()).toEqual({ value, isDirty: false });
  edit(editor, '<p>Changed</p>', 'redo');
  expect(readForm()).toEqual({ value: '<p>Changed</p>', isDirty: true });
});

test('a space added between two inline elements is an edit', async () => {
  const { readForm } = renderField({ value: '<p><strong>a</strong><em>b</em></p>' });
  const editor = await startEditor();
  edit(editor, '<p><strong>a</strong> <em>b</em></p>');
  expect(readForm()).toEqual({ value: '<p><strong>a</strong> <em>b</em></p>', isDirty: true });
});

test('a reset with an edit open puts the old content back', async () => {
  const { readForm, form } = renderField({ value: '$Foo' });
  const editor = await startEditor();
  edit(editor, '<p>Changed</p>');
  act(() => form().reset({ Content: '$Foo' }));
  expect(editor.setCalls).toEqual(['$Foo']);
  expect(editor.getContent()).toBe('<p>$Foo</p>');
  expect(readForm()).toEqual({ value: '$Foo', isDirty: false });
  edit(editor, '<p>Again</p>');
  expect(readForm()).toEqual({ value: '<p>Again</p>', isDirty: true });
  expect(createdEditors).toHaveLength(1);
});

test('a save that returns cleaned HTML becomes the baseline, twice', async () => {
  const { readForm, form } = renderField({ value: '<p>One</p>' });
  const editor = await startEditor();
  edit(editor, '<p>Two</p><script>x</script>');
  act(() => form().reset({ Content: '<p>Two</p>' }));
  expect(editor.getContent()).toBe('<p>Two</p>');
  expect(readForm().isDirty).toBe(false);
  edit(editor, '<p>Three</p>');
  edit(editor, '<p>Two</p>', 'undo');
  expect(readForm()).toEqual({ value: '<p>Two</p>', isDirty: false });
  edit(editor, '<p>Four</p>');
  act(() => form().reset({ Content: '<p>4</p>' }));
  expect(editor.getContent()).toBe('<p>4</p>');
  expect(readForm()).toEqual({ value: '<p>4</p>', isDirty: false });
});

test('a saved value that differs only in whitespace between tags is not set again', async () => {
  const { readForm, form } = renderField({ value: '<p>a</p>' });
  const editor = await startEditor();
  edit(editor, '<p>a</p>\n<p>b</p>');
  act(() => form().reset({ Content: '<p>a</p><p>b</p>' }));
  expect(editor.setCalls).toEqual([]);
  expect(readForm().isDirty).toBe(false);
  edit(editor, '<p>c</p>');
  expect(readForm().isDirty).toBe(true);
  edit(editor, '<p>a</p>\n<p>b</p>', 'undo');
  expect(editor.setCalls).toEqual([]);
  expect(readForm()).toEqual({ value: '<p>a</p><p>b</p>', isDirty: false });
});

test.each([
  {
    name: 'an edit open keeps the edit',
    typed: '<p>Mine</p>',
    expected: '<p>Mine</p>',
    isDirty: true,
  },
  {
    name: 'no edit takes the server value',
    typed: null,
    expected: '<p>Server</p>',
    isDirty: false,
  },
])('a record read again with $name', async ({ typed, expected, isDirty }) => {
  const { readForm, form, rerenderField } = renderField({ value: '<p>One</p>' });
  const editor = await startEditor();
  if (typed !== null) {
    edit(editor, typed);
  }
  rerenderField({ data: makeData() });
  act(() => form().mergeDefaults({ Content: '<p>Server</p>' }));
  expect(editor.setCalls.length === 0).toBe(typed !== null);
  expect(editor.getContent()).toBe(expected);
  expect(readForm()).toEqual({ value: expected, isDirty });
  expect(createdEditors).toHaveLength(1);
  expect(editor.removed).toBe(false);
});

test('text typed before the load is kept', async () => {
  const { readForm } = renderField({ value: '<p>One</p>' });
  typeInTextarea('typed early');
  expect(getTextarea().value).toBe('typed early');
  expect(readForm().value).toBe('typed early');
  const editor = await startEditor();
  expect(editor.getContent()).toBe('<p>typed early</p>');
  expect(readForm()).toEqual({ value: 'typed early', isDirty: true });
});

test('a value that changes while the editor starts is the one it starts with', async () => {
  const { readForm, form } = renderField({ value: '<p>One</p>' });
  const editor = await openEditor();
  act(() => form().reset({ Content: '<p>Late</p>' }));
  act(() => editor.start());
  expect(editor.getContent()).toBe('<p>Late</p>');
  expect(readForm()).toEqual({ value: '<p>Late</p>', isDirty: false });
  edit(editor, '<p>x</p>');
  edit(editor, '<p>Late</p>', 'undo');
  expect(readForm().isDirty).toBe(false);
});

test('a failed load leaves a usable textarea, and a second field loads', async () => {
  const { readForm } = renderField({ value: '<p>One</p>' });
  expect(screen.queryByRole('alert')).toBeNull();
  await act(() => Promise.resolve(loads[0]?.reject()));
  const alert = await screen.findByRole('alert', {}, { timeout: 100 });
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  expect(alert.textContent).toBe('The editor could not be loaded.');
  typeInTextarea('<p>By hand</p>');
  expect(readForm().value).toBe('<p>By hand</p>');
  render(fieldElement(makeProps({ id: 'Second', name: 'Second', data: makeData() })));
  const editor = await startEditor();
  expect(loads).toHaveLength(2);
  expect(createdEditors).toHaveLength(1);
  expect(editor.options.target).toBe(document.getElementById('Second'));
});

test.each(['resolve', 'reject'] as const)(
  'a load that ends with %s after the unmount starts nothing',
  async (outcome) => {
    const { unmount } = render(fieldElement(makeProps({ data: makeData() })));
    expect(loads).toHaveLength(1);
    unmount();
    await act(() => Promise.resolve(loads[0]?.[outcome]()));
    await settle();
    expect(createdEditors).toHaveLength(0);
    expect(screen.queryByRole('alert')).toBeNull();
  },
);

test.each([
  { name: 'once it runs', isStarted: true },
  { name: 'while it starts', isStarted: false },
])('an unmount removes the editor $name', async ({ isStarted }) => {
  const onChange = vi.fn();
  const { unmount } = render(fieldElement(makeProps({ data: makeData(), onChange })));
  const editor = isStarted ? await startEditor() : await openEditor();
  unmount();
  expect(editor.removed).toBe(true);
  expect(tinymce.get(FIELD_ID)).toBeNull();
  expect(onChange).not.toHaveBeenCalled();
});

test('a field that mounts again starts a new editor with the current value', async () => {
  const { readForm, rerenderField } = renderField({ value: '<p>One</p>' });
  const first = await startEditor();
  edit(first, '<p>Two</p>');
  rerenderField({ isShown: false });
  rerenderField({ isShown: true });
  const second = await startEditor();
  expect(first.removed).toBe(true);
  expect(createdEditors).toHaveLength(2);
  expect(second.options.target).toBe(document.getElementById(FIELD_ID));
  expect(second.getContent()).toBe('<p>Two</p>');
  expect(readForm().value).toBe('<p>Two</p>');
  edit(second, '<p>Three</p>');
  expect(readForm().value).toBe('<p>Three</p>');
});

test('two fields keep their own content', async () => {
  const onChange = vi.fn();
  const onSecondChange = vi.fn();
  const firstView = render(fieldElement(makeProps({ data: makeData(), onChange })));
  const first = await startEditor();
  render(
    fieldElement(
      makeProps({
        id: 'Second',
        name: 'Second',
        data: makeData(),
        value: '<p>Two</p>',
        onChange: onSecondChange,
      }),
    ),
  );
  const second = await startEditor();
  edit(second, '<p>Edited</p>');
  expect(onSecondChange.mock.calls).toEqual([['<p>Edited</p>']]);
  expect(onChange).not.toHaveBeenCalled();
  expect(first.getContent()).toBe('<p>One</p>');
  firstView.unmount();
  expect(first.removed).toBe(true);
  expect(second.removed).toBe(false);
});

test.each<{ name: string; state: Partial<FieldProps>; property: 'readOnly' | 'disabled' }>([
  { name: 'read-only', state: { readOnly: true, disabled: false }, property: 'readOnly' },
  { name: 'disabled', state: { readOnly: false, disabled: true }, property: 'disabled' },
])('a $name field starts a read-only editor', async ({ state, property }) => {
  render(fieldElement(makeProps({ ...state, data: makeData() })));
  expect(getTextarea()[property]).toBe(true);
  const editor = await startEditor();
  expect(editor.options.readonly).toBe(true);
});

test.each([
  { name: 'a textarea config', data: { attributes: { 'data-editor': 'textarea', rows: 20 } } },
  { name: 'no data', data: {} },
])('a field with $name is a textarea and loads nothing', async ({ data }) => {
  const onChange = vi.fn();
  render(fieldElement(makeProps({ data, onChange })));
  typeInTextarea('<p>New</p>');
  await settle();
  expect(loads).toHaveLength(0);
  expect(createdEditors).toHaveLength(0);
  expect(onChange.mock.calls).toEqual([['<p>New</p>']]);
  expect(screen.queryByRole('alert')).toBeNull();
});

test('the error and the description are on the iframe while the editor runs', async () => {
  const props = makeProps({ data: makeData(), message: 'Wrong', describedBy: 'a-message b-hint' });
  const { rerender } = render(fieldElement(props));
  const textarea = getTextarea();
  expect(textarea.getAttribute('aria-invalid')).toBe('true');
  expect(textarea.getAttribute('aria-describedby')).toBe('a-message b-hint');
  await startEditor();
  const iframe = document.getElementById(`${FIELD_ID}_ifr`);
  const readInvalid = () => Array.from(document.querySelectorAll('[aria-invalid="true"]'));
  expect(readInvalid()).toEqual([iframe]);
  expect(iframe?.getAttribute('aria-describedby')).toBe('a-message b-hint');
  rerender(fieldElement({ ...props, message: null, describedBy: undefined }));
  expect(readInvalid()).toEqual([]);
  expect(iframe?.hasAttribute('aria-describedby')).toBe(false);
  rerender(fieldElement(props));
  expect(readInvalid()).toEqual([iframe]);
  expect(iframe?.getAttribute('aria-describedby')).toBe('a-message b-hint');
});

test('a click on the label focuses the editor', async () => {
  renderField();
  const editor = await startEditor();
  editor.focus.mockClear();
  fireEvent.click(screen.getByText('Content'));
  expect(editor.focus).toHaveBeenCalled();
});

test('the editor works inside a dialog', async () => {
  const { readForm, rerenderField } = renderField({ isInModal: true });
  const editor = await startEditor();
  const dialog = screen.getByRole('dialog');
  expect(dialog.contains(document.getElementById(`${FIELD_ID}_ifr`))).toBe(true);
  edit(editor, '<p>In the dialog</p>');
  expect(readForm().value).toBe('<p>In the dialog</p>');
  editor.focus.mockClear();
  fireEvent.click(screen.getByText('Content'));
  expect(editor.focus).toHaveBeenCalled();
  rerenderField({ isInModal: false, isShown: false });
  expect(editor.removed).toBe(true);
});
