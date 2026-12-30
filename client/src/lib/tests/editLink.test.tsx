/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { defer } from '../../../../../admin/client/src/containers/AdminShell/tests/recordHarness';
import {
  refusal,
  valid,
  VALIDATE,
} from '../../../../../admin/client/src/containers/AdminShell/tests/recordlessHarness';
import {
  CONFIG,
  makeData,
  renderField,
  settle,
  startEditor,
} from '../../fields/tests/editorFieldHarness';
import { resetTinyMce, type FakeEditor } from '../../fields/tests/tinymceHarness';
import {
  inLink,
  INSIDE_ROWS,
  OLD,
  OTHER_TYPE_ROWS,
  PAGE_QUERY,
  REMOVE_ROWS,
  TOOLBAR_ROWS,
  TYPE_ROWS,
} from './editLinkCases';
import {
  ALL_ITEMS,
  clickContextButton,
  getInput,
  getNewTab,
  openEdit,
  readContextButtons,
  readInputs,
  renderContent,
  submitDialog,
} from './editLinkHarness';
import {
  LINKED,
  URL_A,
  URL_B,
  URL_Z,
  caretIn,
  external,
  linksOf,
  postedBodies,
  startWithToolbar,
  stubExternal,
  stubFor,
} from './editLinkSetup';
import {
  bodyText,
  chooseFromMenu,
  clickIn,
  EMAIL_ITEM,
  EXTERNAL_ITEM,
  getElement,
  readLinks,
  renderShell,
  selectText,
  stubLinkForms,
  waitForNoDialog,
} from './linkHarness';
import {
  ANCHOR_ITEM,
  getUnsaved,
  INTERNAL_ITEM,
  openDialog,
  readQueries,
  stubPageForm,
} from './pageLinkHarness';

vi.mock('../loadTinyMce', async () => {
  const { loadTinyMce } = await import('../../fields/tests/tinymceHarness');
  return { loadTinyMce };
});

afterEach(() => {
  cleanup();
  resetTinyMce();
  vi.unstubAllGlobals();
});

test.each(TYPE_ROWS)('the $name link is read into its form and changed', async (row) => {
  const api = await stubFor(row.item, row.answer);
  const { editor, onChange } = await renderContent(`<p>One <a ${row.before}>Two</a> Three</p>`);
  caretIn(editor, 'Two');
  const dialog = await openEdit(editor, row.item.title);
  await waitFor(() => expect(readInputs(dialog, Object.keys(row.fields))).toEqual(row.fields));
  if (row.picker !== null) {
    expect(within(dialog).getByText(row.picker)).toBeTruthy();
  }
  if (row.isTicked !== null) {
    expect(getNewTab(dialog).checked).toBe(row.isTicked);
  }
  expect(within(dialog).queryByRole('textbox', { name: 'Link text' })).toBeNull();
  const [field = '', value = ''] = row.change;
  fireEvent.change(getInput(dialog, field), { target: { value } });
  await submitDialog(dialog);
  expect(postedBodies(api, row.item.form)).toEqual([row.sent]);
  expect(readQueries(api, row.item.form)).toEqual([row.query, row.query]);
  expect(linksOf(editor)).toEqual([[row.after, 'Two']]);
  expect(bodyText(editor)).toBe('One Two Three');
  expect(onChange.mock.calls.at(-1)).toEqual([editor.getContent()]);
  expect(document.activeElement).toBe(editor.iframeElement);
});

test('an emptied description and an unticked target leave the link, and the rest stays', async () => {
  await stubExternal(external({ Link: URL_A, Description: null }));
  const { editor } = await renderContent(
    `<p><a id="x" class="ss-broken" href="${URL_A}" title="Old" target="_blank" rel="nofollow noopener noreferrer">Two</a></p>`,
  );
  caretIn(editor, 'Two');
  const dialog = await openEdit(editor, EXTERNAL_ITEM.title);
  fireEvent.change(getInput(dialog, 'Link description'), { target: { value: '' } });
  expect(getNewTab(dialog).checked).toBe(true);
  fireEvent.click(getNewTab(dialog));
  await submitDialog(dialog);
  expect(linksOf(editor)).toEqual([
    [{ id: 'x', class: 'ss-broken', href: URL_A, rel: 'nofollow' }, 'Two'],
  ]);
});

