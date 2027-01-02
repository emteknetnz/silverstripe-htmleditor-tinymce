/* eslint-disable max-lines -- every case of a module link, which one command runs */
/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { defer } from '../../../../../admin/client/src/containers/AdminShell/tests/recordHarness';
import {
  postsOf,
  readsOf,
  refusal,
} from '../../../../../admin/client/src/containers/AdminShell/tests/recordlessHarness';
import { json } from '../../../../../admin/client/src/esm/tests/shellHarness';
import { CONFIG, settle } from '../../fields/tests/editorFieldHarness';
import { resetTinyMce, type FakeEditor } from '../../fields/tests/tinymceHarness';
import { buildLinkAttributes } from '../links';
import { clickContextButton, readContextButtons, renderContent } from './editLinkHarness';
import { inLink, OLD } from './editLinkCases';
import { caretIn, linksOf, linkTo, URL_A } from './editLinkSetup';
import {
  bodyText,
  chooseFromMenu,
  clickIn,
  getElement,
  EMAIL_ITEM,
  EXTERNAL_ITEM,
  findLoadedDialog,
  selectText,
  stubLinkForms,
  waitForNoDialog,
} from './linkHarness';
import {
  CHAPTER_CLASS,
  CHAPTER_COMPONENT,
  CHAPTER_FORM,
  CHAPTER_HREF,
  CHAPTER_TITLE,
  createDialogUrl,
  findComponentDialog,
  openComponentDialog,
  registerChapterDialog,
  setRegistry,
} from './moduleLinkHarness';
import { ATTRIBUTE_ROWS, OLD_LINK, OLD_VALUES } from './moduleLinkCases';

vi.mock('../loadTinyMce', async () => {
  const { loadTinyMce } = await import('../../fields/tests/tinymceHarness');
  return { loadTinyMce };
});

afterEach(() => {
  cleanup();
  resetTinyMce();
  vi.unstubAllGlobals();
  document.getElementById('ss-boot')?.remove();
});

const UNKNOWN_TYPE = 'The editor does not know the link type "chapter".';
const HREF = CHAPTER_HREF;
const CONTENT = '<p>One Two</p>';
const NEW_TAB = { target: '_blank', rel: 'noopener noreferrer' };
const EMPTY_VALUES = { Link: '', Description: '', Anchor: '', TargetBlank: null };

const queryOf = (url: string | undefined) =>
  Array.from(new URL(url ?? '', 'http://x').searchParams);

const alertText = (dialog: HTMLElement) =>
  within(dialog)
    .queryAllByRole('alert')
    .map((alert) => alert.textContent)
    .join(' ');

const afterClose = async () => {
  await waitForNoDialog();
  await settle();
};

const SELECTIONS = [
  {
    name: 'selected text',
    select: (editor: FakeEditor) => selectText(editor, 'Two'),
    hasText: false,
    text: {},
    linkText: 'Two',
    body: 'One Two',
  },
  {
    name: 'a caret',
    select: (editor: FakeEditor) => caretIn(editor, 'One', 4),
    hasText: true,
    text: { Text: 'Ch 5' },
    linkText: 'Ch 5',
    body: 'One Ch 5Two',
  },
];

const expectOneInsert = (
  editor: FakeEditor,
  onChange: ReturnType<typeof vi.fn>,
  { linkText, body }: { linkText: string; body: string },
) => {
  expect(linksOf(editor)).toEqual([[{ href: HREF, title: 'Docs', ...NEW_TAB }, linkText]]);
  expect(bodyText(editor)).toBe(body);
  expect(onChange.mock.calls.at(-1)).toEqual([editor.getContent()]);
};

const expectOneUndo = (editor: FakeEditor) => {
  act(() => editor.undoManager.undo());
  expect(editor.getContent()).toBe(CONTENT);
};

test.each(ATTRIBUTE_ROWS)(
  'a type that is not in the table builds its link from $name',
  ({ values, rel, extra, title, target, result }) => {
    const attributes: Record<string, string | number> = { href: HREF, ...extra };
    expect(buildLinkAttributes('chapter', values, rel, null, attributes)).toStrictEqual({
      href: HREF,
      title,
      target,
      rel: result,
    });
  },
);

