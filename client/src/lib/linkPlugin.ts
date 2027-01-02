import { _t, type LinkMenu } from '@silverstripe/admin';
import type { Editor, TinyMCE } from 'tinymce';
import { findLink, readLinkElement, removeLink } from './linkElement';
import { isPicture } from './pictureElement';

export type LinkMenuItem = LinkMenu[number];
export type LinkTools = {
  menu: LinkMenuItem[];
  openDialog: (item: LinkMenuItem, isEdit?: boolean) => void;
};

// The plugin is one for the page, so what belongs to one editor is kept here
const toolsOf = new WeakMap<Editor, LinkTools>();

/** Gives one editor its menu and opener. Called in `setup`, so before the plugin factory runs */
export const setLinkTools = (editor: Editor, tools: LinkTools): void => {
  toolsOf.set(editor, tools);
};

const addLinkMenu = (editor: Editor): void => {
  const getItems = () => {
    const tools = toolsOf.get(editor);
    return (tools?.menu ?? []).map((item) => ({
      type: 'menuitem' as const,
      text: item.title,
      onAction: () => tools?.openDialog(item),
    }));
  };
  const label = _t('TinyMCE.INSERT_LINK', 'Insert link');
  editor.ui.registry.addMenuButton('sslink', {
    icon: 'link',
    tooltip: label,
    fetch: (callback) => callback(getItems()),
  });
  editor.ui.registry.addNestedMenuItem('sslink', {
    icon: 'link',
    text: label,
    getSubmenuItems: getItems,
  });
};

/** The menu item whose dialog edits the link, when there is one */
const findItem = (editor: Editor, link: Element): LinkMenuItem | undefined => {
  const type = readLinkElement(editor, link)?.type;
  return toolsOf.get(editor)?.menu.find((item) => item.name === type);
};

const addLinkToolbars = (editor: Editor): void => {
  editor.ui.registry.addButton('sslinkedit', {
    text: _t('TinyMCE.EDIT_LINK', 'Edit link'),
    onAction: () => {
      const link = findLink(editor);
      const item = link ? findItem(editor, link) : undefined;
      if (item) {
        toolsOf.get(editor)?.openDialog(item, true);
      }
    },
  });
  editor.ui.registry.addButton('sslinkremove', {
    text: _t('TinyMCE.REMOVE_LINK', 'Remove link'),
    onAction: () => removeLink(editor),
  });
  // Two toolbars, because the buttons of one toolbar are fixed. At most one fits a link
  const addToolbar = (name: string, items: string, hasEdit: boolean) =>
    editor.ui.registry.addContextToolbar(name, {
      // A picture in the link too, because its own toolbar keeps TinyMCE from looking above it
      predicate: (node) => {
        const link = findLink(editor);
        return (
          link !== null &&
          (node === link || (isPicture(node) && link.contains(node))) &&
          Boolean(findItem(editor, link)) === hasEdit
        );
      },
      items,
      position: 'node',
      scope: 'node',
    });
  addToolbar('sslinkedit', 'sslinkedit sslinkremove', true);
  addToolbar('sslinkremove', 'sslinkremove', false);
};

const addLinkShortcut = (editor: Editor): void => {
  const label = _t('TinyMCE.INSERT_LINK', 'Insert link');
  editor.addShortcut('Meta+K', label, () => {
    // TinyMCE has no call that opens a menu button, and only its label tells the buttons apart
    const buttons = editor.getContainer()?.querySelectorAll('button') ?? [];
    Array.from(buttons)
      .find((button) => button.getAttribute('aria-label') === label)
      ?.click();
  });
};

/** Adds `sslink` to this tinymce's PluginManager, unless the manager already holds it */
export const registerLinkPlugin = (tinymce: TinyMCE): void => {
  if (!tinymce.PluginManager.get('sslink')) {
    tinymce.PluginManager.add('sslink', (editor) => {
      addLinkMenu(editor);
      addLinkToolbars(editor);
      addLinkShortcut(editor);
    });
  }
};
