import { _t } from '@silverstripe/admin';
import type { Editor, TinyMCE } from 'tinymce';
import {
  deleteEmbed,
  findEmbed,
  insertEmbed,
  isEmbed,
  readEmbedValues,
  updateEmbed,
} from './embedContent';
import type { Attributes } from './mediaContent';
import { MediaDialog } from './MediaDialog';
import type { MediaTools } from './mediaPlugin';
import { openEditorDialog } from './openEditorDialog';

// The plugin is one for the page, so what belongs to one editor is kept here
const toolsOf = new WeakMap<Editor, MediaTools>();

/** Gives one editor its dialog. Called in `setup`, so before the plugin factory runs */
export const setEmbedTools = (editor: Editor, tools: MediaTools): void => {
  toolsOf.set(editor, tools);
};

const openEmbedDialog = async (editor: Editor, { Component, folderId }: MediaTools) => {
  const embed = findEmbed(editor);
  const chosen: { attributes?: Attributes } = {};

  const isEditorThere = await openEditorDialog(
    editor,
    MediaDialog,
    {
      Component,
      values: embed ? readEmbedValues(editor, embed) : null,
      folderId,
      requireLinkText: false,
      onInsert: (_values: Record<string, unknown>, attributes: Attributes) => {
        chosen.attributes = attributes;
      },
    },
    {
      title: embed
        ? _t('TinyMCE.MEDIA_FROM_WEB', 'Media from the web')
        : _t('TinyMCE.INSERT_MEDIA_FROM_WEB', 'Insert new media from the web'),
      size: 'lg',
    },
  );

  const { attributes } = chosen;
  if (!isEditorThere || !attributes) {
    return;
  }
  if (!embed) {
    insertEmbed(editor, attributes);
  } else if (editor.getBody().contains(embed)) {
    updateEmbed(editor, embed, attributes);
  }
};

const addEmbed = (editor: Editor, tools: MediaTools): void => {
  const open = () => void openEmbedDialog(editor, tools);
  editor.ui.registry.addButton('ssembed', {
    icon: 'embed',
    tooltip: _t('TinyMCE.INSERT_VIA_URL', 'Insert media via URL'),
    onAction: open,
  });
  editor.ui.registry.addMenuItem('ssembed', {
    icon: 'embed',
    text: _t('TinyMCE.MEDIA', 'Media'),
    onAction: open,
  });
  editor.ui.registry.addButton('ssembededit', {
    text: _t('TinyMCE.EDIT_MEDIA', 'Edit media'),
    onAction: open,
  });
  editor.ui.registry.addButton('ssembeddelete', {
    text: _t('TinyMCE.DELETE_MEDIA', 'Delete media'),
    onAction: () => {
      const embed = findEmbed(editor);
      if (embed) {
        deleteEmbed(editor, embed);
      }
    },
  });
  editor.ui.registry.addContextToolbar('ssembed', {
    predicate: isEmbed,
    items: 'ssembededit ssembeddelete',
    position: 'node',
    scope: 'node',
  });
  // TinyMCE's own media plugin writes an element that is no short code
  editor.on('BeforeExecCommand', (event) => {
    if (event.command.toLowerCase() === 'mcemedia') {
      event.preventDefault();
      open();
    }
  });
};

/** Adds `ssembed` to this tinymce's PluginManager, unless the manager already holds it */
export const registerEmbedPlugin = (tinymce: TinyMCE): void => {
  if (!tinymce.PluginManager.get('ssembed')) {
    tinymce.PluginManager.add('ssembed', (editor) => {
      const tools = toolsOf.get(editor);
      if (tools) {
        addEmbed(editor, tools);
      }
    });
  }
};
