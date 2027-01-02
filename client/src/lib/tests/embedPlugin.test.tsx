/* eslint-disable max-lines -- every case of the embed plugin, which one command runs */
/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { CONFIG, settle } from '../../fields/tests/editorFieldHarness';
import { resetTinyMce, type FakeEditor } from '../../fields/tests/tinymceHarness';
import { readContextButtons } from './editLinkHarness';
import {
  ATTRS,
  ATTRS_B,
  addEmbedField,
  clickEmbed,
  CODE,
  CODE_B,
  EDIT_TITLE,
  EMBED,
  EMPTY,
  expectHtml,
  NEW_TITLE,
  openEditEmbed,
  openNewEmbed,
  renderEmbed,
  selectEmbed,
  URL,
  VALUES,
} from './embedHarness';
import {
  clickIn,
  getBody,
  getElement,
  getTextNode,
  putCaret,
  renderShell,
  selectText,
  waitForNoDialog,
} from './linkHarness';
import {
  clickPictureButton,
  countIn,
  expectFocusInEditor,
  expectNoDialog,
  expectOneStep,
  expectSent,
  insertAndClose,
  readTexts,
  renderMedia,
  snapshot,
  stored,
  WRAPPED,
} from './mediaHarness';
import {
  CHAPTER_CLASS,
  findComponentDialog,
  registerChapterDialog,
  setRegistry,
} from './moduleLinkHarness';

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

const caretInCaption = (editor: FakeEditor) => {
  const text = getElement(editor, 'p.caption').firstChild;
  if (!text) {
    throw new Error('The caption has no text');
  }
  putCaret(editor, text, 1);
};

const SELECTIONS = [
  { name: 'the div selected', select: selectEmbed },
  {
    name: 'the placeholder selected',
    select: (editor: FakeEditor) => {
      editor.selection.select(getElement(editor, 'img.placeholder'));
    },
  },
  { name: 'a caret in the caption', select: caretInCaption },
];

const removePlaceholder = (editor: FakeEditor) => {
  getElement(editor, 'img.placeholder').remove();
  editor.undoManager.clear();
};

test('an editor with an embed dialog has a button, a menu item and a toolbar at an embed', async () => {
  await registerChapterDialog();
  const { editor } = await renderEmbed(`<p>One</p>${CODE}`);
  const { buttons, menuItems } = editor.ui.registry.getAll();
  expect(buttons.ssembed).toMatchObject({ icon: 'embed', tooltip: 'Insert media via URL' });
  expect(menuItems.ssembed).toMatchObject({ icon: 'embed', text: 'Media' });
  SELECTIONS.forEach(({ select }) => {
    select(editor);
    expect(readTexts(editor)).toEqual(['Edit media', 'Delete media']);
  });
  putCaret(editor, getTextNode(editor, 'One'), 1);
  expect(readContextButtons(editor)).toEqual([]);
});

test.each([
  { name: 'no insertDialogs', insertDialogs: null, isUnknown: false },
  { name: 'an empty insertDialogs', insertDialogs: {}, isUnknown: false },
  { name: 'an embed that is no text', insertDialogs: { embed: 5 }, isUnknown: false },
  { name: 'a media dialog alone', insertDialogs: { media: CHAPTER_CLASS }, isUnknown: false },
  {
    name: 'a component that the registry does not know',
    insertDialogs: { embed: CHAPTER_CLASS },
    isUnknown: true,
  },
])('with $name the editor has nothing of the embed', async ({ insertDialogs, isUnknown }) => {
  if (isUnknown) {
    setRegistry({});
  } else {
    await registerChapterDialog();
  }
  const { editor } = await renderMedia(`<p>One</p>${CODE}`, { insertDialogs });
  const native = vi.fn();
  editor.addCommand('mceMedia', native);
  const { buttons, menuItems } = editor.ui.registry.getAll();
  expect(buttons.ssembed).toBeUndefined();
  expect(menuItems.ssembed).toBeUndefined();
  selectEmbed(editor);
  expect(readContextButtons(editor)).toEqual([]);
  expect(countIn(editor, EMBED)).toBe(1);
  act(() => {
    editor.execCommand('mceMedia');
  });
  await settle();
  expect(native).toHaveBeenCalledTimes(1);
  expectNoDialog();
});

