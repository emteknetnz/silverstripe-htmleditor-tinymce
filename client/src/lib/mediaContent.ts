// The changes of the content that the image dialog and "Delete image" make

import type { Editor } from 'tinymce';
import type { LinkAttributes } from './links';

export type Values = Record<string, unknown>;
export type Attributes = Record<string, string | number>;

export const PLACEMENTS = ['leftAlone', 'center', 'rightAlone', 'left', 'right'];

const WRAPPER = 'div.captionImage';

/** The name in the answer of the dialog to the attribute of the element, without `class` */
const NAMES: [string, string][] = [
  ['src', 'src'],
  ['id', 'data-id'],
  ['width', 'width'],
  ['height', 'height'],
  ['title', 'title'],
  ['alt', 'alt'],
  ['loading', 'data-loading'],
];

export const toText = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';

export const splitWords = (text: string): string[] => text.split(/\s+/).filter(Boolean);

export const readNumber = (text: string): number | null =>
  /^\d+$/.test(text) ? Number(text) : null;

const MEDIA = 'img, video, audio, iframe, input';

// A picture in a caption has no wrapper of its own: the one around it belongs to another picture
const findWrapper = (editor: Editor, node: Element): Element | null =>
  editor.dom.getParent(node, 'p.caption') ? null : editor.dom.getParent(node, WRAPPER);

// A new embed or picture never goes into one of these, because the next store of it would lose an embed
const CONTAINERS = `${WRAPPER}, div[data-shortcode="embed"]`;

/** The outermost caption wrapper or embed that holds the node */
export const findContainer = (editor: Editor, node: Node | null): Element | null => {
  const container = editor.dom.getParent(node, CONTAINERS);
  return container && (findContainer(editor, container.parentNode) ?? container);
};

const findCaption = (editor: Editor, wrapper: Element): Element | null =>
  editor.dom.select('p.caption', wrapper)[0] ?? null;

/** The pictures and other media of a caption, each with a link that it has in the caption */
const findCaptionMedia = (editor: Editor, caption: Element): Element[] => {
  const nodes = editor.dom.select(MEDIA, caption).map((node) => {
    const link = editor.dom.getParent(node, 'a[href]');
    return link && caption.contains(link) ? link : node;
  });
  return [...new Set(nodes)];
};

/** Removes the caption. The media that it holds stay in its place */
const removeCaption = (editor: Editor, wrapper: Element) => {
  const caption = findCaption(editor, wrapper);
  caption?.replaceWith(...findCaptionMedia(editor, caption));
};

const insertInParagraphAfter = (editor: Editor, wrapper: Element, node: Element) => {
  const paragraph = editor.dom.create('p');
  paragraph.append(node);
  editor.dom.insertAfter(paragraph, wrapper);
};

/** Gives the wrapper of a picture the width of the picture, which a resize by hand changes */
export const fitWrapper = (editor: Editor, picture: Element) => {
  const wrapper = findWrapper(editor, picture);
  const width = editor.dom.getAttrib(picture, 'width');
  if (wrapper && width !== '') {
    editor.dom.setStyle(wrapper, 'width', `${width}px`);
  }
};

/** The values of the image form for a picture of the content */
export const readPictureValues = (editor: Editor, picture: Element): Values => {
  const read = (name: string) => editor.dom.getAttrib(picture, name);
  const fileId = readNumber(read('data-id'));
  const wrapper = findWrapper(editor, picture);
  const classes = splitWords(read('class'));
  return {
    ...(fileId === null ? {} : { FileID: fileId }),
    Alignment: PLACEMENTS.find((name) => classes.includes(name)) ?? '',
    Width: readNumber(read('width')),
    Height: readNumber(read('height')),
    Loading: read('data-loading') === 'eager' ? 'eager' : '',
    Caption: (wrapper && findCaption(editor, wrapper)?.textContent) ?? '',
    AltText: read('alt'),
    TitleTooltip: read('title'),
  };
};

const readElementAttributes = (attributes: Attributes) =>
  Object.fromEntries(NAMES.map(([name, target]) => [target, toText(attributes[name]) || null]));

