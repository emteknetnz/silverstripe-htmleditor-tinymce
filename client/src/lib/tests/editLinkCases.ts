/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import type { FakeEditor } from '../../fields/tests/tinymceHarness';
import { ALL_ITEMS } from './editLinkHarness';
import {
  BLANK,
  caretIn,
  external,
  IMAGE,
  LINKED,
  linkTo,
  NESTED,
  URL_A,
  URL_B,
} from './editLinkSetup';
import {
  EMAIL_ITEM,
  EXTERNAL_ITEM,
  getElement,
  getTextNode,
  PHONE_ITEM,
  selectText,
} from './linkHarness';
import { ANCHOR_ITEM, INTERNAL_ITEM } from './pageLinkHarness';

export const PAGE_QUERY = [['context[itemID]', '5']];

export const TYPE_ROWS = [
  {
    name: 'internal',
    item: INTERNAL_ITEM,
    before: 'href="[sitetree_link,id=5]" title="Old"',
    picker: '#5',
    fields: { 'Link description': 'Old' },
    isTicked: false,
    change: ['Link description', 'New'],
    answer: { PageID: 5, Description: 'New', TargetBlank: 1 },
    sent: { PageID: 5, Description: 'New', TargetBlank: false },
    after: { href: '[sitetree_link,id=5]', title: 'New', ...BLANK },
    query: PAGE_QUERY,
  },
  {
    name: 'anchor',
    item: ANCHOR_ITEM,
    before: 'href="[sitetree_link,id=5]#team" title="Old"',
    picker: '#5',
    fields: { Anchor: 'team', 'Link description': 'Old' },
    isTicked: null,
    change: ['Anchor', 'staff'],
    answer: { PageID: 5, Anchor: 'staff', Description: 'Old', TargetBlank: null },
    sent: { PageID: 5, Anchor: 'staff', Description: 'Old', TargetBlank: false },
    after: { href: '[sitetree_link,id=5]#staff', title: 'Old' },
    query: PAGE_QUERY,
  },
  {
    name: 'external',
    item: EXTERNAL_ITEM,
    before: `href="${URL_A}#top" title="Old" target="_blank" rel="noopener noreferrer"`,
    picker: null,
    fields: { URL: URL_A, Anchor: 'top', 'Link description': 'Old' },
    isTicked: true,
    change: ['URL', URL_B],
    answer: { Link: URL_B, Anchor: 'top', Description: 'Old', TargetBlank: 1 },
    sent: { Link: URL_B, Anchor: 'top', Description: 'Old', TargetBlank: true },
    after: { href: `${URL_B}#top`, title: 'Old', ...BLANK },
    query: [],
  },
  {
    name: 'email',
    item: EMAIL_ITEM,
    before: 'href="mailto:ann@example.com?subject=Hi%20%26%20bye" title="Old"',
    picker: null,
    fields: { 'Email address': 'ann@example.com', Subject: 'Hi & bye', 'Link description': 'Old' },
    isTicked: null,
    change: ['Subject', 'Hello'],
    answer: { Link: 'ann@example.com', Subject: 'Hello', Description: 'Old' },
    sent: { Link: 'ann@example.com', Subject: 'Hello', Description: 'Old' },
    after: { href: 'mailto:ann@example.com?subject=Hello', title: 'Old' },
    query: [],
  },
  {
    name: 'phone',
    item: PHONE_ITEM,
    before: 'href="tel:+64 21 555 0100" title="Old"',
    picker: null,
    fields: { Phone: '+64 21 555 0100', 'Link description': 'Old' },
    isTicked: null,
    change: ['Phone', '+64 21 555 0199'],
    answer: { Link: '+64 21 555 0199', Description: 'Old' },
    sent: { Link: '+64 21 555 0199', Description: 'Old' },
    after: { href: 'tel:+64 21 555 0199', title: 'Old' },
    query: [],
  },
];

