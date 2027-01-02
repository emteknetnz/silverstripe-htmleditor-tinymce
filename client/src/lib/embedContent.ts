// The changes of the content that the embed dialog and "Delete media" make

import type { Editor } from 'tinymce';
import {
  findContainer,
  insertAtSelection,
  PLACEMENTS,
  readNumber,
  removeAndSetCaret,
  splitWords,
  toText,
  type Attributes,
  type Values,
} from './mediaContent';
import { toStoredHtml } from './shortcodes/convertShortcodes';

export const EMBED = 'div[data-shortcode="embed"]';

const TEXT_BLOCKS = 'p, h1, h2, h3, h4, h5, h6';

const EXTRA = 'data-shortcode-extra';

/** A `div` whose placeholder was deleted is no embed */
export const isEmbed = (node: Element): boolean =>
  node.matches(EMBED) && node.querySelector('img.placeholder') !== null;

/** The embed that holds all of the selection */
export const findEmbed = (editor: Editor): Element | null => {
  const embed = editor.dom.getParent(editor.selection.getNode(), EMBED);
  return embed && isEmbed(embed) ? embed : null;
};

/** The values of the embed dialog for an embed of the content */
export const readEmbedValues = (editor: Editor, embed: Element): Values => {
  const placeholder = embed.querySelector('img.placeholder');
  const read = (name: string) => (placeholder ? editor.dom.getAttrib(placeholder, name) : '');
  const classes = splitWords(editor.dom.getAttrib(embed, 'class'));
  return {
    Url: editor.dom.getAttrib(embed, 'data-url'),
    PreviewUrl: read('src'),
    CaptionText: embed.querySelector('p.caption')?.textContent ?? '',
    Placement: PLACEMENTS.find((name) => classes.includes(name)) ?? '',
    Width: readNumber(read('width')),
    Height: readNumber(read('height')),
  };
};

const createEmbed = (
  editor: Editor,
  attributes: Attributes,
  className: string,
  extra: string | null,
): Element => {
  const read = (name: string) => toText(attributes[name]) || null;
  const embed = editor.dom.create('div', {
    class: className || null,
    'data-url': read('url'),
    'data-shortcode': 'embed',
    [EXTRA]: extra,
  });
  embed.append(
    editor.dom.create('img', {
      class: 'placeholder',
      src: read('thumbnail'),
      width: read('width'),
      height: read('height'),
    }),
  );
  const text = read('caption');
  if (text !== null) {
    const caption = editor.dom.create('p', { class: 'caption' });
    caption.textContent = text;
    embed.append(caption);
  }
  return embed;
};

/** Puts the caret after the embed, in an empty paragraph when no text block follows it */
const setCaretBelow = (editor: Editor, embed: Element) => {
  let next = embed.nextElementSibling;
  if (!next?.matches(TEXT_BLOCKS)) {
    next = editor.dom.create('p', {}, '<br data-mce-bogus="1">');
    editor.dom.insertAfter(next, embed);
  }
  editor.selection.setCursorLocation(next, 0);
};

/** Puts the caret in a new paragraph after an embed, where what is inserted leaves the embed whole */
export const setCaretInNewParagraph = (editor: Editor, embed: Element) => {
  const paragraph = editor.dom.create('p', {}, '<br data-mce-bogus="1">');
  editor.dom.insertAfter(paragraph, embed);
  editor.selection.setCursorLocation(paragraph, 0);
};

/**
 * A new embed in the place of the selection, as one step of undo. A selection in an embed or in the
 * wrapper of an image stays, and the embed goes after it
 */
export const insertEmbed = (editor: Editor, attributes: Attributes) => {
  editor.undoManager.transact(() => {
    const container =
      findContainer(editor, editor.selection.getStart()) ??
      findContainer(editor, editor.selection.getEnd());
    const embed = createEmbed(editor, attributes, toText(attributes.class), null);
    if (container) {
      editor.dom.insertAfter(embed, container);
    } else {
      // An img marks the place, so that the caption never goes through the parser of the content
      const marker = insertAtSelection(editor, {});
      if (!marker) {
        return;
      }
      const block = editor.dom.getParent(marker, TEXT_BLOCKS);
      if (block) {
        editor.dom.split(block, marker);
      }
      marker.replaceWith(embed);
    }
    setCaretBelow(editor, embed);
  });
};

/** The classes of the answer, then those of the embed that the dialog does not know */
const mergeClasses = (current: string, answered: string): string => {
  const given = splitWords(answered);
  const old = splitWords(current);
  const next = [
    ...given,
    ...old.filter((name) => !given.includes(name) && !PLACEMENTS.includes(name)),
  ];
  // The same words in another order are no change
  const isSame = next.length === old.length && next.every((name) => old.includes(name));
  return isSame ? current : next.join(' ');
};

/** An edit of an embed, as one step of undo. The embed is then selected */
export const updateEmbed = (editor: Editor, embed: Element, attributes: Attributes) => {
  const className = mergeClasses(editor.dom.getAttrib(embed, 'class'), toText(attributes.class));
  const next = createEmbed(editor, attributes, className, embed.getAttribute(EXTRA));
  // The stored forms, because the editor adds attributes of its own to the elements
  if (toStoredHtml(next.outerHTML) === toStoredHtml(embed.outerHTML)) {
    editor.selection.select(embed);
    return;
  }
  editor.undoManager.transact(() => {
    embed.replaceWith(next);
  });
  editor.selection.select(next);
};

/** Takes away the embed with its caption, as one step of undo */
export const deleteEmbed = (editor: Editor, embed: Element) => {
  editor.undoManager.transact(() => {
    removeAndSetCaret(editor, embed);
    const body = editor.getBody();
    if (!body.hasChildNodes()) {
      const paragraph = editor.dom.create('p', {}, '<br data-mce-bogus="1">');
      body.append(paragraph);
      editor.selection.setCursorLocation(paragraph, 0);
    }
  });
  editor.focus();
};
