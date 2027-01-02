/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { act } from '@testing-library/react';
import { expect } from 'vitest';
import type { FakeEditor } from '../../fields/tests/tinymceHarness';
import { getElement } from './linkHarness';
import { addMediaField, clickPictureButton, renderMedia, type MediaOptions } from './mediaHarness';
import { CHAPTER_CLASS, findComponentDialog } from './moduleLinkHarness';

export const NEW_TITLE = 'Insert new media from the web';
export const EDIT_TITLE = 'Media from the web';
export const EMBED = 'div[data-shortcode="embed"]';
export const URL = 'https://video.example.com/a';

export const ATTRS = {
  url: URL,
  thumbnail: '/thumb.png',
  class: 'leftAlone ss-htmleditorfield-file embed',
  width: 480,
  height: 270,
  caption: 'C',
};

export const VALUES = {
  Url: URL,
  PreviewUrl: '/thumb.png',
  CaptionText: 'C',
  Placement: 'leftAlone',
  Width: 480,
  Height: 270,
};

export const CODE = `[embed url="${URL}" thumbnail="/thumb.png" class="leftAlone ss-htmleditorfield-file embed" width="480" height="270" caption="C"]${URL}[/embed]`;

export const ATTRS_B = {
  url: 'https://video.example.com/b',
  class: 'ss-htmleditorfield-file embed',
};

export const CODE_B =
  '[embed url="https://video.example.com/b" class="ss-htmleditorfield-file embed"]https://video.example.com/b[/embed]';

/** Stands in an expected text for one empty paragraph, which the editor may write in two ways */
export const EMPTY = '{EMPTY}';

export const expectHtml = (html: string, expected: string) => {
  const pattern = expected
    .split(EMPTY)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('<p>(&nbsp;|<br[^>]*>)?</p>');
  expect(html).toMatch(new RegExp(`^${pattern}$`));
};

export const EMBED_DIALOGS = { embed: CHAPTER_CLASS };

export const addEmbedField = (value: string, options: MediaOptions = {}) =>
  addMediaField(value, { insertDialogs: EMBED_DIALOGS, ...options });

export const renderEmbed = (value: string, options: MediaOptions = {}) =>
  renderMedia(value, { insertDialogs: EMBED_DIALOGS, ...options });

export const clickEmbed = (editor: FakeEditor) => {
  const button = editor.ui.registry.getAll().buttons.ssembed;
  expect(button, 'The editor has no ssembed button').toBeDefined();
  act(() => button?.onAction?.());
};

export const openNewEmbed = (editor: FakeEditor) => {
  clickEmbed(editor);
  return findComponentDialog(NEW_TITLE);
};

export const selectEmbed = (editor: FakeEditor) => {
  editor.selection.select(getElement(editor, EMBED));
};

export const openEditEmbed = (editor: FakeEditor) => {
  selectEmbed(editor);
  clickPictureButton(editor, 'Edit media');
  return findComponentDialog(EDIT_TITLE);
};
