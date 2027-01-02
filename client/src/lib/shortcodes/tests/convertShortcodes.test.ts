/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { expect, test } from 'vitest';
import { toEditorHtml, toStoredHtml } from '../convertShortcodes';

const IMAGE =
  '[image src="/assets/a.png" id="5" width="600" height="400" class="leftAlone ss-htmleditorfield-file image" title="T" alt="A" loading="eager"]';

const EMBED =
  '[embed url="https://example.com/v?a=1&amp;b=2" thumbnail="/p.png" class="leftAlone ss-htmleditorfield-file embed" width="480" height="270" caption="C"]https://example.com/v?a=1&amp;b=2[/embed]';

const parse = (html: string): DocumentFragment => {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
};

const attributesOf = (element: Element | null | undefined): Record<string, string> =>
  Object.fromEntries(Array.from(element?.attributes ?? [], ({ name, value }) => [name, value]));

const roundTrip = (html: string): string => toStoredHtml(toEditorHtml(html));

test('an image code becomes an img, and the img becomes the code', () => {
  const editorHtml = toEditorHtml(`<p>x ${IMAGE} y</p>`);
  const content = parse(editorHtml);
  expect(content.querySelectorAll('img')).toHaveLength(1);
  expect(attributesOf(content.querySelector('img'))).toEqual({
    src: '/assets/a.png',
    width: '600',
    height: '400',
    class: 'leftAlone ss-htmleditorfield-file image',
    title: 'T',
    alt: 'A',
    'data-id': '5',
    'data-loading': 'eager',
    'data-shortcode': 'image',
  });
  expect(content.textContent).toBe('x  y');
  expect(toStoredHtml(editorHtml)).toBe(`<p>x ${IMAGE} y</p>`);
});

test('an embed code becomes a div with a placeholder and a caption, and back', () => {
  const editorHtml = toEditorHtml(EMBED);
  const content = parse(editorHtml);
  expect(content.children).toHaveLength(1);
  const embed = content.children[0];
  expect(embed?.tagName).toBe('DIV');
  expect(attributesOf(embed)).toEqual({
    class: 'leftAlone ss-htmleditorfield-file embed',
    'data-url': 'https://example.com/v?a=1&b=2',
    'data-shortcode': 'embed',
  });
  const children = Array.from(embed?.children ?? []);
  expect(children.map((child) => child.tagName)).toEqual(['IMG', 'P']);
  expect(attributesOf(children[0])).toEqual({
    class: 'placeholder',
    src: '/p.png',
    width: '480',
    height: '270',
  });
  expect(attributesOf(children[1])).toEqual({ class: 'caption' });
  expect(children[1]?.textContent).toBe('C');
  expect(toStoredHtml(editorHtml)).toBe(EMBED);
});

test.each([
  {
    name: 'an image as TinyMCE gives it back',
    html: '<p>a <img class="c" title="T" src="/a.png" alt="A &amp; &eacute;" width="6" height="4" data-id="5" data-loading="eager" data-shortcode="image"> b</p>',
    expected:
      '<p>a [image src="/a.png" id="5" width="6" height="4" class="c" title="T" alt="A &amp; \u00e9" loading="eager"] b</p>',
  },
  {
    name: 'an image with the empty alt that TinyMCE adds',
    html: '<p><img src="/a.png" alt="" data-id="5" data-shortcode="image"></p>',
    expected: '<p>[image src="/a.png" id="5"]</p>',
  },
  {
    name: 'an embed with the line breaks that TinyMCE adds',
    html: '<div class="c" data-url="u" data-shortcode="embed"><img class="placeholder" src="/p.png" alt="" width="50%">\n<p class="caption">C</p>\n</div>',
    expected: '[embed url="u" thumbnail="/p.png" class="c" width="50%" caption="C"]u[/embed]',
  },
])("the editor's own rewriting gives the code for $name", ({ html, expected }) => {
  expect(toStoredHtml(html)).toBe(expected);
});

const TEXTS = [
  { name: 'an ampersand', text: 'a & b', quoted: '"a &amp; b"' },
  { name: 'angle brackets', text: '<b>x</b>', quoted: '"&lt;b&gt;x&lt;/b&gt;"' },
  { name: 'double quotes', text: 'say "hi"', quoted: '\'say "hi"\'' },
  { name: 'a single quote', text: "it's", quoted: '"it\'s"' },
  {
    name: 'both kinds of quotes',
    text: '"it\'s"',
    quoted: '\'"it\u2019s"\'',
    decoded: '"it\u2019s"',
  },
  { name: 'dollar signs', text: '$& and $1 and $$', quoted: '"$&amp; and $1 and $$"' },
  { name: 'a no-break space', text: 'a\u00a0b', quoted: '"a&nbsp;b"' },
  {
    name: 'brackets and another code',
    text: 'a ] b [image id="9"]',
    quoted: '\'a ] b [image id="9"]\'',
  },
];