test.each<{ name: string; rest: [] | [Record<string, string>] }>([
  { name: 'empty attributes', rest: [{}] },
  { name: 'an empty href', rest: [{ href: '' }] },
  { name: 'a title only', rest: [{ title: 'Server' }] },
  { name: 'no attributes', rest: [] },
])('a type that is not in the table with $name is an error', ({ rest }) => {
  expect(() => buildLinkAttributes('chapter', { Link: 'x' }, null, null, ...rest)).toThrow(
    'chapter',
  );
});

test('a type of the table ignores the attributes', () => {
  expect(
    buildLinkAttributes(
      'external',
      { Link: 'https://example.com/a', Description: 'Docs' },
      null,
      null,
      { href: HREF, title: 'Server', target: '_blank', rel: 'external' },
    ),
  ).toEqual({ href: 'https://example.com/a', title: 'Docs', target: null, rel: null });
});

test.each(SELECTIONS)("a module's form inserts its link on $name", async (row) => {
  const values = { Link: 'x', Description: 'Docs', Anchor: '', TargetBlank: 1, ...row.text };
  const api = await stubLinkForms({
    form: CHAPTER_FORM.form,
    hasText: row.hasText,
    validation: () => json(200, { values, attributes: { href: HREF } }),
  });
  const { editor, onChange } = await renderContent(CONTENT, [CHAPTER_FORM]);
  row.select(editor);
  chooseFromMenu(editor, CHAPTER_TITLE);
  clickIn(await findLoadedDialog(CHAPTER_TITLE), 'Insert link');
  await afterClose();
  expectOneInsert(editor, onChange, row);
  expect(queryOf(readsOf(api, CHAPTER_FORM.form)[0]?.url)).toEqual(
    row.hasText ? [['context[requireLinkText]', '1']] : [],
  );
  expectOneUndo(editor);
});

test("a module's form changes nothing on a refusal or no href, and the retry inserts", async () => {
  const replies = [
    refusal({ field: 'Link', value: 'Bad chapter' }),
    json(200, { values: EMPTY_VALUES, attributes: {} }),
    json(200, { values: EMPTY_VALUES, attributes: { href: HREF } }),
  ];
  const api = await stubLinkForms({
    form: CHAPTER_FORM.form,
    validation: () => replies.shift() ?? json(500, {}),
  });
  const { editor } = await renderContent(CONTENT, [CHAPTER_FORM]);
  selectText(editor, 'Two');
  chooseFromMenu(editor, CHAPTER_TITLE);
  const dialog = await findLoadedDialog(CHAPTER_TITLE);
  clickIn(dialog, 'Insert link');
  await within(dialog).findByText('Bad chapter', {}, { timeout: 100 });
  expect(editor.getContent()).toBe(CONTENT);
  clickIn(dialog, 'Insert link');
  await waitFor(() => expect(alertText(dialog)).toContain(UNKNOWN_TYPE), { timeout: 100 });
  expect(screen.getByRole('dialog', { name: CHAPTER_TITLE })).toBe(dialog);
  expect(editor.getContent()).toBe(CONTENT);
  clickIn(dialog, 'Insert link');
  await afterClose();
  expect(linksOf(editor)).toEqual([[{ href: HREF }, 'Two']]);
  expect(postsOf(api, CHAPTER_FORM.form)).toHaveLength(3);
});

test("a module's type replaces the link that holds the selection", async () => {
  const api = await stubLinkForms({
    form: CHAPTER_FORM.form,
    validation: () => json(200, { values: EMPTY_VALUES, attributes: { href: HREF } }),
  });
  const { editor } = await renderContent(OLD(URL_A), [CHAPTER_FORM]);
  inLink(editor);
  chooseFromMenu(editor, CHAPTER_TITLE);
  clickIn(await findLoadedDialog(CHAPTER_TITLE), 'Insert link');
  await afterClose();
  expect(queryOf(readsOf(api, CHAPTER_FORM.form)[0]?.url)).toEqual([]);
  expect(linksOf(editor)).toEqual([[{ class: 'x', href: HREF, rel: 'nofollow' }, 'Two']]);
});

