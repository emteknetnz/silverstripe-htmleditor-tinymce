import { expect, test } from 'vitest';
import { buildLinkAttributes, readLink, type LinkAttributes } from '../links';

const only = (href: string): LinkAttributes => ({ href, title: null, target: null, rel: null });

const words = (rel: string | null) => (rel === null ? null : rel.split(/\s+/).sort());

const EXTERNAL = 'https://example.com/a?b=1';

test.each([
  { name: 'internal', type: 'internal', values: { PageID: 5 }, href: '[sitetree_link,id=5]' },
  {
    name: 'internal with a string ID',
    type: 'internal',
    values: { PageID: '5' },
    href: '[sitetree_link,id=5]',
  },
  {
    name: 'anchor',
    type: 'anchor',
    values: { PageID: 5, Anchor: 'top' },
    href: '[sitetree_link,id=5]#top',
  },
  {
    name: 'anchor with no anchor',
    type: 'anchor',
    values: { PageID: 5, Anchor: '' },
    href: '[sitetree_link,id=5]',
  },
  { name: 'external', type: 'external', values: { Link: EXTERNAL, Anchor: '' }, href: EXTERNAL },
  {
    name: 'external with an anchor',
    type: 'external',
    values: { Link: EXTERNAL, Anchor: 'top' },
    href: `${EXTERNAL}#top`,
  },
  {
    name: 'email',
    type: 'email',
    values: { Link: 'ann@example.com', Subject: '' },
    href: 'mailto:ann@example.com',
  },
  {
    name: 'email with a subject',
    type: 'email',
    values: { Link: 'ann@example.com', Subject: 'Hi & bye?' },
    href: 'mailto:ann@example.com?subject=Hi%20%26%20bye%3F',
  },
  {
    name: 'phone',
    type: 'phone',
    values: { Link: '+64 21 555 0100' },
    href: 'tel:+64 21 555 0100',
  },
])('buildLinkAttributes makes the href of $name', ({ type, values, href }) => {
  const withTarget = ['internal', 'anchor', 'external'].includes(type);
  const all = { ...values, Description: '', ...(withTarget ? { TargetBlank: false } : {}) };
  expect(buildLinkAttributes(type, all)).toEqual(only(href));
});

test.each([
  {
    name: 'an anchor with one #',
    type: 'external',
    values: { Link: 'https://example.com', Anchor: '#top' },
    href: 'https://example.com#top',
  },
  {
    name: 'an anchor with two #',
    type: 'external',
    values: { Link: 'https://example.com', Anchor: '##top' },
    href: 'https://example.com#top',
  },
  {
    name: 'an anchor that is only #',
    type: 'external',
    values: { Link: 'https://example.com', Anchor: '#' },
    href: 'https://example.com',
  },
  {
    name: 'a # inside an anchor',
    type: 'external',
    values: { Link: 'https://example.com', Anchor: 'a#b' },
    href: 'https://example.com#a#b',
  },
  {
    name: 'a page anchor with two #',
    type: 'anchor',
    values: { PageID: 5, Anchor: '##top' },
    href: '[sitetree_link,id=5]#top',
  },
  {
    name: 'a page anchor that is only #',
    type: 'anchor',
    values: { PageID: 5, Anchor: '#' },
    href: '[sitetree_link,id=5]',
  },
  {
    name: 'a typed mailto:',
    type: 'email',
    values: { Link: 'mailto:ann@example.com' },
    href: 'mailto:ann@example.com',
  },
  {
    name: 'a typed tel:',
    type: 'phone',
    values: { Link: 'tel:+64215550100' },
    href: 'tel:+64215550100',
  },
])('a typed prefix is not doubled: $name', ({ type, values, href }) => {
  expect(buildLinkAttributes(type, values).href).toBe(href);
});

const PAGE_TYPES = [
  { type: 'internal', base: { PageID: 5 } },
  { type: 'anchor', base: { PageID: 5, Anchor: 'top' } },
  { type: 'external', base: { Link: 'https://example.com', Anchor: '' } },
];

test.each(PAGE_TYPES)(
  'title follows Description and target follows TargetBlank for $type',
  ({ type, base }) => {
    expect(buildLinkAttributes(type, { ...base, Description: 'Docs' }).title).toBe('Docs');
    [{ Description: '' }, { Description: null }, {}].forEach((values) => {
      expect(buildLinkAttributes(type, { ...base, ...values }).title).toBeNull();
    });
    [true, 1].forEach((TargetBlank) => {
      const built = buildLinkAttributes(type, { ...base, TargetBlank });
      expect(built.target).toBe('_blank');
      expect(words(built.rel)).toEqual(['noopener', 'noreferrer']);
    });
    [{ TargetBlank: false }, { TargetBlank: 0 }, { TargetBlank: null }, {}].forEach((values) => {
      const built = buildLinkAttributes(type, { ...base, ...values });
      expect(built.target).toBeNull();
      expect(built.rel).toBeNull();
    });
  },
);