test('the embed dialog works without the media dialog', async () => {
  await registerChapterDialog();
  const { editor } = await renderEmbed('<p>One</p>');
  const { buttons } = editor.ui.registry.getAll();
  expect(buttons.ssembed).toBeDefined();
  expect(buttons.ssmedia).toBeUndefined();
});

test.each([
  { name: 'the button', open: clickEmbed },
  {
    name: 'the menu item',
    open: (editor: FakeEditor) => {
      const item = editor.ui.registry.getAll().menuItems.ssembed;
      expect(item, 'The editor has no ssembed menu item').toBeDefined();
      act(() => item?.onAction?.());
    },
  },
  {
    name: 'the command mceMedia',
    open: (editor: FakeEditor) => {
      act(() => {
        editor.execCommand('mceMedia');
      });
    },
  },
])('$name opens the dialog for a new embed', async ({ open }) => {
  const { readProps } = await registerChapterDialog();
  const { editor } = await renderEmbed('<p>One Two Three</p>', {
    config: { ...CONFIG, upload_folder_id: 7 },
  });
  const native = vi.fn();
  editor.addCommand('mceMedia', native);
  selectText(editor, 'Two');
  open(editor);
  expect(native).not.toHaveBeenCalled();
  await findComponentDialog(NEW_TITLE);
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  expect(document.querySelector('.modal-dialog')?.classList.contains('modal-lg')).toBe(true);
  expect(readProps().values).toBeNull();
  expect(readProps().folderId).toBe(7);
  expect(readProps().requireLinkText).toBe(false);
});

const selectTwo = (editor: FakeEditor) => selectText(editor, 'Two');

test.each([
  {
    name: 'in the middle of a paragraph',
    content: '<p>One Two Three</p>',
    select: selectTwo,
    isMoved: true,
    expected: `<p>One </p>${CODE}<p> Three</p>`,
  },
  {
    name: 'in the place of a whole paragraph',
    content: '<p>Two</p>',
    select: selectTwo,
    isMoved: false,
    expected: `${CODE}${EMPTY}`,
  },
  {
    name: 'at the end of the content',
    content: '<p>One</p>',
    select: (editor: FakeEditor) => putCaret(editor, getTextNode(editor, 'One'), 3),
    isMoved: false,
    expected: `<p>One</p>${CODE}${EMPTY}`,
  },
  {
    name: 'before a heading',
    content: '<p>Two</p><h2>Next</h2>',
    select: selectTwo,
    isMoved: false,
    expected: `${CODE}<h2>Next</h2>`,
  },
  {
    name: 'before another embed',
    content: `<p>Two</p>${CODE_B}`,
    select: selectTwo,
    isMoved: false,
    expected: `${CODE}${EMPTY}${CODE_B}`,
  },
])('an insert takes the place of the selection, $name', async (row) => {
  await registerChapterDialog(ATTRS, VALUES);
  const { editor, onChange } = await renderEmbed(row.content);
  row.select(editor);
  const before = snapshot(editor);
  const dialog = await openNewEmbed(editor);
  if (row.isMoved) {
    putCaret(editor, getElement(editor, 'p'), 0);
  }
  await insertAndClose(dialog);
  expectHtml(stored(editor), row.expected);
  expectSent(editor, onChange);
  expectFocusInEditor(editor);
  const embed = getElement(editor, `div[data-url="${URL}"]`);
  expect(embed.parentElement?.closest('p')).toBeNull();
  const next = embed.nextElementSibling;
  expect(next).not.toBeNull();
  const caret = editor.selection.getRng();
  expect(caret.collapsed).toBe(true);
  expect(next?.contains(caret.startContainer)).toBe(true);
  const between = getBody(editor).ownerDocument.createRange();
  between.setStart(next ?? embed, 0);
  between.setEnd(caret.startContainer, caret.startOffset);
  expect(between.toString()).toBe('');
  expectOneStep(editor, before);
});