const createImage = (name: string, value: string): Element => {
  const image = document.createElement('img');
  image.setAttribute('data-id', '5');
  image.setAttribute('data-shortcode', 'image');
  image.setAttribute(name, value);
  return image;
};

const PLACES = [
  {
    place: 'the title of an image',
    build: (text: string) => createImage('title', text),
    code: (quoted: string) => `[image id="5" title=${quoted}]`,
    read: (content: DocumentFragment) => content.querySelector('img')?.getAttribute('title'),
  },
  {
    place: 'the alt of an image',
    build: (text: string) => createImage('alt', text),
    code: (quoted: string) => `[image id="5" alt=${quoted}]`,
    read: (content: DocumentFragment) => content.querySelector('img')?.getAttribute('alt'),
  },
  {
    place: 'the caption of an embed',
    build: (text: string) => {
      const embed = document.createElement('div');
      embed.setAttribute('data-url', 'u');
      embed.setAttribute('data-shortcode', 'embed');
      const placeholder = document.createElement('img');
      placeholder.setAttribute('class', 'placeholder');
      const caption = document.createElement('p');
      caption.setAttribute('class', 'caption');
      caption.textContent = text;
      embed.append(placeholder, caption);
      return embed;
    },
    code: (quoted: string) => `[embed url="u" caption=${quoted}]u[/embed]`,
    read: (content: DocumentFragment) => content.querySelector('p.caption')?.textContent,
  },
  {
    place: 'an unknown attribute',
    build: (text: string) => createImage('data-shortcode-extra', JSON.stringify({ foo: text })),
    code: (quoted: string) => `[image id="5" foo=${quoted}]`,
    read: (content: DocumentFragment): unknown => {
      const extra = content.querySelector('img')?.getAttribute('data-shortcode-extra');
      const parsed: unknown = JSON.parse(extra ?? 'null');
      return typeof parsed === 'object' && parsed !== null && 'foo' in parsed ? parsed.foo : null;
    },
  },
];

const TEXT_ROWS = PLACES.flatMap((place) => TEXTS.map((row) => ({ ...place, ...row })));

test.each(TEXT_ROWS)('$place with $name goes out encoded', ({ build, code, text, quoted }) => {
  expect(toStoredHtml(build(text).outerHTML)).toBe(code(quoted));
});

test.each(TEXT_ROWS)('$place with $name comes in decoded', (row) => {
  const content = parse(toEditorHtml(row.code(row.quoted)));
  expect(content.querySelectorAll('[data-shortcode]')).toHaveLength(1);
  expect(row.read(content)).toBe('decoded' in row ? row.decoded : row.text);
});

test.each([
  { name: 'double quotes', written: 'a &quot;b&quot;', alt: 'a "b"' },
  { name: 'a single quote', written: 'it&#039;s', alt: "it's" },
  { name: 'a named entity', written: 'caf&eacute;', alt: 'caf\u00e9' },
  { name: 'an encoded reference', written: '&amp;lt;', alt: '&lt;' },
])('a reference of older content is decoded once for $name', ({ written, alt }) => {
  const content = parse(toEditorHtml(`[image id="5" alt="${written}"]`));
  expect(content.querySelector('img')?.getAttribute('alt')).toBe(alt);
});

test.each([
  {
    name: 'attributes in another order',
    input: '[image alt="A" id="5" src="/a.png"]',
    expected: '[image src="/a.png" id="5" alt="A"]',
  },
  {
    name: 'single quotes',
    input: "[image id='5' alt='A b']",
    expected: '[image id="5" alt="A b"]',
  },
  { name: 'no quotes', input: '[image id=5 width=600]', expected: '[image id="5" width="600"]' },
  {
    name: 'commas',
    input: '[image,src="/a.png",id=\'5\']',
    expected: '[image src="/a.png" id="5"]',
  },
  { name: 'an empty value', input: '[image id="5" alt=""]', expected: '[image id="5"]' },
  { name: 'no class', input: '[image id="5"]', expected: '[image id="5"]' },
  {
    name: 'unknown attributes of an image',
    input: '[image foo="x" id="5" data-bar=\'y "z"\']',
    expected: '[image id="5" foo="x" data-bar=\'y "z"\']',
  },
  {
    name: 'an unknown attribute of an embed',
    input: '[embed foo="x" url="u"]u[/embed]',
    expected: '[embed url="u" foo="x"]u[/embed]',
  },
  {
    name: 'an old embed',
    input: '[embed width=480 height=270]https://example.com/v[/embed]',
    expected:
      '[embed url="https://example.com/v" width="480" height="270"]https://example.com/v[/embed]',
  },
])('a code written with $name is stored in the stored form', ({ input, expected }) => {
  expect(roundTrip(input)).toBe(expected);
});

