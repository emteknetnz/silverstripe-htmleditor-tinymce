const PLUGIN_NAME = 'sslink';

/**
 * Registers the sslink plugin once per page. The field gives each editor its menu and dialog opener
 * as editor.ssLinkMenu and editor.ssOpenLinkDialog(item), because the plugin factory runs inside tinymce.init().
 */
export const registerLinkPlugin = (tinymce) => {
  if (tinymce.PluginManager.get(PLUGIN_NAME)) {
    return;
  }
  tinymce.PluginManager.add(PLUGIN_NAME, (editor) => {
    editor.ui.registry.addMenuButton(PLUGIN_NAME, {
      icon: 'link',
      tooltip: 'Insert link',
      fetch: (callback) => callback((editor.ssLinkMenu || []).map((item) => ({
        type: 'menuitem',
        text: item.title,
        onAction: () => editor.ssOpenLinkDialog(item),
      }))),
    });
  });
};