export const INSIDE_ROWS = [
  {
    name: 'a caret in an element',
    content: NESTED,
    select: (fake: FakeEditor) => caretIn(fake, 'Bold', 2),
    caret: ['Bold', 2],
  },
  {
    name: 'a part of the text',
    content: NESTED,
    select: (fake: FakeEditor) => selectText(fake, 'Bol'),
    caret: null,
  },
  {
    name: 'an image',
    content: IMAGE,
    select: (fake: FakeEditor) => fake.selection.select(getElement(fake, 'img')),
    caret: null,
  },
];

const BOTH = ['Edit link', 'Remove link'];
const REMOVE = ['Remove link'];
export const inLink = (fake: FakeEditor) => caretIn(fake, 'Two');
const acrossStart = (fake: FakeEditor) => {
  const range = fake.selection.getRng();
  range.setStart(getTextNode(fake, 'One'), 1);
  range.setEnd(getTextNode(fake, 'Two'), 2);
  fake.selection.setRng(range);
};

export const TOOLBAR_ROWS = [
  ...[
    '[sitetree_link,id=5]',
    '[sitetree_link,id=5]#team',
    URL_A,
    'mailto:ann@example.com',
    'tel:+64 21 555 0100',
    '/about-us',
  ].map((href) => ({
    name: `a link to ${href}`,
    content: linkTo(href),
    items: ALL_ITEMS,
    select: inLink,
    texts: BOTH,
  })),
  {
    name: 'a file link',
    content: linkTo('[file_link,id=6]'),
    items: ALL_ITEMS,
    select: inLink,
    texts: REMOVE,
  },
  {
    name: 'a type that is not in the menu',
    content: linkTo('mailto:ann@example.com'),
    items: [EXTERNAL_ITEM],
    select: inLink,
    texts: REMOVE,
  },
  { name: 'an empty menu', content: LINKED, items: [], select: inLink, texts: REMOVE },
  {
    name: 'a caret beside the link',
    content: LINKED,
    items: ALL_ITEMS,
    select: (fake: FakeEditor) => caretIn(fake, 'One'),
    texts: [],
  },
  {
    name: 'a selection that reaches into the link',
    content: LINKED,
    items: ALL_ITEMS,
    select: acrossStart,
    texts: [],
  },
  {
    name: 'an anchor with no href',
    content: '<p>One <a id="top">Two</a></p>',
    items: ALL_ITEMS,
    select: inLink,
    texts: [],
  },
];

export const OLD = (href: string) =>
  `<p>One <a class="x" href="${href}" title="Old" rel="nofollow">Two</a> Three</p>`;
const kept = (href: string) => ({ class: 'x', href, rel: 'nofollow' });

export const OTHER_TYPE_ROWS = [
  {
    name: 'an external link made an email link',
    href: URL_A,
    item: EMAIL_ITEM,
    fields: { 'Email address': '', 'Link description': '' },
    answer: { Link: 'ann@example.com', Subject: '', Description: '' },
    query: [],
    after: kept('mailto:ann@example.com'),
  },
  {
    name: 'an internal link made an anchor link',
    href: '[sitetree_link,id=5]',
    item: ANCHOR_ITEM,
    fields: { Anchor: '' },
    answer: { PageID: 7, Anchor: 'team', Description: '', TargetBlank: null },
    query: [['context[itemID]', '6']],
    after: kept('[sitetree_link,id=7]#team'),
  },
  {
    name: 'a file link made an external link',
    href: '[file_link,id=6]',
    item: EXTERNAL_ITEM,
    fields: { 'Link description': '' },
    answer: external(),
    query: [],
    after: kept(URL_B),
  },
];

export const REMOVE_ROWS = [
  { name: 'a caret before an element', content: NESTED, select: inLink },
  { name: 'a caret in an element', content: NESTED, select: (f: FakeEditor) => caretIn(f, 'Bold') },
  { name: 'a part of the text', content: NESTED, select: (f: FakeEditor) => selectText(f, 'wo') },
  { name: 'a file link', content: linkTo('[file_link,id=6]'), select: inLink },
  {
    name: 'an image',
    content: IMAGE,
    select: (f: FakeEditor) => f.selection.select(getElement(f, 'img')),
  },
];