test.each([
  {
    name: 'an upload folder',
    option: { upload_folder_id: 3 },
    select: (editor: FakeEditor) => selectText(editor, 'Two'),
    folderId: 3,
    requireLinkText: false,
  },
  {
    name: 'a null upload folder',
    option: { upload_folder_id: null },
    select: (editor: FakeEditor) => selectText(editor, 'Two'),
    folderId: 0,
    requireLinkText: false,
  },
  {
    name: 'no upload folder and a caret',
    option: {},
    select: (editor: FakeEditor) => caretIn(editor, 'One', 4),
    folderId: 0,
    requireLinkText: true,
  },
])(
  'an item with a component opens it with its props, with $name',
  async ({ option, select, folderId, requireLinkText }) => {
    const api = await stubLinkForms();
    const { readProps } = await registerChapterDialog();
    const { editor } = await renderContent(CONTENT, [CHAPTER_COMPONENT], {
      ...CONFIG,
      ...option,
    });
    select(editor);
    const dialog = await openComponentDialog(editor);
    expect(dialog.querySelector('.modal-dialog')?.classList.contains('modal-xl')).toBe(true);
    expect(readProps()).toStrictEqual({
      values: null,
      folderId,
      requireLinkText,
      onInsert: expect.any(Function) as unknown,
      onClose: expect.any(Function) as unknown,
    });
    expect(api.calls).toEqual([]);
  },
);

const EXTERNAL_COMPONENT = {
  name: 'external',
  title: EXTERNAL_ITEM.title,
  component: CHAPTER_CLASS,
};
test.each([
  { name: 'Edit link', content: OLD_LINK, isEdit: true, values: OLD_VALUES },
  { name: 'the menu', content: OLD_LINK, isEdit: false, values: OLD_VALUES },
  {
    name: 'the menu on a link of another type',
    content: linkTo('mailto:ann@example.com'),
    isEdit: false,
    values: null,
  },
])(
  'a component gets the values of its own type from $name',
  async ({ content, isEdit, values }) => {
    await stubLinkForms();
    const { readProps } = await registerChapterDialog(
      { href: HREF },
      { Link: 'https://example.com/b', Anchor: '', Description: '', TargetBlank: false },
    );
    const { editor } = await renderContent(content, [EXTERNAL_COMPONENT, EMAIL_ITEM]);
    inLink(editor);
    if (isEdit) {
      clickContextButton(editor, 'Edit link');
    } else {
      chooseFromMenu(editor, EXTERNAL_COMPONENT.title);
    }
    const dialog = await findComponentDialog(EXTERNAL_COMPONENT.title);
    expect(readProps().values).toStrictEqual(values);
    expect(readProps().requireLinkText).toBe(false);
    clickIn(dialog, 'Insert chapter');
    await afterClose();
    expect(linksOf(editor)).toEqual([[{ href: 'https://example.com/b' }, 'Two']]);
  },
);

test.each(SELECTIONS)('a component inserts its link on $name', async (row) => {
  await stubLinkForms();
  await registerChapterDialog(
    { href: HREF },
    { Description: 'Docs', TargetBlank: true, ...row.text },
  );
  const { editor, onChange } = await renderContent(CONTENT, [CHAPTER_COMPONENT]);
  row.select(editor);
  clickIn(await openComponentDialog(editor), 'Insert chapter');
  await afterClose();
  expectOneInsert(editor, onChange, row);
  expect(document.activeElement).toBe(editor.iframeElement);
  expectOneUndo(editor);
});

test.each([
  { name: 'inserts on a retry', isRetry: true },
  { name: 'closes when given up', isRetry: false },
])('a component that gives no href keeps its state and $name', async ({ isRetry }) => {
  await stubLinkForms();
  const { insertion } = await registerChapterDialog({});
  const { editor } = await renderContent(CONTENT, [CHAPTER_COMPONENT]);
  selectText(editor, 'Two');
  const dialog = await openComponentDialog(editor);
  const input = within(dialog).getByRole<HTMLInputElement>('textbox', { name: 'Chapter' });
  fireEvent.change(input, { target: { value: 'Five' } });
  clickIn(dialog, 'Insert chapter');
  await settle();
  expect(screen.getByRole('dialog', { name: CHAPTER_TITLE })).toBe(dialog);
  expect(alertText(dialog)).toContain(UNKNOWN_TYPE);
  expect(input.value).toBe('Five');
  expect(editor.getContent()).toBe(CONTENT);
  if (isRetry) {
    insertion.attributes = { href: HREF };
    clickIn(dialog, 'Insert chapter');
    await afterClose();
    expect(linksOf(editor)).toEqual([[{ href: HREF }, 'Two']]);
  } else {
    clickIn(dialog, 'Give up');
    await afterClose();
    expect(editor.getContent()).toBe(CONTENT);
  }
});