test('the texts of an embed survive, and an empty attribute is left out', async () => {
  const caption = 'Say "hi" & <go> $& $1';
  await registerChapterDialog(
    {
      url: 'https://video.example.com/a?b=1&c=2',
      class: 'ss-htmleditorfield-file embed',
      caption,
    },
    VALUES,
  );
  const { editor } = await renderEmbed('<p>Two</p>');
  selectText(editor, 'Two');
  await insertAndClose(await openNewEmbed(editor));
  expectHtml(
    stored(editor),
    `[embed url="https://video.example.com/a?b=1&amp;c=2" class="ss-htmleditorfield-file embed" caption='Say "hi" &amp; &lt;go&gt; $&amp; $1']https://video.example.com/a?b=1&amp;c=2[/embed]${EMPTY}`,
  );
  expect(getElement(editor, 'p.caption').textContent).toBe(caption);
});

const PLAIN = '<div class="leftAlone ss-htmleditorfield-file embed"><p class="caption">C</p></div>';

test.each([
  {
    name: 'at the caption of an image',
    content: `${WRAPPED}<p>Two</p>`,
    select: (editor: FakeEditor) => putCaret(editor, getTextNode(editor, 'C'), 1),
    expected: `${WRAPPED}${CODE_B}<p>Two</p>`,
  },
  {
    name: 'with a selection that starts in an embed',
    content: `${CODE}<p>Two</p>`,
    select: (editor: FakeEditor) => {
      const range = getBody(editor).ownerDocument.createRange();
      range.setStart(getTextNode(editor, 'C'), 0);
      range.setEnd(getTextNode(editor, 'Two'), 3);
      editor.selection.setRng(range);
    },
    expected: `${CODE}${CODE_B}<p>Two</p>`,
  },
  {
    name: 'in a div whose placeholder was deleted',
    content: `${CODE}<p>Two</p>`,
    select: (editor: FakeEditor) => {
      removePlaceholder(editor);
      caretInCaption(editor);
    },
    expected: `${PLAIN}${CODE_B}<p>Two</p>`,
  },
])('a new embed goes after what it is in, $name', async ({ content, select, expected }) => {
  const { readProps } = await registerChapterDialog(ATTRS_B, VALUES);
  const { editor } = await renderEmbed(content);
  select(editor);
  const before = snapshot(editor);
  const dialog = await openNewEmbed(editor);
  expect(readProps().values).toBeNull();
  await insertAndClose(dialog);
  expect(stored(editor)).toBe(expected);
  expect(countIn(editor, `${EMBED} ${EMBED}`)).toBe(0);
  expectOneStep(editor, before);
});

test('a div whose placeholder was deleted has no toolbar', async () => {
  await registerChapterDialog();
  const { editor } = await renderEmbed(CODE);
  removePlaceholder(editor);
  caretInCaption(editor);
  expect(readContextButtons(editor)).toEqual([]);
});

const OLD = {
  Url: 'https://old.example.com/v',
  PreviewUrl: '',
  CaptionText: '',
  Placement: '',
};

test.each([
  { name: 'a whole embed', content: CODE, expected: VALUES },
  {
    name: 'an old embed with a width',
    content: '[embed width="480"]https://old.example.com/v[/embed]',
    expected: { ...OLD, Width: 480, Height: null },
  },
  {
    name: 'an old embed with nothing',
    content: '[embed]https://old.example.com/v[/embed]',
    expected: { ...OLD, Width: null, Height: null },
  },
  {
    name: 'an embed with texts, two classes and a percent width',
    content: `[embed url="https://video.example.com/a?b=1&amp;c=2" class="big right" width="50%" caption='say "hi" &amp; $1']x[/embed]`,
    expected: {
      Url: 'https://video.example.com/a?b=1&c=2',
      PreviewUrl: '',
      CaptionText: 'say "hi" & $1',
      Placement: 'right',
      Width: null,
      Height: null,
    },
  },
])('the dialog gets the values of $name', async ({ content, expected }) => {
  const { readProps } = await registerChapterDialog();
  const { editor } = await renderEmbed(content);
  await openEditEmbed(editor);
  expect(screen.getByRole('dialog', { name: EDIT_TITLE })).toBeTruthy();
  expect(readProps().values).toStrictEqual(expected);
});

