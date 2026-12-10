/* global test, expect */

import { buildLinkAttributes } from '../linkAttributes';

test('internal link builds the sitetree_link short code', () => {
  expect(buildLinkAttributes('internal', { PageID: 5, Description: '', TargetBlank: null }))
    .toEqual({ href: '[sitetree_link,id=5]' });
});

test('internal link appends the anchor', () => {
  expect(buildLinkAttributes('internal', { PageID: 5, Anchor: 'top', Description: '', TargetBlank: null }))
    .toEqual({ href: '[sitetree_link,id=5]#top' });
});

test('external link uses the link as href', () => {
  const values = { Link: 'https://www.example.com', Anchor: '', Description: '', TargetBlank: null };
  expect(buildLinkAttributes('external', values)).toEqual({ href: 'https://www.example.com' });
});

test('TargetBlank adds target and rel', () => {
  const values = { Link: 'https://www.example.com', Anchor: '', Description: '', TargetBlank: 1 };
  expect(buildLinkAttributes('external', values)).toEqual({
    href: 'https://www.example.com',
    target: '_blank',
    rel: 'noopener noreferrer',
  });
});

test('Description becomes title', () => {
  expect(buildLinkAttributes('internal', { PageID: 5, Description: 'About us', TargetBlank: null }))
    .toEqual({ href: '[sitetree_link,id=5]', title: 'About us' });
});

test('email link uses mailto and never target', () => {
  const values = { Link: 'a@example.com', Subject: '', Description: '', TargetBlank: 1 };
  expect(buildLinkAttributes('email', values)).toEqual({ href: 'mailto:a@example.com' });
});

test('email subject is URL-encoded', () => {
  const values = { Link: 'a@example.com', Subject: 'Hi there & more', Description: '' };
  expect(buildLinkAttributes('email', values))
    .toEqual({ href: 'mailto:a@example.com?subject=Hi%20there%20%26%20more' });
});

test('an unknown type throws', () => {
  expect(() => buildLinkAttributes('unknown', { Link: 'x' })).toThrow();
});
