/* eslint-disable no-restricted-syntax -- test text, not a user-facing string */
import { CODE, VALUES, wrap, WRAPPED } from './mediaHarness';

const LINKED = `<a href="/x">${CODE}</a>`;
const EMPTY_TEXTS = { Caption: '', AltText: '', TitleTooltip: '' };
const BARE = {
  FileID: 5,
  Alignment: '',
  Width: null,
  Height: null,
  Loading: '',
  ...EMPTY_TEXTS,
};

export const VALUE_ROWS = [
  { name: 'a picture with every attribute', content: `<p>${CODE}</p>`, expected: VALUES },
  { name: 'a picture with a caption', content: WRAPPED, expected: { ...VALUES, Caption: 'C' } },
  {
    name: 'a picture in a link, with a width that is no whole number',
    content:
      '<div class="captionImage right"><a href="/x">[image src="/a.png" id="5" class="big right" width="50%"]</a><p class="caption right">C <strong>D</strong></p></div>',
    expected: { ...BARE, Alignment: 'right', Caption: 'C D' },
  },
  {
    name: 'a lazy picture with quotes in its text',
    content: `<p>[image src="/a.png" id="5" loading="lazy" alt='say "hi" &amp; $1']</p>`,
    expected: { ...BARE, AltText: 'say "hi" & $1' },
  },
  {
    name: 'a code with no id',
    content: '<p>[image src="/a.png"]</p>',
    expected: {
      Alignment: '',
      Width: null,
      Height: null,
      Loading: '',
      ...EMPTY_TEXTS,
    },
  },
];

export const ADD_CAPTION_ROWS = [
  {
    name: 'in the middle of a paragraph',
    content: `<p>One ${CODE} Two</p>`,
    expected: `<p>One </p>${WRAPPED}<p> Two</p>`,
  },
  { name: 'alone in its paragraph', content: `<p>${CODE}</p>`, expected: WRAPPED },
  { name: 'alone in a link', content: `<p>${LINKED}</p>`, expected: wrap(LINKED) },
  {
    name: 'in a link with text',
    content: `<p><a href="/x">Go ${CODE}</a></p>`,
    expected: wrap(`<a href="/x">Go ${CODE}</a>`),
  },
];

export const EMPTY_CAPTION_ROWS = [
  {
    name: 'a picture',
    content: `<p>One</p>${WRAPPED}<p>Two</p>`,
    expected: `<p>One</p><p>${CODE}</p><p>Two</p>`,
  },
  { name: 'a picture in a link', content: wrap(LINKED), expected: `<p>${LINKED}</p>` },
];

export const DELETE_ROWS = [
  { name: 'a picture in text', content: `<p>One ${CODE} Two</p>`, expected: '<p>One  Two</p>' },
  {
    name: 'a picture with a caption',
    content: `<p>One</p>${WRAPPED}<p>Two</p>`,
    expected: '<p>One</p><p>Two</p>',
  },
  {
    name: 'a picture that is all of a link',
    content: `<p>One ${LINKED} Two</p>`,
    expected: '<p>One  Two</p>',
  },
  {
    name: 'a picture in a link with text',
    content: `<p>One <a href="/x">Go ${CODE}</a> Two</p>`,
    expected: '<p>One <a href="/x">Go </a> Two</p>',
  },
  {
    name: 'a linked picture with a caption',
    content: `<p>One</p>${wrap(LINKED)}<p>Two</p>`,
    expected: '<p>One</p><p>Two</p>',
  },
];