test.each(SELECTIONS)('the button edits the embed with $name', async ({ select }) => {
  const { readProps } = await registerChapterDialog();
  const { editor } = await renderEmbed(CODE);
  select(editor);
  clickEmbed(editor);
  await findComponentDialog(EDIT_TITLE);
  expect(readProps().values).toStrictEqual(VALUES);
});

test('an edit replaces the embed whole and keeps what the dialog does not know', async () => {
  await registerChapterDialog(
    {
      url: URL,
      thumbnail: '/thumb.png',
      class: 'center ss-htmleditorfield-file embed',
      width: 320,
      height: 180,
    },
    VALUES,
  );
  const { editor, onChange } = await renderEmbed(
    `<p>One</p>[embed url="${URL}" thumbnail="/thumb.png" class="big leftAlone ss-htmleditorfield-file embed dark" width="480" height="270" caption="C" foo="x"]${URL}[/embed]<p>Two</p>`,
  );
  const before = snapshot(editor);
  const dialog = await openEditEmbed(editor);
  putCaret(editor, getElement(editor, 'p'), 0);
  await insertAndClose(dialog);
  expect(stored(editor)).toBe(
    `<p>One</p>[embed url="${URL}" thumbnail="/thumb.png" class="center ss-htmleditorfield-file embed big dark" width="320" height="180" foo="x"]${URL}[/embed]<p>Two</p>`,
  );
  expect(countIn(editor, EMBED)).toBe(1);
  expect(countIn(editor, 'p.caption')).toBe(0);
  expect(editor.selection.getNode().closest(EMBED)).toBe(getElement(editor, EMBED));
  expectFocusInEditor(editor);
  expectSent(editor, onChange);
  expectOneStep(editor, before);
});

test('an edit that changes nothing leaves the form clean', async () => {
  await registerChapterDialog(ATTRS, VALUES);
  const { editor, onChange } = await renderEmbed(CODE);
  const before = snapshot(editor);
  await insertAndClose(await openEditEmbed(editor));
  expect(snapshot(editor)).toEqual(before);
  expect(onChange).not.toHaveBeenCalled();
});

test('a second edit starts with what the first one stored', async () => {
  const { insertion, readProps } = await registerChapterDialog(
    {
      ...ATTRS,
      class: 'right ss-htmleditorfield-file embed',
      width: 320,
      height: 180,
      caption: 'D',
    },
    VALUES,
  );
  const { editor } = await renderEmbed(`${CODE}<p>Two</p>`);
  const first = stored(editor);
  await insertAndClose(await openEditEmbed(editor));
  clickPictureButton(editor, 'Edit media');
  const dialog = await findComponentDialog(EDIT_TITLE);
  expect(readProps().values).toStrictEqual({
    ...VALUES,
    CaptionText: 'D',
    Placement: 'right',
    Width: 320,
    Height: 180,
  });
  insertion.attributes = ATTRS;
  await insertAndClose(dialog);
  expect(stored(editor)).toBe(first);
  act(() => editor.undoManager.undo());
  expect(getElement(editor, 'p.caption').textContent).toBe('D');
  act(() => editor.undoManager.undo());
  expect(stored(editor)).toBe(first);
});

const CLOSES = [
  { close: '"Give up"', run: (dialog: HTMLElement) => clickIn(dialog, 'Give up') },
  {
    close: 'Escape',
    // user-event sends keyCode 0 and reactstrap closes on keyCode 27
    run: (dialog: HTMLElement) =>
      fireEvent.keyUp(within(dialog).getByRole('textbox', { name: 'Chapter' }), {
        key: 'Escape',
        code: 'Escape',
        keyCode: 27,
      }),
  },
  { close: 'the button "Close"', run: (dialog: HTMLElement) => clickIn(dialog, 'Close') },
];