const setPlacement = (editor: Editor, element: Element, placement: string) => {
  PLACEMENTS.filter((name) => name !== placement && editor.dom.hasClass(element, name)).forEach(
    (name) => editor.dom.removeClass(element, name),
  );
  if (placement !== '' && !editor.dom.hasClass(element, placement)) {
    editor.dom.addClass(element, placement);
  }
};

const createCaption = (editor: Editor, placement: string, text: string): Element => {
  const caption = editor.dom.create('p', { class: `caption ${placement}`.trim() });
  caption.textContent = text;
  return caption;
};

/** Puts the picture, or the link around it, into a new wrapper, which never stands in a paragraph */
const addWrapper = (
  editor: Editor,
  picture: Element,
  caption: string,
  placement: string,
  width: string,
): Element => {
  const subject = editor.dom.getParent(picture, 'a[href]') ?? picture;
  const outer = findContainer(editor, subject);
  if (outer) {
    insertInParagraphAfter(editor, outer, subject);
  }
  const paragraph = editor.dom.getParent(subject, 'p');
  if (paragraph) {
    editor.dom.split(paragraph, subject);
  }
  const wrapper = editor.dom.create('div', {
    class: `captionImage ${placement}`.trim(),
    style: width === '' ? null : `width: ${width}px;`,
  });
  editor.dom.insertAfter(wrapper, subject);
  const text = createCaption(editor, placement, caption);
  wrapper.append(subject, text);
  return text;
};

/** Replaces the wrapper with a paragraph of what it holds besides the caption */
const removeWrapper = (editor: Editor, wrapper: Element) => {
  removeCaption(editor, wrapper);
  const paragraph = editor.dom.create('p');
  paragraph.append(...Array.from(wrapper.childNodes));
  editor.dom.replace(paragraph, wrapper);
};

const setCaretAfter = (editor: Editor, node: Node) => {
  const range = editor.selection.getRng();
  range.setStartAfter(node);
  range.collapse(true);
  editor.selection.setRng(range);
};

// Marks the new picture until it is found again
const PENDING = 'data-ss-new';

export const insertAtSelection = (editor: Editor, attributes: Record<string, string | null>) => {
  editor.insertContent(editor.dom.createHTML('img', { ...attributes, [PENDING]: '1' }));
  const picture = editor.dom.select(`img[${PENDING}]`).at(-1);
  if (picture) {
    editor.dom.setAttrib(picture, PENDING, null);
  }
  return picture;
};

/**
 * A new picture in the place of the selection, as one step of undo. A selection in a wrapper or in an
 * embed stays, and the picture goes after it
 */
export const insertPicture = (editor: Editor, values: Values, attributes: Attributes) => {
  const caption = toText(values.Caption);
  editor.undoManager.transact(() => {
    const wrapper =
      findContainer(editor, editor.selection.getStart()) ??
      findContainer(editor, editor.selection.getEnd());
    const given = {
      ...readElementAttributes(attributes),
      class: toText(attributes.class) || null,
      'data-shortcode': 'image',
    };
    let picture: Element | undefined;
    if (wrapper) {
      picture = editor.dom.create('img', given);
      insertInParagraphAfter(editor, wrapper, picture);
      setCaretAfter(editor, picture);
    } else {
      picture = insertAtSelection(editor, given);
    }
    if (!picture || caption === '') {
      return;
    }
    const text = addWrapper(
      editor,
      picture,
      caption,
      toText(values.Alignment),
      toText(attributes.width),
    );
    editor.selection.setCursorLocation(text.firstChild ?? text, caption.length);
  });
};

const updateClass = (editor: Editor, picture: Element, answered: string) => {
  const given = splitWords(answered);
  const current = splitWords(editor.dom.getAttrib(picture, 'class'));
  const next = [
    ...given,
    ...current.filter((name) => !given.includes(name) && !PLACEMENTS.includes(name)),
  ];
  // The same words in another order are no change
  if (next.length !== current.length || next.some((name) => !current.includes(name))) {
    editor.dom.setAttrib(picture, 'class', next.join(' '));
  }
};