test.each(INSIDE_ROWS)(
  'the whole link is edited from $name',
  async ({ content, select, caret }) => {
    const api = await stubExternal(external());
    const { editor } = await renderContent(content);
    const inner = getElement(editor, 'a').innerHTML;
    select(editor);
    const selected = editor.selection.getContent();
    await submitDialog(await openEdit(editor, EXTERNAL_ITEM.title));
    expect(readLinks(editor.getContent()).map((link) => link.attributes)).toEqual([
      { href: URL_B },
    ]);
    expect(getElement(editor, 'a').innerHTML).toBe(inner);
    expect(readQueries(api, EXTERNAL_ITEM.form)).toEqual([[], []]);
    expect(editor.selection.getContent()).toBe(selected);
    if (caret) {
      const range = editor.selection.getRng();
      expect([range.startContainer.textContent, range.startOffset]).toEqual(caret);
    }
  },
);

test('a refused change leaves the link, and the good one after it is taken', async () => {
  let count = 0;
  const accepted = valid({ Link: 'bob@example.com', Subject: '', Description: 'Old' });
  const api = await stubLinkForms({
    form: EMAIL_ITEM.form,
    validation: () =>
      count++ === 0 ? refusal({ field: 'Link', value: 'Invalid email address' }) : accepted(),
  });
  const content = '<p>One <a href="mailto:ann@example.com" title="Old">Two</a></p>';
  const { editor } = await renderContent(content);
  caretIn(editor, 'Two');
  const dialog = await openEdit(editor, EMAIL_ITEM.title);
  const address = getInput(dialog, 'Email address');
  fireEvent.change(address, { target: { value: 'bob' } });
  clickIn(dialog, 'Update link');
  await waitFor(() => expect(address.getAttribute('aria-invalid')).toBe('true'), { timeout: 100 });
  expect(within(dialog).getByText('Invalid email address')).toBeTruthy();
  expect(address.value).toBe('bob');
  expect(getInput(dialog, 'Link description').value).toBe('Old');
  expect(editor.getContent()).toBe(content);
  fireEvent.change(address, { target: { value: 'bob@example.com' } });
  await submitDialog(dialog);
  expect(linksOf(editor)).toEqual([[{ href: 'mailto:bob@example.com', title: 'Old' }, 'Two']]);
  expect(api.callsTo('POST', VALIDATE(EMAIL_ITEM.form))).toHaveLength(2);
});

test.each([
  { name: 'at once', isPending: false },
  { name: 'while the check runs', isPending: true },
])('a cancel $name changes nothing', async ({ isPending }) => {
  const pending = defer();
  const api = await stubLinkForms({
    form: EXTERNAL_ITEM.form,
    validation: () => pending.pending,
  });
  renderShell();
  const { readForm } = renderField({ value: LINKED, data: makeData(CONFIG, ALL_ITEMS) });
  const editor = await startEditor();
  selectText(editor, 'wo');
  const content = editor.getContent();
  const levels = editor.levelCount;
  const dialog = await openEdit(editor, EXTERNAL_ITEM.title);
  fireEvent.change(getInput(dialog, 'URL'), { target: { value: URL_B } });
  if (isPending) {
    clickIn(dialog, 'Update link');
    await settle();
    expect(api.callsTo('POST', VALIDATE(EXTERNAL_ITEM.form))).toHaveLength(1);
  }
  clickIn(dialog, 'Cancel');
  await waitForNoDialog();
  pending.release(await valid(external())());
  await settle();
  expect(editor.getContent()).toBe(content);
  expect(readForm()).toEqual({ value: LINKED, isDirty: false });
  expect(editor.levelCount).toBe(levels);
  expect(editor.selection.getContent({ format: 'text' })).toBe('wo');
  expect(document.activeElement).toBe(editor.iframeElement);
});

test('a second edit of the same link starts from the first one', async () => {
  await stubExternal(external({ Description: 'B' }), external({ Link: 'https://example.com/c' }));
  const { editor } = await renderContent(LINKED);
  caretIn(editor, 'Two');
  await submitDialog(await openEdit(editor, EXTERNAL_ITEM.title));
  const second = await openEdit(editor, EXTERNAL_ITEM.title);
  expect(readInputs(second, ['URL', 'Link description'])).toEqual({
    URL: URL_B,
    'Link description': 'B',
  });
  await submitDialog(second);
  expect(linksOf(editor)).toEqual([[{ href: 'https://example.com/c' }, 'Two']]);
});