test('an answer of a form after the editor is gone closes the dialog only', async () => {
  const deferred = defer();
  const api = await stubLinkForms({ form: CHAPTER_FORM.form, validation: () => deferred.pending });
  const { editor, onChange } = await renderContent(CONTENT, [CHAPTER_FORM]);
  selectText(editor, 'Two');
  chooseFromMenu(editor, CHAPTER_TITLE);
  clickIn(await findLoadedDialog(CHAPTER_TITLE), 'Insert link');
  await waitFor(() => expect(postsOf(api, CHAPTER_FORM.form)).toHaveLength(1), { timeout: 100 });
  act(() => editor.remove());
  await act(() =>
    Promise.resolve(deferred.release(json(200, { values: {}, attributes: { href: HREF } }))),
  );
  await afterClose();
  expect(onChange).not.toHaveBeenCalled();
  expect(editor.getContent()).toBe(CONTENT);
});

test('an insert of a component after the editor is gone closes the dialog only', async () => {
  await stubLinkForms();
  await registerChapterDialog();
  const { editor, onChange } = await renderContent(CONTENT, [CHAPTER_COMPONENT]);
  selectText(editor, 'Two');
  const dialog = await openComponentDialog(editor);
  act(() => editor.remove());
  clickIn(dialog, 'Insert chapter');
  await afterClose();
  expect(onChange).not.toHaveBeenCalled();
  expect(editor.getContent()).toBe(CONTENT);
});

test('an insert that comes after the dialog closed changes nothing', async () => {
  await stubLinkForms();
  const { readProps } = await registerChapterDialog();
  const { editor, onChange } = await renderContent(CONTENT, [CHAPTER_COMPONENT]);
  selectText(editor, 'Two');
  const levels = editor.levelCount;
  const dialog = await openComponentDialog(editor);
  const { onInsert, onClose } = readProps();
  clickIn(dialog, 'Give up');
  await afterClose();
  act(() => {
    onInsert({}, { href: HREF });
    onClose();
  });
  await settle();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(editor.getContent()).toBe(CONTENT);
  expect(onChange).not.toHaveBeenCalled();
  expect(editor.levelCount).toBe(levels);
});

const ALL_TITLES = ['Page on this site', EXTERNAL_ITEM.title, EMAIL_ITEM.title];
const FORM_TITLES = [EXTERNAL_ITEM.title, EMAIL_ITEM.title];
const PAGE_COMPONENT = {
  name: 'internal',
  title: 'Page on this site',
  component: CHAPTER_CLASS,
};

test.each([
  {
    name: 'known to the registry',
    registered: CHAPTER_CLASS,
    titles: ALL_TITLES,
    buttons: ['Edit link', 'Remove link'],
  },
  {
    name: 'not in the registry',
    registered: 'App\\Links\\Other',
    titles: FORM_TITLES,
    buttons: ['Remove link'],
  },
  { name: 'read with no boot', registered: null, titles: FORM_TITLES, buttons: ['Remove link'] },
])('a component $name decides its menu entry', async ({ registered, titles, buttons }) => {
  if (registered !== null) {
    setRegistry({ [registered]: createDialogUrl() });
  }
  const { editor } = await renderContent(linkTo('[sitetree_link,id=5]'), [
    PAGE_COMPONENT,
    EXTERNAL_ITEM,
    EMAIL_ITEM,
  ]);
  inLink(editor);
  const { buttons: toolbarButtons, menuItems } = editor.ui.registry.getAll();
  const fetched: string[] = [];
  toolbarButtons.sslink?.fetch?.((items) => fetched.push(...items.map((item) => item.text ?? '')));
  expect(fetched).toEqual(titles);
  expect(menuItems.sslink?.getSubmenuItems?.().map((item) => item.text)).toEqual(titles);
  expect(readContextButtons(editor).map((button) => button.text)).toEqual(buttons);
});

test('a link at a selected embed asks for its text and goes after the embed', async () => {
  await stubLinkForms();
  const { readProps } = await registerChapterDialog({ href: CHAPTER_HREF }, { Text: 'linked' });
  const embed = '[embed url="U" thumbnail="P" caption="C"]U[/embed]';
  const { editor } = await renderContent(embed, [CHAPTER_COMPONENT]);
  editor.selection.select(getElement(editor, 'img.placeholder'));
  const dialog = await openComponentDialog(editor);
  expect(readProps().requireLinkText).toBe(true);
  clickIn(dialog, 'Insert chapter');
  await waitForNoDialog();
  await settle();
  expect(editor.getContent()).toContain(embed);
  expect(linksOf(editor).map(([, text]) => text)).toEqual(['linked']);
});