const updateWrapper = (editor: Editor, picture: Element, values: Values, width: string) => {
  const text = toText(values.Caption);
  const placement = toText(values.Alignment);
  const wrapper = findWrapper(editor, picture);
  if (!wrapper) {
    if (text !== '') {
      addWrapper(editor, picture, text, placement, width);
    }
    return;
  }
  const caption = findCaption(editor, wrapper);
  if (caption && text === '') {
    removeWrapper(editor, wrapper);
    return;
  }
  setPlacement(editor, wrapper, placement);
  const style = width === '' ? '' : `${width}px`;
  if (editor.dom.getStyle(wrapper, 'width') !== style) {
    editor.dom.setStyle(wrapper, 'width', style);
  }
  if (!caption) {
    if (text !== '') {
      wrapper.append(createCaption(editor, placement, text));
    }
    return;
  }
  setPlacement(editor, caption, placement);
  // The same text keeps its markup
  if (caption.textContent !== text) {
    const media = findCaptionMedia(editor, caption);
    caption.textContent = text;
    caption.append(...media);
  }
};

/** An edit of a picture, as one step of undo. The picture is then selected */
export const updatePicture = (
  editor: Editor,
  picture: Element,
  values: Values,
  attributes: Attributes,
) => {
  editor.undoManager.transact(() => {
    editor.dom.setAttribs(picture, readElementAttributes(attributes));
    updateClass(editor, picture, toText(attributes.class));
    updateWrapper(editor, picture, values, toText(attributes.width));
  });
  editor.selection.select(picture);
};

/** Puts a link with this text in the place of a picture and of its wrapper, as one step of undo */
export const replacePictureWithLink = (
  editor: Editor,
  picture: Element,
  link: Element | null,
  attributes: LinkAttributes,
  text: string,
) => {
  editor.undoManager.transact(() => {
    const wrapper = findWrapper(editor, picture);
    const node = picture.ownerDocument.createTextNode(text);
    // A link that holds the selection is changed, so that no link is in a link
    const target = link ?? editor.dom.create('a');
    editor.dom.setAttribs(target, { ...attributes });
    if (link) {
      picture.replaceWith(node);
    } else {
      target.append(node);
      picture.replaceWith(target);
    }
    if (wrapper) {
      removeWrapper(editor, wrapper);
    }
    setCaretAfter(editor, target);
  });
};

const isEmpty = (element: Element): boolean =>
  (element.textContent ?? '').trim() === '' && element.querySelector(MEDIA) === null;

const hasOnlyPicture = (link: Element): boolean =>
  (link.textContent ?? '').trim() === '' && link.querySelectorAll(MEDIA).length === 1;

export const removeAndSetCaret = (editor: Editor, element: Element) => {
  const parent = element.parentNode;
  if (parent) {
    const index = Array.from(parent.childNodes).indexOf(element);
    editor.dom.remove(element);
    // TinyMCE puts no caret in an empty paragraph without its placeholder
    if (parent.nodeName === 'P' && !parent.hasChildNodes()) {
      parent.append(editor.dom.create('br', { 'data-mce-bogus': '1' }));
    }
    editor.selection.setCursorLocation(parent, index);
  }
};

/** Takes away the picture, a link that holds nothing else, and the wrapper with its caption */
export const deletePicture = (editor: Editor, picture: Element) => {
  editor.undoManager.transact(() => {
    const wrapper = findWrapper(editor, picture);
    const link = editor.dom.getParent(picture, 'a[href]');
    const subject = link && hasOnlyPicture(link) ? link : picture;
    if (!wrapper) {
      removeAndSetCaret(editor, subject);
      return;
    }
    editor.dom.remove(subject);
    removeCaption(editor, wrapper);
    if (isEmpty(wrapper)) {
      removeAndSetCaret(editor, wrapper);
    } else {
      removeWrapper(editor, wrapper);
    }
  });
  editor.focus();
};
