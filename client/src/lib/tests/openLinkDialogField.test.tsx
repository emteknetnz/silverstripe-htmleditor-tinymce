import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { valid } from '../../../../../admin/client/src/containers/AdminShell/tests/recordlessHarness';
import {
  CONFIG,
  fieldElement,
  makeData,
  makeProps,
  renderField,
  settle,
  startEditor,
} from '../../fields/tests/editorFieldHarness';
import { resetTinyMce, type FakeEditor } from '../../fields/tests/tinymceHarness';
import {
  chooseFromMenu,
  clickIn,
  EXTERNAL_ITEM,
  findLoadedDialog,
  getTextNode,
  ITEMS,
  putCaret,
  readLinks,
  renderShell,
  selectText,
  stubLinkForms,
  waitForNoDialog,
} from './linkHarness';

vi.mock('../loadTinyMce', async () => {
  const { loadTinyMce } = await import('../../fields/tests/tinymceHarness');
  return { loadTinyMce };
});

afterEach(() => {
  cleanup();
  resetTinyMce();
  vi.unstubAllGlobals();
});

const EXTERNAL_VALUES = {
  Link: 'https://example.com/a',
  Description: '',
  Anchor: '',
  TargetBlank: null,
};

test.each([
  { name: 'selected text', hasText: false },
  { name: 'a caret and a link text', hasText: true },
])('one undo removes a link inserted with $name and leaves the form clean', async ({ hasText }) => {
  await stubLinkForms({
    form: EXTERNAL_ITEM.form,
    hasText,
    validation: valid({ ...EXTERNAL_VALUES, ...(hasText ? { Text: 'Docs' } : {}) }),
  });
  renderShell();
  const { readForm } = renderField({ value: '<p>One Two</p>', data: makeData(CONFIG, ITEMS) });
  const editor = await startEditor();
  if (hasText) {
    putCaret(editor, getTextNode(editor, 'One'), 4);
  } else {
    selectText(editor, 'Two');
  }
  chooseFromMenu(editor, EXTERNAL_ITEM.title);
  clickIn(await findLoadedDialog(EXTERNAL_ITEM.title), 'Insert link');
  await waitForNoDialog();
  await settle();
  const hrefs = readLinks(String(readForm().value)).map((link) => link.attributes.href);
  expect(hrefs).toEqual(['https://example.com/a']);
  expect(readForm().isDirty).toBe(true);
  act(() => editor.undoManager.undo());
  expect(editor.getContent()).toBe('<p>One Two</p>');
  expect(readForm()).toEqual({ value: '<p>One Two</p>', isDirty: false });
});

test.each(['Insert link', 'Cancel'])(
  'an editor removed while its dialog is open gets nothing after %s',
  async (action) => {
    await stubLinkForms({ form: EXTERNAL_ITEM.form, validation: valid(EXTERNAL_VALUES) });
    renderShell();
    const { readForm, rerenderField } = renderField({
      value: '<p>One Two</p>',
      data: makeData(CONFIG, ITEMS),
    });
    const editor = await startEditor();
    selectText(editor, 'Two');
    chooseFromMenu(editor, EXTERNAL_ITEM.title);
    const dialog = await findLoadedDialog(EXTERNAL_ITEM.title);
    rerenderField({ isShown: false });
    expect(editor.removed).toBe(true);
    clickIn(dialog, action);
    await waitForNoDialog();
    await settle();
    expect(readForm()).toEqual({ value: '<p>One Two</p>', isDirty: false });
  },
);

test('with two editors the link goes to the one whose menu was used', async () => {
  await stubLinkForms({ form: EXTERNAL_ITEM.form, validation: valid(EXTERNAL_VALUES) });
  renderShell();
  const onChangeA = vi.fn();
  const onChangeB = vi.fn();
  const renderNamed = async (name: string, value: string, onChange: () => void) => {
    render(
      fieldElement(makeProps({ id: name, name, value, onChange, data: makeData(CONFIG, ITEMS) })),
    );
    return startEditor();
  };
  const a = await renderNamed('A', '<p>One Two</p>', onChangeA);
  const b = await renderNamed('B', '<p>Three Four</p>', onChangeB);
  selectText(a, 'Two');
  selectText(b, 'Four');
  const insertFrom = async (fake: FakeEditor) => {
    chooseFromMenu(fake, EXTERNAL_ITEM.title);
    clickIn(await findLoadedDialog(EXTERNAL_ITEM.title), 'Insert link');
    await waitForNoDialog();
    await settle();
  };
  const texts = (fake: FakeEditor) => readLinks(fake.getContent()).map((link) => link.text);
  await insertFrom(a);
  expect(texts(a)).toEqual(['Two']);
  expect(b.getContent()).toBe('<p>Three Four</p>');
  expect(onChangeB).not.toHaveBeenCalled();
  expect(onChangeA.mock.calls.at(-1)).toEqual([a.getContent()]);
  await insertFrom(b);
  expect(texts(b)).toEqual(['Four']);
  expect(texts(a)).toEqual(['Two']);
  expect(onChangeB.mock.calls.at(-1)).toEqual([b.getContent()]);
});