test('an edit is one step of undo and leaves the form clean after it', async () => {
  await stubExternal(external({ Description: 'B', TargetBlank: 1 }));
  renderShell();
  const { readForm } = renderField({ value: LINKED, data: makeData(CONFIG, ALL_ITEMS) });
  const editor = await startEditor();
  caretIn(editor, 'Two');
  const levels = editor.levelCount;
  await submitDialog(await openEdit(editor, EXTERNAL_ITEM.title));
  expect(readForm().isDirty).toBe(true);
  expect(editor.levelCount).toBe(levels + 1);
  act(() => editor.undoManager.undo());
  expect(editor.getContent()).toBe(LINKED);
  expect(readForm()).toEqual({ value: LINKED, isDirty: false });
});

test('a link to a deleted page opens and can be refused or given up', async () => {
  const api = await stubPageForm(INTERNAL_ITEM, () =>
    refusal({ field: 'PageID', value: 'Select a page' }),
  );
  const content = '<p><a href="[sitetree_link,id=9999]" class="ss-broken">Gone</a></p>';
  const { editor } = await renderContent(content);
  caretIn(editor, 'Gone');
  const dialog = await openEdit(editor, INTERNAL_ITEM.title);
  expect(within(dialog).getByText('#9999')).toBeTruthy();
  const picker = within(dialog).getByRole('button', { name: 'Choose: Select a page' });
  clickIn(dialog, 'Update link');
  await waitFor(() => expect(picker.getAttribute('aria-invalid')).toBe('true'), { timeout: 100 });
  const query = [['context[itemID]', '9999']];
  expect(readQueries(api, INTERNAL_ITEM.form)).toEqual([query, query]);
  expect(postedBodies(api, INTERNAL_ITEM.form)).toEqual([
    expect.objectContaining({ PageID: 9999 }),
  ]);
  clickIn(dialog, 'Cancel');
  await waitForNoDialog();
  await settle();
  expect(editor.getContent()).toBe(content);
});

test.each(TOOLBAR_ROWS)(
  'the context toolbar fits $name',
  async ({ content, items, select, texts }) => {
    const { editor } = await renderContent(content, items);
    select(editor);
    expect(readContextButtons(editor).map((spec) => spec.text)).toEqual(texts);
  },
);

test.each(OTHER_TYPE_ROWS)(
  '$name starts empty',
  async ({ href, item, fields, answer, query, after }) => {
    const api = await stubFor(item, answer);
    const { editor } = await renderContent(OLD(href));
    caretIn(editor, 'Two');
    const dialog = await openDialog(editor, item.title);
    expect(readInputs(dialog, Object.keys(fields))).toEqual(fields);
    expect(within(dialog).queryByText('#5')).toBeNull();
    expect(within(dialog).queryByRole('textbox', { name: 'Link text' })).toBeNull();
    await submitDialog(dialog, 'Insert link');
    expect(readQueries(api, item.form)).toEqual([query, query]);
    expect(linksOf(editor)).toEqual([[after, 'Two']]);
    expect(bodyText(editor)).toBe('One Two Three');
  },
);

test.each([
  { name: 'a caret', select: inLink },
  { name: 'a part of the text', select: (fake: FakeEditor) => selectText(fake, 'wo') },
])("the link's own type chosen in the menu fills in its values, with $name", async ({ select }) => {
  const api = await stubExternal(external({ Description: 'Old' }));
  const { editor } = await renderContent(`<p>One <a href="${URL_A}" title="Old">Two</a></p>`);
  select(editor);
  chooseFromMenu(editor, EXTERNAL_ITEM.title);
  await act(() => new Promise<void>((done) => setTimeout(done, 20)));
  const dialog = await screen.findByRole('dialog', { name: EXTERNAL_ITEM.title });
  await within(dialog).findByRole('button', { name: 'Insert link' }, { timeout: 100 });
  expect(readInputs(dialog, ['URL', 'Link description'])).toEqual({
    URL: URL_A,
    'Link description': 'Old',
  });
  await submitDialog(dialog, 'Insert link');
  expect(readQueries(api, EXTERNAL_ITEM.form)).toEqual([[], []]);
  expect(linksOf(editor)).toEqual([[{ href: URL_B, title: 'Old' }, 'Two']]);
});

