// Turns the [image] and [embed] short codes of stored HTML into editor elements, and back

type Attributes = [string, string][];

const ATTRIBUTES = String.raw`((?:[\s,]+[\w-]+=(?:'[^']*'|"[^"]*"|[\w-]+))*)\s*\]`;

// A comment, a script, a style and a tag are matched only to be passed over, so a code in one stays
const TOKEN = new RegExp(
  [
    String.raw`<!--[\s\S]*?-->`,
    String.raw`<(script|style)\b[\s\S]*?<\/\1\s*>`,
    String.raw`<\/?[a-zA-Z](?:=\s*"[^"]*"|=\s*'[^']*'|=(?!\s*["'])|[^=>])*>`,
    String.raw`\[image(?![\w-])${ATTRIBUTES}`,
    // The content stops at another opening code, because an end tag closes the nearest one, as ShortcodeParser pairs them
    String.raw`\[embed(?![\w-])${ATTRIBUTES}((?:(?!\[embed(?![\w-]))[\s\S])*?)\[\s*\/\s*embed\s*\]`,
  ].join('|'),
  'g',
);

const ATTRIBUTE = /[\s,]+([\w-]+)=(?:'([^']*)'|"([^"]*)"|([\w-]+))/g;

/** Code name to the element's attribute, in the stored order */
const IMAGE_NAMES: [string, string][] = [
  ['src', 'src'],
  ['id', 'data-id'],
  ['width', 'width'],
  ['height', 'height'],
  ['class', 'class'],
  ['title', 'title'],
  ['alt', 'alt'],
  ['loading', 'data-loading'],
];

const EMBED_NAMES = ['url', 'thumbnail', 'class', 'width', 'height', 'caption'];

const EXTRA = 'data-shortcode-extra';

const MARKER = /\uE000(\d+)\uE001/g;

const decode = (text: string): string => {
  const area = document.createElement('textarea');
  area.innerHTML = text;
  return area.value;
};

/** The text of a piece of stored HTML, such as that of a link around the address of an old embed */
const readText = (html: string): string => {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content.textContent?.trim() ?? '';
};

const encode = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('\u00a0', '&nbsp;');

// A short code cannot escape a quote, and a PATCH turns &quot; back into "
const quote = (value: string): string => {
  const text = encode(value);
  return text.includes('"') ? `'${text.replaceAll("'", '\u2019')}'` : `"${text}"`;
};

const parseAttributes = (source: string): Map<string, string> =>
  new Map(
    Array.from(source.matchAll(ATTRIBUTE), (match) => [
      match[1] ?? '',
      decode(match[2] ?? match[3] ?? match[4] ?? ''),
    ]),
  );

// Of an inert document, so that an img here loads nothing
const createElement = (tag: string, attributes: Attributes): HTMLElement => {
  const element = document.createElement('template').content.ownerDocument.createElement(tag);
  attributes.forEach(([name, value]) => {
    if (value !== '') {
      element.setAttribute(name, value);
    }
  });
  return element;
};

const toExtra = (attributes: Map<string, string>, known: string[]): string => {
  const extra = [...attributes].filter(([name, value]) => !known.includes(name) && value !== '');
  return extra.length ? JSON.stringify(Object.fromEntries(extra)) : '';
};

const createImage = (source: string): HTMLElement => {
  const attributes = parseAttributes(source);
  return createElement('img', [
    ...IMAGE_NAMES.map(([name, target]): [string, string] => [target, attributes.get(name) ?? '']),
    ['data-shortcode', 'image'],
    [
      EXTRA,
      toExtra(
        attributes,
        IMAGE_NAMES.map(([name]) => name),
      ),
    ],
  ]);
};

const createEmbed = (source: string, content: string): HTMLElement => {
  const attributes = parseAttributes(source);
  const get = (name: string) => attributes.get(name) ?? '';
  const embed = createElement('div', [
    ['class', get('class')],
    ['data-url', get('url') || readText(content)],
    ['data-shortcode', 'embed'],
    [EXTRA, toExtra(attributes, EMBED_NAMES)],
  ]);
  const placeholder = createElement('img', [
    ['class', 'placeholder'],
    ['src', get('thumbnail')],
    ['width', get('width')],
    ['height', get('height')],
  ]);
  embed.append(placeholder);
  if (get('caption') !== '') {
    const caption = createElement('p', [['class', 'caption']]);
    caption.textContent = get('caption');
    embed.append(caption);
  }
  return embed;
};

export const toEditorHtml = (html: string): string =>
  html.replace(
    TOKEN,
    (token: string, _script, image?: string, embed?: string, content?: string) => {
      if (image !== undefined) {
        return createImage(image).outerHTML;
      }
      return embed === undefined ? token : createEmbed(embed, content ?? '').outerHTML;
    },
  );

// Pasted HTML can hold any text here, and a throw would stop every read of the editor
const parseExtra = (json: string): unknown => {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
};

const readExtra = (element: Element): Attributes => {
  const extra = parseExtra(element.getAttribute(EXTRA) ?? 'null');
  return typeof extra === 'object' && extra !== null
    ? Object.entries(extra).map(([name, value]) => [name, String(value)])
    : [];
};

const writeAttributes = (attributes: Attributes): string =>
  attributes
    .filter(([, value]) => value !== '')
    .map(([name, value]) => ` ${name}=${quote(value)}`)
    .join('');

const writeImage = (image: Element): string => {
  const attributes: Attributes = IMAGE_NAMES.map(([name, source]) => [
    name,
    image.getAttribute(source) ?? '',
  ]);
  return `[image${writeAttributes([...attributes, ...readExtra(image)])}]`;
};

/** null for an embed whose placeholder was deleted */
const writeEmbed = (embed: Element): string | null => {
  const placeholder = embed.querySelector('img.placeholder');
  if (!placeholder) {
    return null;
  }
  const url = embed.getAttribute('data-url') ?? '';
  const attributes: Attributes = [
    ['url', url],
    ['thumbnail', placeholder.getAttribute('src') ?? ''],
    ['class', embed.getAttribute('class') ?? ''],
    ['width', placeholder.getAttribute('width') ?? ''],
    ['height', placeholder.getAttribute('height') ?? ''],
    ['caption', embed.querySelector('p.caption')?.textContent ?? ''],
    ...readExtra(embed),
  ];
  return `[embed${writeAttributes(attributes)}]${encode(url)}[/embed]`;
};

export const toStoredHtml = (html: string): string => {
  if (!html.includes('data-shortcode')) {
    return html;
  }
  const template = document.createElement('template');
  template.innerHTML = html;
  const elements = template.content.querySelectorAll(
    'img[data-shortcode="image"], div[data-shortcode="embed"]',
  );
  if (!elements.length) {
    return html;
  }
  // A code set as a text would be encoded a second time, so a marker holds its place
  const codes: string[] = [];
  elements.forEach((element) => {
    const code = element.tagName === 'IMG' ? writeImage(element) : writeEmbed(element);
    if (code === null) {
      ['data-url', 'data-shortcode', EXTRA].forEach((name) => element.removeAttribute(name));
    } else {
      element.replaceWith(`\uE000${codes.push(code) - 1}\uE001`);
    }
  });
  return template.innerHTML.replace(MARKER, (_marker, index: string) => codes[Number(index)] ?? '');
};
