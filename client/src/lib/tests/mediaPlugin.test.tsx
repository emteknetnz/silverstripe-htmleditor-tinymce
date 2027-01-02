/* eslint-disable max-lines -- every case of the image plugin, which one command runs */
/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { CONFIG, settle } from '../../fields/tests/editorFieldHarness';
import { resetTinyMce, type FakeEditor } from '../../fields/tests/tinymceHarness';
import { readContextButtons } from './editLinkHarness';
import {
  bodyText,
  clickIn,
  getBody,
  getElement,
  getTextNode,
  putCaret,
  readLinks,
  renderShell,
  selectText,
  waitForNoDialog,
} from './linkHarness';
import { ADD_CAPTION_ROWS, DELETE_ROWS, EMPTY_CAPTION_ROWS, VALUE_ROWS } from './mediaCases';
import {
  addMediaField,
  ATTRS,
  clickMedia,
  clickPictureButton,
  CODE,
  countIn,
  EDIT_TITLE,
  expectFocusInEditor,
  expectNoDialog,
  expectOneStep,
  expectSent,
  INSERT_TITLE,
  insertAndClose,
  openEditImage,
  openNewImage,
  PICTURE,
  readTexts,
  renderMedia,
  selectPicture,
  snapshot,
  stored,
  VALUES,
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

const caretAtStart = (editor: FakeEditor) => putCaret(editor, getElement(editor, 'p'), 0);

const caretAtEnd = (editor: FakeEditor, text: string) =>
  putCaret(editor, getTextNode(editor, text), text.length);

const sortedClasses = (element: Element) => [...element.classList].sort();

test('an editor with a dialog has a button, a menu item and a toolbar at a picture', async () => {
  await registerChapterDialog();
  const { editor } = await renderMedia(`<p>One ${CODE} Two</p>`);
  const { buttons, menuItems } = editor.ui.registry.getAll();
  expect(buttons.ssmedia).toMatchObject({ icon: 'image', tooltip: 'Insert from Files' });
  expect(menuItems.ssmedia).toMatchObject({ icon: 'image', text: 'File' });
  selectPicture(editor);
  expect(readTexts(editor)).toEqual(['Edit image', 'Delete image']);
  putCaret(editor, getTextNode(editor, 'One'), 1);
  expect(readContextButtons(editor)).toEqual([]);
});

test.each([
  { name: 'no insertDialogs', insertDialogs: null, isUnknown: false },
  { name: 'an empty insertDialogs', insertDialogs: {}, isUnknown: false },
  { name: 'a media that is no text', insertDialogs: { media: 5 }, isUnknown: false },
  {
    name: 'a component that the registry does not know',
    insertDialogs: { media: CHAPTER_CLASS },
    isUnknown: true,
  },
])('with $name the editor has nothing of the plugin', async ({ insertDialogs, isUnknown }) => {
  if (isUnknown) {
    setRegistry({});
  } else {
    await registerChapterDialog();
  }
  const { editor } = await renderMedia(`<p>One ${CODE}</p>`, { insertDialogs });
  const native = vi.fn();
  editor.addCommand('mceImage', native);
  const { buttons, menuItems } = editor.ui.registry.getAll();
  expect(buttons.ssmedia).toBeUndefined();
  expect(menuItems.ssmedia).toBeUndefined();
  selectPicture(editor);
  expect(readContextButtons(editor)).toEqual([]);
  expect(countIn(editor, PICTURE)).toBe(1);
  act(() => {
    editor.execCommand('mceImage');
  });
  await settle();
  expect(native).toHaveBeenCalledTimes(1);
  expectNoDialog();
});

const runCommand = (name: string) => (editor: FakeEditor) => {
  act(() => {
    editor.execCommand(name);
  });
};

test.each([
  { name: 'the button', open: clickMedia },
  {
    name: 'the menu item',
    open: (editor: FakeEditor) => {
      const item = editor.ui.registry.getAll().menuItems.ssmedia;
      expect(item, 'The editor has no ssmedia menu item').toBeDefined();
      act(() => item?.onAction?.());
    },
  },
  { name: 'the command mceImage', open: runCommand('mceImage') },
  { name: 'the command mceEditImage', open: runCommand('mceEditImage') },
])('$name opens the dialog for a new image', async ({ open }) => {
  const { readProps } = await registerChapterDialog();
  const { editor } = await renderMedia('<p>One Two Three</p>', {
    config: { ...CONFIG, upload_folder_id: 7 },
  });
  const native = vi.fn();
  editor.addCommand('mceImage', native);
  editor.addCommand('mceEditImage', native);
  selectText(editor, 'Two');
  open(editor);
  expect(native).not.toHaveBeenCalled();
  await findComponentDialog(INSERT_TITLE);
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  expect(document.querySelector('.modal-dialog')?.classList.contains('modal-xl')).toBe(true);
  expect(readProps().values).toBeNull();
  expect(readProps().folderId).toBe(7);
  expect(readProps().requireLinkText).toBe(false);
});

test('an insert takes the place of the selection that the dialog opened with', async () => {
  await registerChapterDialog(ATTRS, VALUES);
  const { editor, onChange } = await renderMedia('<p>One Two Three</p>');
  selectText(editor, 'Two');
  const before = snapshot(editor);
  const dialog = await openNewImage(editor);
  caretAtStart(editor);
  await insertAndClose(dialog);
  expect(stored(editor)).toBe(`<p>One ${CODE} Three</p>`);
  expectSent(editor, onChange);
  expectFocusInEditor(editor);
  const picture = getElement(editor, PICTURE);
  const caret = editor.selection.getRng();
  expect(caret.collapsed).toBe(true);
  const between = getBody(editor).ownerDocument.createRange();
  between.setStartAfter(picture);
  expect(caret.compareBoundaryPoints(Range.START_TO_START, between)).toBeGreaterThanOrEqual(0);
  between.setEnd(caret.startContainer, caret.startOffset);
  expect(between.toString()).toBe('');
  expectOneStep(editor, before);
});

test('the texts of an image survive, and an empty attribute is left out', async () => {
  await registerChapterDialog(
    {
      src: '/assets/a.png',
      id: 5,
      class: 'ss-htmleditorfield-file image',
      alt: 'Say "hi" & <go> $& $1',
    },
    { ...VALUES, Alignment: '', Caption: '' },
  );
  const { editor } = await renderMedia('<p>One</p>');
  caretAtEnd(editor, 'One');
  await insertAndClose(await openNewImage(editor));
  expect(stored(editor)).toBe(
    `<p>One[image src="/assets/a.png" id="5" class="ss-htmleditorfield-file image" alt='Say "hi" &amp; &lt;go&gt; $&amp; $1']</p>`,
  );
});

test.each([
  {
    name: 'in the middle of a paragraph',
    content: '<p>One Two Three</p>',
    attributes: ATTRS,
    values: { ...VALUES, Caption: 'C' },
    expected: `<p>One </p>${WRAPPED}<p> Three</p>`,
  },
  {
    name: 'in the place of a whole paragraph',
    content: '<p>Two</p>',
    attributes: ATTRS,
    values: { ...VALUES, Caption: 'C' },
    expected: WRAPPED,
  },
  {
    name: 'with no placement and no width',
    content: '<p>Two</p>',
    attributes: { src: '/assets/a.png', id: 5, class: 'ss-htmleditorfield-file image' },
    values: { ...VALUES, Alignment: '', Caption: 'a & <b> "c"' },
    expected:
      '<div class="captionImage">[image src="/assets/a.png" id="5" class="ss-htmleditorfield-file image"]<p class="caption">a &amp; &lt;b&gt; "c"</p></div>',
  },
])('an insert with a caption makes the wrapper, $name', async (row) => {
  await registerChapterDialog(row.attributes, row.values);
  const { editor, onChange } = await renderMedia(row.content);
  selectText(editor, 'Two');
  const before = snapshot(editor);
  await insertAndClose(await openNewImage(editor));
  expect(stored(editor)).toBe(row.expected);
  expect(getElement(editor, '.captionImage').closest('p')).toBeNull();
  expectSent(editor, onChange);
  expectOneStep(editor, before);
});

test.each([
  {
    name: '"Give up"',
    close: (dialog: HTMLElement) => clickIn(dialog, 'Give up'),
  },
  {
    name: 'Escape',
    // user-event sends keyCode 0 and reactstrap closes on keyCode 27
    close: (dialog: HTMLElement) =>
      fireEvent.keyUp(within(dialog).getByRole('textbox', { name: 'Chapter' }), {
        key: 'Escape',
        code: 'Escape',
        keyCode: 27,
      }),
  },
  { name: 'the button "Close"', close: (dialog: HTMLElement) => clickIn(dialog, 'Close') },
])('a close with $name changes nothing', async ({ close }) => {
  await registerChapterDialog(ATTRS, VALUES);
  const { editor, onChange } = await renderMedia('<p>One Two Three</p>');
  selectText(editor, 'Two');
  const before = snapshot(editor);
  close(await openNewImage(editor));
  await waitForNoDialog();
  await settle();
  expect(snapshot(editor)).toEqual(before);
  expect(onChange).not.toHaveBeenCalled();
  expect(editor.selection.getContent({ format: 'text' })).toBe('Two');
  expectFocusInEditor(editor);
});

test.each(VALUE_ROWS)('the dialog gets the values of $name', async ({ content, expected }) => {
  const { readProps } = await registerChapterDialog();
  const { editor } = await renderMedia(content);
  await openEditImage(editor);
  expect(screen.getByRole('dialog', { name: EDIT_TITLE })).toBeTruthy();
  expect(readProps().values).toStrictEqual(expected);
  expect(readProps().requireLinkText).toBe(true);
});

test('the button edits a selected picture', async () => {
  const { readProps } = await registerChapterDialog();
  const { editor } = await renderMedia(`<p>${CODE}</p>`);
  selectPicture(editor);
  clickMedia(editor);
  await findComponentDialog(EDIT_TITLE);
  expect(readProps().values).toStrictEqual(VALUES);
});

test('an img that is no picture is replaced by the new image', async () => {
  const { readProps } = await registerChapterDialog(ATTRS, VALUES);
  const { editor } = await renderMedia(
    '<p>One <img src="https://example.com/x.png" alt="X"> Two</p>',
  );
  selectPicture(editor, 'img');
  expect(readContextButtons(editor)).toEqual([]);
  const dialog = await openNewImage(editor);
  expect(readProps().values).toBeNull();
  expect(readProps().requireLinkText).toBe(true);
  await insertAndClose(dialog);
  expect(stored(editor)).toBe(`<p>One ${CODE} Two</p>`);
});

test('an edit keeps what the dialog does not know', async () => {
  await registerChapterDialog(
    {
      src: '/assets/b.png',
      id: 5,
      width: 300,
      height: 200,
      class: 'center ss-htmleditorfield-file image',
    },
    {
      FileID: 5,
      Alignment: 'center',
      Width: 300,
      Height: 200,
      Loading: '',
      Caption: '',
      AltText: '',
      TitleTooltip: '',
    },
  );
  const { editor, onChange } = await renderMedia(
    '<p>One [image src="/assets/a.png" id="5" width="600" height="400" class="big leftAlone ss-htmleditorfield-file image dark" title="T" alt="A" loading="eager" foo="x"] Two</p>',
  );
  const picture = getElement(editor, PICTURE);
  picture.setAttribute('data-mce-src', '/assets/a.png');
  picture.setAttribute('data-keep', '1');
  editor.undoManager.clear();
  const before = snapshot(editor);
  const dialog = await openEditImage(editor);
  caretAtStart(editor);
  await insertAndClose(dialog);
  expect(stored(editor)).toBe(
    '<p>One [image src="/assets/b.png" id="5" width="300" height="200" class="center ss-htmleditorfield-file image big dark" foo="x"] Two</p>',
  );
  const edited = getElement(editor, PICTURE);
  expect(edited.getAttribute('data-keep')).toBe('1');
  expect(edited.getAttribute('data-mce-src')).toBe('/assets/b.png');
  expect(editor.selection.getNode()).toBe(edited);
  expectFocusInEditor(editor);
  expectSent(editor, onChange);
  expectOneStep(editor, before);
});

test.each([
  { name: 'a picture', content: `<p>One ${CODE}</p>`, caption: '' },
  { name: 'a picture with a caption', content: WRAPPED, caption: 'C' },
])('an edit of $name that changes nothing leaves the form clean', async ({ content, caption }) => {
  await registerChapterDialog(ATTRS, { ...VALUES, Caption: caption });
  const { editor, onChange } = await renderMedia(content);
  const raw = editor.getContent({ format: 'raw' });
  const levels = editor.levelCount;
  await insertAndClose(await openEditImage(editor));
  expect(editor.getContent({ format: 'raw' })).toBe(raw);
  expect(editor.levelCount).toBe(levels);
  expect(onChange).not.toHaveBeenCalled();
});

test.each(ADD_CAPTION_ROWS)(
  'a caption that is added makes the wrapper, $name',
  async ({ content, expected }) => {
    await registerChapterDialog(ATTRS, { ...VALUES, Caption: 'C' });
    const { editor } = await renderMedia(content);
    const before = snapshot(editor);
    await insertAndClose(await openEditImage(editor));
    expect(stored(editor)).toBe(expected);
    expect(getElement(editor, '.captionImage').closest('p')).toBeNull();
    expect(countIn(editor, 'a div')).toBe(0);
    expect(editor.selection.getNode()).toBe(getElement(editor, PICTURE));
    expectOneStep(editor, before);
  },
);

test.each(EMPTY_CAPTION_ROWS)(
  'a caption that is emptied takes the wrapper away from $name',
  async ({ content, expected }) => {
    await registerChapterDialog(ATTRS, VALUES);
    const { editor } = await renderMedia(content);
    const before = snapshot(editor);
    await insertAndClose(await openEditImage(editor));
    expect(stored(editor)).toBe(expected);
    expect(countIn(editor, '.captionImage, .caption')).toBe(0);
    expectOneStep(editor, before);
  },
);

test.each([
  { name: 'the same text keeps its markup', caption: 'C D', expected: 'C <strong>D</strong>' },
  { name: 'a new text', caption: 'New & <b>', expected: 'New &amp; &lt;b&gt;' },
])('a wrapper that stays follows the picture, and $name', async ({ caption, expected }) => {
  await registerChapterDialog(
    { ...ATTRS, class: 'rightAlone ss-htmleditorfield-file image', width: 300, height: 200 },
    { ...VALUES, Alignment: 'rightAlone', Width: 300, Height: 200, Caption: caption },
  );
  const { editor } = await renderMedia(
    `<div class="captionImage leftAlone wide" style="width: 600px;">${CODE}<p class="caption leftAlone small">C <strong>D</strong></p></div>`,
  );
  getElement(editor, '.captionImage').setAttribute('data-mce-style', 'width: 600px;');
  editor.undoManager.clear();
  const before = snapshot(editor);
  await insertAndClose(await openEditImage(editor));
  const wrapper = getElement(editor, '.captionImage');
  const text = getElement(editor, 'p.caption');
  expect(sortedClasses(wrapper)).toEqual(['captionImage', 'rightAlone', 'wide']);
  expect(sortedClasses(text)).toEqual(['caption', 'rightAlone', 'small']);
  expect(wrapper.getAttribute('style')).toBe('width: 300px;');
  expect(wrapper.getAttribute('data-mce-style')).toBe('width: 300px;');
  expect(text.innerHTML).toBe(expected);
  expect(countIn(editor, '.captionImage')).toBe(1);
  expect(countIn(editor, PICTURE)).toBe(1);
  expect(countIn(editor, '.caption')).toBe(1);
  expectOneStep(editor, before);
});

test('another file takes the place of the old one', async () => {
  await registerChapterDialog(
    {
      src: '/assets/b.png',
      id: 8,
      width: 300,
      height: 150,
      class: 'leftAlone ss-htmleditorfield-file image',
    },
    { ...VALUES, FileID: 8, Caption: '' },
  );
  const { editor } = await renderMedia(WRAPPED);
  const before = snapshot(editor);
  await insertAndClose(await openEditImage(editor));
  expect(stored(editor)).toBe(
    '<p>[image src="/assets/b.png" id="8" width="300" height="150" class="leftAlone ss-htmleditorfield-file image"]</p>',
  );
  expectOneStep(editor, before);
});

test.each(DELETE_ROWS)('"Delete image" takes away $name', async ({ content, expected }) => {
  await registerChapterDialog();
  const { editor, onChange } = await renderMedia(content);
  const before = snapshot(editor);
  selectPicture(editor);
  clickPictureButton(editor, 'Delete image');
  await settle();
  expect(stored(editor)).toBe(expected);
  expectNoDialog();
  expectFocusInEditor(editor);
  expectSent(editor, onChange);
  expectOneStep(editor, before);
});

test('a picture in a link has the buttons of both', async () => {
  await registerChapterDialog();
  const { editor } = await renderMedia(`<p>One <a href="https://example.com/a">${CODE}</a></p>`);
  selectPicture(editor);
  expect(readTexts(editor).sort()).toEqual([
    'Delete image',
    'Edit image',
    'Edit link',
    'Remove link',
  ]);
  clickPictureButton(editor, 'Remove link');
  expect(stored(editor)).toBe(`<p>One ${CODE}</p>`);
});

const LINK_VALUES = { Description: 'Docs', TargetBlank: 1, FileID: 6, Anchor: '' };
const LINK = {
  href: '[file_link,id=6]',
  title: 'Docs',
  target: '_blank',
  rel: 'noopener noreferrer',
};

test.each([
  {
    name: 'at a caret',
    content: '<p>One Two</p>',
    select: (editor: FakeEditor) => putCaret(editor, getTextNode(editor, 'One'), 4),
    title: INSERT_TITLE,
    values: { ...LINK_VALUES, Text: 'The <list>' },
    requireLinkText: true,
    link: LINK,
    text: 'The <list>',
    body: 'One The <list>Two',
  },
  {
    name: 'around selected text',
    content: '<p>One Two</p>',
    select: (editor: FakeEditor) => selectText(editor, 'Two'),
    title: INSERT_TITLE,
    values: LINK_VALUES,
    requireLinkText: false,
    link: LINK,
    text: 'Two',
    body: 'One Two',
  },
  {
    name: 'in the place of the href of a link',
    content: '<p>One <a href="/x" class="k">Two</a></p>',
    select: (editor: FakeEditor) => putCaret(editor, getTextNode(editor, 'Two'), 1),
    title: INSERT_TITLE,
    values: LINK_VALUES,
    requireLinkText: false,
    link: { ...LINK, class: 'k' },
    text: 'Two',
    body: 'One Two',
  },
  {
    name: 'in the place of a picture',
    content: `<p>One ${CODE} Two</p>`,
    select: (editor: FakeEditor) => selectPicture(editor),
    title: EDIT_TITLE,
    values: { ...LINK_VALUES, Text: 'The <list>' },
    requireLinkText: true,
    link: LINK,
    text: 'The <list>',
    body: 'One The <list> Two',
  },
  {
    name: 'in the place of a picture with a caption',
    content: WRAPPED,
    select: (editor: FakeEditor) => selectPicture(editor),
    title: EDIT_TITLE,
    values: { ...LINK_VALUES, Text: 'The <list>' },
    requireLinkText: true,
    link: LINK,
    text: 'The <list>',
    body: 'The <list>',
  },
  {
    name: 'in the place of a picture in a link',
    content: `<p>One <a href="/x" class="k">Go ${CODE}</a></p>`,
    select: (editor: FakeEditor) => selectPicture(editor),
    title: EDIT_TITLE,
    values: { ...LINK_VALUES, Text: 'The <list>' },
    requireLinkText: true,
    link: { ...LINK, class: 'k' },
    text: 'Go The <list>',
    body: 'One Go The <list>',
  },
])('a file that is no image puts a link in $name', async (row) => {
  const { readProps } = await registerChapterDialog({ href: '[file_link,id=6]' }, row.values);
  const { editor, onChange } = await renderMedia(row.content);
  row.select(editor);
  const before = snapshot(editor);
  clickMedia(editor);
  const dialog = await findComponentDialog(row.title);
  expect(readProps().requireLinkText).toBe(row.requireLinkText);
  await insertAndClose(dialog);
  expect(readLinks(editor.getContent()).map((link) => [link.attributes, link.text])).toEqual([
    [row.link, row.text],
  ]);
  expect(bodyText(editor)).toBe(row.body);
  expect(countIn(editor, 'img, .captionImage, .caption, a a')).toBe(0);
  expectSent(editor, onChange);
  expectOneStep(editor, before);
});

test('two editors keep their own dialog and content', async () => {
  const { readProps } = await registerChapterDialog(ATTRS, VALUES);
  renderShell();
  const first = await addMediaField('<p>One</p>', {
    id: 'a',
    config: { ...CONFIG, upload_folder_id: 7 },
  });
  const second = await addMediaField('<p>Two</p>', {
    id: 'b',
    config: { ...CONFIG, upload_folder_id: 9 },
  });
  const third = await addMediaField('<p>Three</p>', { id: 'c', insertDialogs: null });
  caretAtEnd(first.editor, 'One');
  caretAtEnd(second.editor, 'Two');
  const dialog = await openNewImage(second.editor);
  expect(readProps().folderId).toBe(9);
  await insertAndClose(dialog);
  expect(stored(second.editor)).toBe(`<p>Two${CODE}</p>`);
  expect(stored(first.editor)).toBe('<p>One</p>');
  expect(first.onChange).not.toHaveBeenCalled();
  expect(third.editor.ui.registry.getAll().buttons.ssmedia).toBeUndefined();
});

test.each([
  { name: 'a new image', content: '<p>One</p>', open: openNewImage },
  { name: 'an edit', content: `<p>${CODE}</p>`, open: openEditImage },
])('a removed editor is left alone after $name', async ({ content, open }) => {
  await registerChapterDialog(ATTRS, VALUES);
  const { editor, onChange } = await renderMedia(content);
  const dialog = await open(editor);
  act(() => editor.remove());
  editor.focus.mockClear();
  onChange.mockClear();
  await insertAndClose(dialog);
  expect(editor.focus).not.toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
});

test.each([
  { name: 'an image', attributes: ATTRS },
  { name: 'a link', attributes: { href: '[file_link,id=6]' } },
])('an edit whose picture is gone changes nothing, with $name', async ({ attributes }) => {
  await registerChapterDialog(attributes, VALUES);
  const { editor } = await renderMedia(`<p>One ${CODE}</p>`);
  const dialog = await openEditImage(editor);
  act(() => {
    editor.setContent('<p>Other</p>');
  });
  const levels = editor.levelCount;
  await insertAndClose(dialog);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(stored(editor)).toBe('<p>Other</p>');
  expect(editor.levelCount).toBe(levels);
});

test('a second edit starts with what the first one stored', async () => {
  const { insertion, readProps } = await registerChapterDialog(ATTRS, { ...VALUES, Caption: 'C' });
  const { editor } = await renderMedia('<p>Two</p>');
  selectText(editor, 'Two');
  await insertAndClose(await openNewImage(editor));
  const dialog = await openEditImage(editor);
  expect(readProps().values).toStrictEqual({ ...VALUES, Caption: 'C' });
  clickIn(dialog, 'Give up');
  await waitForNoDialog();
  await settle();
  act(() => editor.undoManager.undo());
  expect(stored(editor)).toBe('<p>Two</p>');
  insertion.values = VALUES;
  selectText(editor, 'Two');
  await insertAndClose(await openNewImage(editor));
  expect(stored(editor)).toBe(`<p>${CODE}</p>`);
});

const CODE_B = '[image src="/assets/b.png" id="8" class="ss-htmleditorfield-file image"]';
const ATTRS_B = { src: '/assets/b.png', id: 8, class: 'ss-htmleditorfield-file image' };
const VALUES_B = {
  ...VALUES,
  FileID: 8,
  Alignment: '',
  Loading: '',
  AltText: '',
  TitleTooltip: '',
};

test.each([
  { name: 'with no caption', caption: '', second: `<p>${CODE_B}</p>` },
  {
    name: 'with a caption',
    caption: 'D',
    second: `<div class="captionImage">${CODE_B}<p class="caption">D</p></div>`,
  },
])('a second insert at the caption goes after the wrapper, $name', async ({ caption, second }) => {
  const { insertion } = await registerChapterDialog(ATTRS, { ...VALUES, Caption: 'C' });
  const { editor, onChange } = await renderMedia('<p>Two</p>');
  selectText(editor, 'Two');
  await insertAndClose(await openNewImage(editor));
  insertion.attributes = ATTRS_B;
  insertion.values = { ...VALUES_B, Caption: caption };
  const before = snapshot(editor);
  await insertAndClose(await openNewImage(editor));
  expect(stored(editor)).toBe(`${WRAPPED}${second}`);
  expectSent(editor, onChange);
  expectOneStep(editor, before);
});

const NESTED = `<div class="captionImage leftAlone" style="width: 600px;">${CODE}<p class="caption leftAlone">C${CODE_B}</p></div>`;
const PICTURE_B = 'img[data-id="8"]';

test('a picture in a caption has no caption of its own', async () => {
  const { readProps } = await registerChapterDialog();
  const { editor } = await renderMedia(NESTED);
  selectPicture(editor, PICTURE_B);
  clickPictureButton(editor, EDIT_TITLE);
  await findComponentDialog(EDIT_TITLE);
  expect(readProps().values).toMatchObject({ FileID: 8, Caption: '' });
});

test.each([
  {
    name: 'an edit of the picture in the caption',
    selector: PICTURE_B,
    attributes: ATTRS_B,
    values: VALUES_B,
    expected: NESTED,
  },
  {
    name: 'a caption for the picture in the caption',
    selector: PICTURE_B,
    attributes: ATTRS_B,
    values: { ...VALUES_B, Caption: 'D' },
    expected: `${WRAPPED}<div class="captionImage">${CODE_B}<p class="caption">D</p></div>`,
  },
  {
    name: 'a changed caption of the other picture',
    selector: PICTURE,
    attributes: ATTRS,
    values: { ...VALUES, Caption: 'New' },
    expected: NESTED.replace('>C[', '>New['),
  },
  {
    name: 'an emptied caption of the other picture',
    selector: PICTURE,
    attributes: ATTRS,
    values: VALUES,
    expected: `<p>${CODE}${CODE_B}</p>`,
  },
])('$name loses no picture', async ({ selector, attributes, values, expected }) => {
  await registerChapterDialog(attributes, values);
  const { editor } = await renderMedia(NESTED);
  selectPicture(editor, selector);
  clickPictureButton(editor, EDIT_TITLE);
  await insertAndClose(await findComponentDialog(EDIT_TITLE));
  expect(stored(editor)).toBe(expected);
});

test.each([
  { name: 'the picture in the caption', selector: PICTURE_B, expected: WRAPPED },
  { name: 'the picture of the wrapper', selector: PICTURE, expected: `<p>${CODE_B}</p>` },
])('"Delete image" of $name leaves the other one', async ({ selector, expected }) => {
  await registerChapterDialog();
  const { editor } = await renderMedia(NESTED);
  const before = snapshot(editor);
  selectPicture(editor, selector);
  clickPictureButton(editor, 'Delete image');
  await settle();
  expect(stored(editor)).toBe(expected);
  expectOneStep(editor, before);
});

test('a resize of a picture gives its caption wrapper the same width', async () => {
  await registerChapterDialog();
  const { editor } = await renderMedia(WRAPPED);
  const picture = getElement(editor, PICTURE);
  picture.setAttribute('width', '300');
  act(() => {
    editor.dispatch('ObjectResized', { target: picture });
  });
  expect(stored(editor)).toContain('class="captionImage leftAlone" style="width: 300px;"');
});

const EMBED_CODE = '[embed url="U" thumbnail="P" width="4" height="2" caption="C"]U[/embed]';

const selectPlaceholder = (editor: FakeEditor) =>
  editor.selection.select(getElement(editor, 'img.placeholder'));

test('a new picture at a selected embed goes after the embed', async () => {
  await registerChapterDialog(ATTRS, VALUES);
  const { editor } = await renderMedia(EMBED_CODE);
  selectPlaceholder(editor);
  await insertAndClose(await openNewImage(editor));
  expect(stored(editor)).toContain(`${EMBED_CODE}<p>${CODE}</p>`);
});

test('a file link at a selected embed goes after the embed', async () => {
  await registerChapterDialog({ href: '[file_link,id=5]' }, { FileID: 5, Text: 'linked' });
  const { editor } = await renderMedia(EMBED_CODE);
  selectPlaceholder(editor);
  await insertAndClose(await openNewImage(editor));
  // The fake keeps the placeholder of the empty paragraph, which TinyMCE leaves out
  expect(stored(editor).replace(/<br[^>]*>/g, '')).toContain(
    `${EMBED_CODE}<p><a href="[file_link,id=5]">linked</a></p>`,
  );
});
