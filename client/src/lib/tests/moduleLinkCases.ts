/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */

/** For a type that is not in the table: what goes in, and the link that comes out */
export const ATTRIBUTE_ROWS: {
  name: string;
  values: Record<string, unknown>;
  rel: string | null;
  extra: Record<string, string | number>;
  title: string | null;
  target: string | null;
  result: string | null;
}[] = [
  { name: 'nothing', values: {}, rel: null, extra: {}, title: null, target: null, result: null },
  {
    name: 'the description and the new tab',
    values: { Description: 'Docs', TargetBlank: 1 },
    rel: null,
    extra: {},
    title: 'Docs',
    target: '_blank',
    result: 'noopener noreferrer',
  },
  {
    name: 'title, target and rel from the attributes',
    values: { Description: 'Docs', TargetBlank: 1 },
    rel: null,
    extra: { title: 'Server', target: 'chapters', rel: 'external' },
    title: 'Server',
    target: 'chapters',
    result: 'external',
  },
  {
    name: 'a new tab from the attributes',
    values: {},
    rel: null,
    extra: { target: '_blank' },
    title: null,
    target: '_blank',
    result: 'noopener noreferrer',
  },
  {
    name: 'a target from the attributes over the new tab',
    values: { TargetBlank: true },
    rel: null,
    extra: { target: 'chapters' },
    title: null,
    target: 'chapters',
    result: null,
  },
  {
    name: 'a new tab and a current rel',
    values: { TargetBlank: true },
    rel: 'nofollow',
    extra: {},
    title: null,
    target: '_blank',
    result: 'nofollow noopener noreferrer',
  },
  {
    name: 'no new tab and the current window words',
    values: { TargetBlank: null },
    rel: 'nofollow noopener noreferrer',
    extra: {},
    title: null,
    target: null,
    result: 'nofollow',
  },
  {
    name: 'a rel from the attributes over the current one',
    values: {},
    rel: 'nofollow',
    extra: { rel: 'external' },
    title: null,
    target: null,
    result: 'external',
  },
  {
    name: 'empty attributes',
    values: { Description: 'Docs', TargetBlank: true },
    rel: null,
    extra: { title: '', target: '', rel: '' },
    title: 'Docs',
    target: '_blank',
    result: 'noopener noreferrer',
  },
  {
    name: 'a number and an attribute of another name',
    values: {},
    rel: null,
    extra: { title: 5, class: 'x' },
    title: '5',
    target: null,
    result: null,
  },
];

export const OLD_LINK = '<p>One <a href="https://example.com/a#top" title="Old">Two</a></p>';
export const OLD_VALUES = {
  Link: 'https://example.com/a',
  Anchor: 'top',
  Description: 'Old',
  TargetBlank: false,
};