test.each([
  { name: 'Anchor of an external link', type: 'external', key: 'Anchor' },
  { name: 'Subject of an email link', type: 'email', key: 'Subject' },
])('a null $name gives the same href as an empty one', ({ type, key }) => {
  const base = { Link: 'x' };
  const href = buildLinkAttributes(type, { ...base, [key]: null }).href;
  expect(href).toBe(buildLinkAttributes(type, { ...base, [key]: '' }).href);
  expect(href).not.toMatch(/[#?]|null/);
});

test.each([
  { isOn: true, current: 'nofollow', rel: ['nofollow', 'noopener', 'noreferrer'] },
  { isOn: true, current: 'noopener nofollow', rel: ['nofollow', 'noopener', 'noreferrer'] },
  { isOn: true, current: null, rel: ['noopener', 'noreferrer'] },
  { isOn: true, current: '', rel: ['noopener', 'noreferrer'] },
  { isOn: false, current: 'nofollow noopener noreferrer', rel: ['nofollow'] },
  { isOn: false, current: 'noopener noreferrer', rel: null },
  { isOn: false, current: '', rel: null },
  { isOn: false, current: null, rel: null },
])('rel with TargetBlank $isOn and the current rel $current', ({ isOn, current, rel }) => {
  const values = { Link: 'https://example.com', TargetBlank: isOn };
  expect(words(buildLinkAttributes('external', values, current).rel)).toEqual(rel);
});

test.each(['email', 'phone'])('a %s link never opens a window', (type) => {
  const values = { Link: 'x', TargetBlank: true };
  const fresh = buildLinkAttributes(type, values, null);
  expect(fresh.target).toBeNull();
  expect(fresh.rel).toBeNull();
  const edited = buildLinkAttributes(type, values, 'nofollow noopener noreferrer');
  expect(edited.target).toBeNull();
  expect(edited.rel).toBe('nofollow');
});

test.each(['chapter', 'file', '', 'constructor'])('the type "%s" is an error', (type) => {
  const build = () => buildLinkAttributes(type, { Link: 'x', PageID: 5 });
  expect(build).toThrow(Error);
  expect(build).toThrow(type);
});

const INTERNAL_VALUES = { PageID: 5, Description: '', TargetBlank: false };
const external = (Link: string, Anchor: string) => ({
  type: 'external',
  values: { Link, Anchor, Description: '', TargetBlank: false },
});
const email = (Subject: string) => ({
  type: 'email',
  values: { Link: 'ann@example.com', Subject, Description: '' },
});

test.each([
  ...[
    '[sitetree_link,id=5]',
    '[sitetree_link id=5]',
    '[sitetree_link,id="5"]',
    "[sitetree_link id='5']",
  ].map((href) => ({ href, expected: { type: 'internal', values: INTERNAL_VALUES } })),
  ...['[sitetree_link,id=5]#top', '[sitetree_link id="5"]#top'].map((href) => ({
    href,
    expected: { type: 'anchor', values: { ...INTERNAL_VALUES, Anchor: 'top' } },
  })),
  { href: EXTERNAL, expected: external(EXTERNAL, '') },
  { href: 'https://example.com/a#b#c', expected: external('https://example.com/a', 'b#c') },
  { href: '/about-us#team', expected: external('/about-us', 'team') },
  { href: 'about-us', expected: external('about-us', '') },
  { href: '#top', expected: external('', 'top') },
  { href: 'mailto:ann@example.com', expected: email('') },
  { href: 'mailto:ann@example.com?subject=Hi%20%26%20bye%3F', expected: email('Hi & bye?') },
  {
    href: 'tel:+64 21 555 0100',
    expected: { type: 'phone', values: { Link: '+64 21 555 0100', Description: '' } },
  },
])('readLink gives the type and values of $href', ({ href, expected }) => {
  expect(readLink({ href, title: null, target: null })).toEqual(expected);
});

test.each([
  { target: '_blank', isBlank: true },
  { target: '_self', isBlank: false },
])('readLink reads the title and the target $target', ({ target, isBlank }) => {
  const link = readLink({ href: 'https://example.com', title: 'Docs', target });
  expect(link?.values).toEqual({
    Link: 'https://example.com',
    Anchor: '',
    Description: 'Docs',
    TargetBlank: isBlank,
  });
});

test('readLink keeps a subject that cannot be decoded', () => {
  const href = 'mailto:ann@example.com?subject=100%';
  expect(readLink({ href, title: null, target: null })).toEqual(email('100%'));
});

test.each(['[file_link,id=3]', '[file_link id=3]', '[file_link,id=3]#x'])(
  'readLink gives no type for %s',
  (href) => {
    expect(readLink({ href, title: null, target: null })).toBeNull();
  },
);

const WINDOW = { title: 'Docs', target: '_blank', rel: 'noopener noreferrer' };
const NONE = { title: null, target: null, rel: null };
const TITLED = { title: 'Docs', target: null, rel: null };

test.each([
  ...[
    '[sitetree_link,id=5]',
    '[sitetree_link,id=5]#top',
    'https://example.com/a?b=1#b#c',
    '/about-us',
  ].flatMap((href) => [
    { href, ...WINDOW },
    { href, ...NONE },
  ]),
  { href: 'mailto:ann@example.com?subject=Hi%20%26%20bye%3F', ...TITLED },
  { href: 'tel:+64 21 555 0100', ...TITLED },
])('a link read and built again is the same link: $href with title $title', (link) => {
  const read = readLink(link);
  if (!read) {
    throw new Error(`readLink gave null for ${link.href}`);
  }
  const built = buildLinkAttributes(read.type, read.values, link.rel);
  expect({ ...built, rel: words(built.rel) }).toEqual({ ...link, rel: words(link.rel) });
});