test.each([
  {
    name: 'two equal image codes',
    html: '<p>[image id="5"] and [image id="5"]</p>',
    count: 2,
    inside: null,
  },
  {
    name: 'two equal embed codes',
    html: '[embed url="u"]u[/embed][embed url="u"]u[/embed]',
    count: 2,
    inside: null,
  },
  {
    name: 'an image and an embed',
    html: '<p>[image id="5"]</p>[embed url="u"]u[/embed]',
    count: 2,
    inside: null,
  },
  {
    name: 'an image inside a link',
    html: '<p><a href="[sitetree_link,id=3]">[image id="5"]</a></p>',
    count: 1,
    inside: 'a > img[data-shortcode]',
  },
  {
    name: 'an image with a caption',
    html: '<div class="captionImage leftAlone" style="width: 600px;">[image src="/a.png" id="5"]<p class="caption leftAlone">C</p></div>',
    count: 1,
    inside: 'div.captionImage > img[data-shortcode]',
  },
  {
    name: 'a code in a caption',
    html: '<div class="captionImage">[image id="5"]<p class="caption">see [image id="6"]</p></div>',
    count: 2,
    inside: null,
  },
])('codes keep their places for $name', ({ html, count, inside }) => {
  const content = parse(toEditorHtml(html));
  expect(content.querySelectorAll('[data-shortcode]')).toHaveLength(count);
  if (inside !== null) {
    expect(content.querySelector(inside)).not.toBeNull();
  }
  expect(roundTrip(html)).toBe(html);
});

test('the HTML beside a code stays, and a code outside the text is not turned', () => {
  const html = `<!-- first [image id="1"] --><p title='[image id="2"]'>a&nbsp;b [image id="5"]</p><script>if (1 < 2 && x) { y('[image id="3"]'); }</script><p>end</p>`;
  const withoutTitle = (value: string) =>
    value.replace(/title='\[image id="2"\]'|title="\[image id=&quot;2&quot;\]"/g, 'title=Q');
  const content = parse(toEditorHtml(html));
  expect(content.querySelectorAll('[data-shortcode]')).toHaveLength(1);
  expect(content.querySelector('[data-shortcode]')?.getAttribute('data-id')).toBe('5');
  expect(withoutTitle(roundTrip(html))).toBe(withoutTitle(html));
});

test.each([
  { name: 'the empty string', html: '' },
  {
    name: 'HTML in an unusual form',
    html: '<P CLASS=x>A<br />&copy;&nbsp;B</P><!-- c --><script>a && b</script>',
  },
  { name: 'an img that is no code', html: '<p><img src=\'/a.png\' data-id="5"></p>' },
  { name: 'text that looks like a code', html: '<p>[imagex id="5"] [other id="1"] [image</p>' },
  { name: 'an embed with no end', html: '<p>[embed url="u"] with no end</p>' },
  { name: 'a link code', html: "<p><a href='[file_link,id=5]'>x</a></p>" },
])('HTML with nothing to turn comes back byte for byte for $name', ({ html }) => {
  expect(toEditorHtml(html)).toBe(html);
  expect(toStoredHtml(html)).toBe(html);
});

test('an embed with no end tag does not take the content up to the next end tag', () => {
  const html =
    '<p>[embed url="a"]</p><p>Important text</p><p>[image id="5"]</p>[embed url="b"]b[/embed]';
  const content = parse(toEditorHtml(html));
  expect(content.querySelectorAll('div[data-shortcode="embed"]')).toHaveLength(1);
  expect(content.querySelector('div[data-shortcode="embed"]')?.getAttribute('data-url')).toBe('b');
  expect(content.textContent).toContain('Important text');
  expect(content.querySelectorAll('img[data-shortcode="image"]')).toHaveLength(1);
  expect(roundTrip(html)).toBe(html);
});

test('an embed whose placeholder is gone is a plain div', () => {
  const html =
    '<div class="left embed" data-url="u" data-shortcode="embed" data-shortcode-extra="{&quot;foo&quot;:&quot;x&quot;}"><p class="caption">C</p></div>';
  expect(toStoredHtml(html)).toBe('<div class="left embed"><p class="caption">C</p></div>');
});

test('an extra attribute that is no JSON is left out, and the code is still written', () => {
  const img = '<img src="/a.png" data-id="5" data-shortcode="image" data-shortcode-extra="oops">';
  expect(toStoredHtml(`<p>${img}</p>`)).toBe('<p>[image src="/a.png" id="5"]</p>');
  const embed =
    '<div data-url="https://example.com/v" data-shortcode="embed" data-shortcode-extra="{"><img class="placeholder"></div>';
  expect(toStoredHtml(embed)).toBe(
    '[embed url="https://example.com/v"]https://example.com/v[/embed]',
  );
});

test('an old embed with a link as its content takes the text of the link as its address', () => {
  const address = 'https://example.com/v?a=1&amp;b=2';
  const code = `[embed width="200"]<a href="${address}">${address}</a>[/embed]`;
  expect(roundTrip(code)).toBe(`[embed url="${address}" width="200"]${address}[/embed]`);
});
