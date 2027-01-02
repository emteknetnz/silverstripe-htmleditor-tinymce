import type { TinyMCE } from 'tinymce';
import { fitWrapper } from '../mediaContent';
import { isPicture } from '../pictureElement';
import { toEditorHtml, toStoredHtml } from './convertShortcodes';

const isElement = (node: unknown): node is Element =>
  typeof node === 'object' && node !== null && 'matches' in node;

/** Adds `ssshortcodes` to this tinymce's PluginManager, unless the manager already holds it */
export const registerShortcodePlugin = (tinymce: TinyMCE): void => {
  if (!tinymce.PluginManager.get('ssshortcodes')) {
    tinymce.PluginManager.add('ssshortcodes', (editor) => {
      editor.on('ObjectResized', (event) => {
        // An element of the editor's document, which `instanceof` of this window does not know
        const target: unknown = event.target;
        if (isElement(target) && isPicture(target)) {
          fitWrapper(editor, target);
        }
      });
      // TinyMCE keeps its undo levels as `raw`, which must keep the elements
      editor.on('BeforeSetContent', (event) => {
        if (event.format === 'html') {
          event.content = toEditorHtml(event.content);
        }
      });
      editor.on('GetContent', (event) => {
        if (event.format === 'html') {
          event.content = toStoredHtml(event.content);
        }
      });
    });
  }
};
