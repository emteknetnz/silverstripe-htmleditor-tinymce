import { _t } from '@silverstripe/admin';
import type { ComponentType } from 'react';
import type { Editor, TinyMCE } from 'tinymce';
import { findEmbed } from './embedContent';
import { findLink } from './linkElement';
import { buildLinkAttributes } from './links';
import {
  deletePicture,
  insertPicture,
  readPictureValues,
  replacePictureWithLink,
  updatePicture,
  type Attributes,
  type Values,
} from './mediaContent';
import { MediaDialog } from './MediaDialog';
import { openEditorDialog } from './openEditorDialog';
import { insertLink, updateLink } from './openLinkDialog';
import { isPicture } from './pictureElement';

export type MediaTools = {
  Component: ComponentType<Record<string, unknown>>;
  /** Where the gallery of the dialog opens. 0 is the top level */
  folderId: number;
};

// The plugin is one for the page, so what belongs to one editor is kept here
const toolsOf = new WeakMap<Editor, MediaTools>();

/** Gives one editor its dialog. Called in `setup`, so before the plugin factory runs */
export const setMediaTools = (editor: Editor, tools: MediaTools): void => {
  toolsOf.set(editor, tools);
};

type Choice = { values: Values; attributes: Attributes };

const findPicture = (editor: Editor): Element | null => {
  const node = editor.selection.getNode();
  return isPicture(node) ? node : null;
};

const openMediaDialog = async (editor: Editor, { Component, folderId }: MediaTools) => {
  const picture = findPicture(editor);
  const link = findLink(editor);
  const currentRel = link ? editor.dom.getAttrib(link, 'rel') : null;
  const currentHref = link ? editor.dom.getAttrib(link, 'href') : null;
  const hasText = editor.selection.getContent({ format: 'text' }).trim() !== '';
  const shouldAddText = !link && (!hasText || findEmbed(editor) !== null);
  const chosen: { choice?: Choice } = {};

  const isEditorThere = await openEditorDialog(
    editor,
    MediaDialog,
    {
      Component,
      values: picture ? readPictureValues(editor, picture) : null,
      folderId,
      requireLinkText: picture !== null || shouldAddText,
      onInsert: (values: Values, attributes: Attributes) => {
        chosen.choice = { values, attributes };
      },
    },
    {
      title: picture
        ? _t('TinyMCE.EDIT_IMAGE', 'Edit image')
        : _t('TinyMCE.INSERT_FROM_FILES', 'Insert from Files'),
      size: 'xl',
    },
  );

  const { choice } = chosen;
  const isGone = (element: Element | null) => element && !editor.getBody().contains(element);
  if (!isEditorThere || !choice || isGone(picture)) {
    return;
  }
  const { values, attributes } = choice;
  // Only a file that is no image has an href
  if (!attributes.href) {
    if (picture) {
      updatePicture(editor, picture, values, attributes);
    } else {
      insertPicture(editor, values, attributes);
    }
    return;
  }
  const linkAttributes = buildLinkAttributes('file', values, currentRel, currentHref, attributes);
  const text = typeof values.Text === 'string' ? values.Text : '';
  if (isGone(link)) {
    return;
  }
  if (picture) {
    replacePictureWithLink(editor, picture, link, linkAttributes, text);
  } else if (link) {
    updateLink(editor, link, linkAttributes);
  } else {
    insertLink(editor, { attributes: linkAttributes, text }, shouldAddText);
  }
};

const addMedia = (editor: Editor, tools: MediaTools): void => {
  const open = () => void openMediaDialog(editor, tools);
  editor.ui.registry.addButton('ssmedia', {
    icon: 'image',
    tooltip: _t('TinyMCE.INSERT_FROM_FILES', 'Insert from Files'),
    onAction: open,
  });
  editor.ui.registry.addMenuItem('ssmedia', {
    icon: 'image',
    text: _t('TinyMCE.FILE', 'File'),
    onAction: open,
  });
  editor.ui.registry.addButton('ssmediaedit', {
    text: _t('TinyMCE.EDIT_IMAGE', 'Edit image'),
    onAction: open,
  });
  editor.ui.registry.addButton('ssmediadelete', {
    text: _t('TinyMCE.DELETE_IMAGE', 'Delete image'),
    onAction: () => {
      const picture = findPicture(editor);
      if (picture) {
        deletePicture(editor, picture);
      }
    },
  });
  editor.ui.registry.addContextToolbar('ssmedia', {
    predicate: isPicture,
    items: 'ssmediaedit ssmediadelete',
    position: 'node',
    scope: 'node',
  });
  // TinyMCE's own image plugin writes an img with no file behind it
  editor.on('BeforeExecCommand', (event) => {
    if (['mceimage', 'mceeditimage'].includes(event.command.toLowerCase())) {
      event.preventDefault();
      open();
    }
  });
};

/** Adds `ssmedia` to this tinymce's PluginManager, unless the manager already holds it */
export const registerMediaPlugin = (tinymce: TinyMCE): void => {
  if (!tinymce.PluginManager.get('ssmedia')) {
    tinymce.PluginManager.add('ssmedia', (editor) => {
      const tools = toolsOf.get(editor);
      if (tools) {
        addMedia(editor, tools);
      }
    });
  }
};