test.each(
  CLOSES.flatMap((row) => [
    { ...row, kind: 'a new embed', isNew: true },
    { ...row, kind: 'an edit', isNew: false },
  ]),
)('a close of $kind with $close changes nothing', async ({ run, isNew }) => {
  await registerChapterDialog(ATTRS_B, VALUES);
  const { editor, onChange } = await renderEmbed(isNew ? '<p>One Two Three</p>' : CODE);
  if (isNew) {
    selectText(editor, 'Two');
  }
  const before = snapshot(editor);
  run(await (isNew ? openNewEmbed(editor) : openEditEmbed(editor)));
  await waitForNoDialog();
  await settle();
  expect(snapshot(editor)).toEqual(before);
  expect(onChange).not.toHaveBeenCalled();
  expectFocusInEditor(editor);
  if (isNew) {
    expect(editor.selection.getContent({ format: 'text' })).toBe('Two');
  }
});

test.each(SELECTIONS)('"Delete media" takes away the embed with $name', async ({ select }) => {
  await registerChapterDialog();
  const { editor, onChange } = await renderEmbed(`<p>One</p>${CODE}<p>Two</p>`);
  const before = snapshot(editor);
  select(editor);
  clickPictureButton(editor, 'Delete media');
  await settle();
  expect(stored(editor)).toBe('<p>One</p><p>Two</p>');
  expectNoDialog();
  expectFocusInEditor(editor);
  expectSent(editor, onChange);
  expectOneStep(editor, before);
});

test('deleting the only content leaves no text and no embed', async () => {
  await registerChapterDialog();
  const { editor } = await renderEmbed(CODE);
  const before = snapshot(editor);
  selectEmbed(editor);
  clickPictureButton(editor, 'Delete media');
  await settle();
  expect(countIn(editor, EMBED)).toBe(0);
  expect(getBody(editor).textContent?.trim()).toBe('');
  expectOneStep(editor, before);
});

test('two editors keep their own dialog and content', async () => {
  const { readProps } = await registerChapterDialog(ATTRS, VALUES);
  renderShell();
  const first = await addEmbedField('<p>One</p>', {
    id: 'a',
    config: { ...CONFIG, upload_folder_id: 7 },
  });
  const second = await addEmbedField('<p>Two</p>', {
    id: 'b',
    config: { ...CONFIG, upload_folder_id: 9 },
  });
  const third = await addEmbedField('<p>Three</p>', { id: 'c', insertDialogs: null });
  putCaret(second.editor, getTextNode(second.editor, 'Two'), 3);
  const dialog = await openNewEmbed(second.editor);
  expect(readProps().folderId).toBe(9);
  await insertAndClose(dialog);
  expectHtml(stored(second.editor), `<p>Two</p>${CODE}${EMPTY}`);
  expect(stored(first.editor)).toBe('<p>One</p>');
  expect(first.onChange).not.toHaveBeenCalled();
  expect(third.editor.ui.registry.getAll().buttons.ssembed).toBeUndefined();
});

test.each([
  { name: 'a new embed', content: '<p>One</p>', open: openNewEmbed },
  { name: 'an edit', content: CODE, open: openEditEmbed },
])('a removed editor is left alone after $name', async ({ content, open }) => {
  await registerChapterDialog(ATTRS_B, VALUES);
  const { editor, onChange } = await renderEmbed(content);
  const dialog = await open(editor);
  act(() => editor.remove());
  editor.focus.mockClear();
  onChange.mockClear();
  await insertAndClose(dialog);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(editor.focus).not.toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
});

test('an edit whose embed is gone changes nothing', async () => {
  await registerChapterDialog(ATTRS_B, VALUES);
  const { editor } = await renderEmbed(CODE);
  const dialog = await openEditEmbed(editor);
  act(() => {
    editor.setContent('<p>Other</p>');
  });
  const levels = editor.levelCount;
  await insertAndClose(dialog);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(stored(editor)).toBe('<p>Other</p>');
  expect(editor.levelCount).toBe(levels);
});