test.each(REMOVE_ROWS)(
  'Remove link takes the whole link away from $name',
  async ({ content, select }) => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    renderShell();
    const { readForm } = renderField({ value: content, data: makeData(CONFIG, ALL_ITEMS) });
    const editor = await startEditor();
    select(editor);
    const levels = editor.levelCount;
    clickContextButton(editor, 'Remove link');
    await settle();
    const unlinked = content.replace(/<a [^>]*>|<\/a>/g, '');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(editor.getContent()).toBe(unlinked);
    expect(readForm()).toEqual({ value: unlinked, isDirty: true });
    expect(editor.levelCount).toBe(levels + 1);
    expect(document.activeElement).toBe(editor.iframeElement);
    act(() => editor.undoManager.undo());
    expect(editor.getContent()).toBe(content);
    expect(readForm()).toEqual({ value: content, isDirty: false });
  },
);

test("the anchor dialog of a link offers the open page's unsaved anchors", async () => {
  const api = await stubPageForm(ANCHOR_ITEM, valid({}));
  const { editor } = await renderContent(
    '<h2 id="intro">One</h2><p><a href="[sitetree_link,id=5]#team">Two</a></p>',
  );
  caretIn(editor, 'Two');
  const dialog = await openEdit(editor, ANCHOR_ITEM.title);
  expect(readQueries(api, ANCHOR_ITEM.form)).toEqual([PAGE_QUERY]);
  const unsaved: unknown = JSON.parse(getUnsaved(dialog).textContent ?? 'null');
  expect(unsaved).toEqual({ pageId: 6, anchors: ['intro'] });
});

test('the edit goes to the link that the dialog was opened for', async () => {
  await stubExternal(external());
  const { editor } = await renderContent(
    `<p><a href="${URL_A}">One</a> <a href="${URL_Z}">Two</a></p>`,
  );
  caretIn(editor, 'One');
  const dialog = await openEdit(editor, EXTERNAL_ITEM.title);
  caretIn(editor, 'Two');
  await submitDialog(dialog);
  const hrefs = readLinks(editor.getContent()).map((link) => link.attributes.href);
  expect(hrefs).toEqual([URL_B, URL_Z]);
});

const REPLACED = `<p><a href="${URL_Z}">New</a></p>`;

test.each([
  { name: 'the content was replaced', isRemoved: false },
  { name: 'the editor was removed', isRemoved: true },
])('when $name while the dialog is open, nothing is edited', async ({ isRemoved }) => {
  await stubExternal(external());
  renderShell();
  const { readForm, rerenderField } = renderField({
    value: LINKED,
    data: makeData(CONFIG, ALL_ITEMS),
  });
  const editor = await startEditor();
  caretIn(editor, 'Two');
  const before = readForm();
  const dialog = await openEdit(editor, EXTERNAL_ITEM.title);
  if (isRemoved) {
    rerenderField({ isShown: false });
  } else {
    act(() => {
      editor.setContent(REPLACED);
    });
  }
  await submitDialog(dialog);
  if (isRemoved) {
    expect(readForm()).toEqual(before);
  } else {
    expect(editor.getContent()).toBe(REPLACED);
  }
});

test('Meta+K clicks the link button of its own editor', async () => {
  const a = await startWithToolbar('A');
  const b = await startWithToolbar('B');
  const shortcut = b.editor.shortcuts.get('meta+k');
  if (typeof shortcut !== 'function') {
    throw new Error('The editor has no meta+k shortcut');
  }
  const press = () => act(() => void Reflect.apply(shortcut, undefined, []));
  const countClicks = () => [...a.clicks, ...b.clicks].map((spy) => spy.mock.calls.length);
  press();
  expect(countClicks()).toEqual([0, 0, 0, 1]);
  b.buttons[1]?.remove();
  press();
  expect(countClicks()).toEqual([0, 0, 0, 1]);
});
