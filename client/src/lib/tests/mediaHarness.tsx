/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { act, render, screen } from '@testing-library/react';
import { expect, vi } from 'vitest';
import {
  CONFIG,
  fieldElement,
  FIELD_ID,
  makeData,
  makeProps,
  settle,
  startEditor,
} from '../../fields/tests/editorFieldHarness';
import type { FakeEditor } from '../../fields/tests/tinymceHarness';
import { clickContextButton, readContextButtons } from './editLinkHarness';
import {
  clickIn,
  EXTERNAL_ITEM,
  getBody,
  getElement,
  renderShell,
  waitForNoDialog,
} from './linkHarness';
import { CHAPTER_CLASS, findComponentDialog } from './moduleLinkHarness';

export const INSERT_TITLE = 'Insert from Files';
export const EDIT_TITLE = 'Edit image';
export const PICTURE = 'img[data-shortcode="image"]';

export const ATTRS = {
  src: '/assets/a.png',
  id: 5,
  width: 600,
  height: 400,
  class: 'leftAlone ss-htmleditorfield-file image',
  title: 'T',
  alt: 'A',
  loading: 'eager',
};

export const VALUES = {
  FileID: 5,
  Alignment: 'leftAlone',
  Width: 600,
  Height: 400,
  Loading: 'eager',
  Caption: '',
  AltText: 'A',
  TitleTooltip: 'T',
};

export const CODE =
  '[image src="/assets/a.png" id="5" width="600" height="400" class="leftAlone ss-htmleditorfield-file image" title="T" alt="A" loading="eager"]';

export const wrap = (inner: string) =>
  `<div class="captionImage leftAlone" style="width: 600px;">${inner}<p class="caption leftAlone">C</p></div>`;

export const WRAPPED = wrap(CODE);

export type MediaOptions = {
  config?: object;
  items?: object[];
  /** null leaves the key out of the data */
  insertDialogs?: object | null;
  id?: string;
};

/** One more field with a started editor, under the shell that `renderShell()` rendered */
export const addMediaField = async (value: string, options: MediaOptions = {}) => {
  const {
    config = CONFIG,
    items = [EXTERNAL_ITEM],
    insertDialogs = { media: CHAPTER_CLASS },
    id = FIELD_ID,
  } = options;
  const onChange = vi.fn();
  const data = {
    ...makeData(config, items),
    ...(insertDialogs === null ? {} : { insertDialogs }),
  };
  render(fieldElement(makeProps({ id, name: id, record: 'cms/pages/6', value, onChange, data })));
  const editor = await startEditor();
  return { editor, onChange };
};

export const renderMedia = (value: string, options: MediaOptions = {}) => {
  renderShell();
  return addMediaField(value, options);
};

export const clickMedia = (editor: FakeEditor) => {
  const button = editor.ui.registry.getAll().buttons.ssmedia;
  expect(button, 'The editor has no ssmedia button').toBeDefined();
  act(() => button?.onAction?.());
};

export const readTexts = (editor: FakeEditor) =>
  readContextButtons(editor).map((button) => button.text);

export const selectPicture = (editor: FakeEditor, selector: string = PICTURE) => {
  editor.selection.select(getElement(editor, selector));
};

export const clickPictureButton = (editor: FakeEditor, text: string) => {
  expect(readTexts(editor)).toContain(text);
  clickContextButton(editor, text);
};

export const openEditImage = (editor: FakeEditor) => {
  selectPicture(editor);
  clickPictureButton(editor, EDIT_TITLE);
  return findComponentDialog(EDIT_TITLE);
};

export const openNewImage = (editor: FakeEditor) => {
  clickMedia(editor);
  return findComponentDialog(INSERT_TITLE);
};

export const insertAndClose = async (dialog: HTMLElement) => {
  clickIn(dialog, 'Insert chapter');
  await waitForNoDialog();
  await settle();
};

export const stored = (editor: FakeEditor) => editor.getContent().replaceAll('\n', '');

/** The content and the undo levels before an action */
export const snapshot = (editor: FakeEditor) => ({
  html: stored(editor),
  levels: editor.levelCount,
});

export const expectOneStep = (editor: FakeEditor, before: ReturnType<typeof snapshot>) => {
  expect(editor.levelCount).toBe(before.levels + 1);
  act(() => editor.undoManager.undo());
  expect(stored(editor)).toBe(before.html);
};

export const expectSent = (editor: FakeEditor, onChange: ReturnType<typeof vi.fn>) => {
  expect(onChange.mock.lastCall?.[0]).toBe(editor.getContent());
};

export const expectFocusInEditor = (editor: FakeEditor) => {
  expect(document.activeElement).toBe(editor.iframeElement);
};

export const expectNoDialog = () => expect(screen.queryByRole('dialog')).toBeNull();

export const countIn = (editor: FakeEditor, selector: string) =>
  getBody(editor).querySelectorAll(selector).length;
