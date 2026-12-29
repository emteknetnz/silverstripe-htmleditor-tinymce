export type LinkAttributes = {
  href: string;
  title: string | null;
  target: string | null;
  rel: string | null;
};
export type LinkValues = Record<string, unknown>;

type Link = { href: string; title: string | null; target: string | null };

const WINDOW_WORDS = ['noopener', 'noreferrer'];
const PAGE_LINK = /^\[sitetree_link(?:,|\s+)id=(["']?)(\d+)\1\](?:#(.*))?$/s;

const toText = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';

const withHash = (anchor: unknown): string => {
  const name = toText(anchor).replace(/^#+/, '');
  return name === '' ? '' : `#${name}`;
};

const pageHref = (values: LinkValues) => `[sitetree_link,id=${toText(values.PageID)}]`;

const HREFS: Record<string, (values: LinkValues) => string> = {
  internal: pageHref,
  anchor: (values) => `${pageHref(values)}${withHash(values.Anchor)}`,
  external: (values) => `${toText(values.Link)}${withHash(values.Anchor)}`,
  email: (values) => {
    const subject = toText(values.Subject);
    const query = subject === '' ? '' : `?subject=${encodeURIComponent(subject)}`;
    return `mailto:${toText(values.Link).replace(/^mailto:/, '')}${query}`;
  },
  phone: (values) => `tel:${toText(values.Link).replace(/^tel:/, '')}`,
};

/** Throws for a type that is not in the table. currentRel is the rel of the link being edited */
export const buildLinkAttributes = (
  type: string,
  values: LinkValues,
  currentRel: string | null = null,
): LinkAttributes => {
  const buildHref = Object.hasOwn(HREFS, type) ? HREFS[type] : undefined;
  if (!buildHref) {
    throw new Error(`The link type is not known: "${type}"`);
  }
  const isPageLink = type !== 'email' && type !== 'phone';
  const isBlank = isPageLink && Boolean(values.TargetBlank);
  const words = (currentRel ?? '')
    .split(/\s+/)
    .filter((word) => word !== '' && !WINDOW_WORDS.includes(word));
  const rel = [...words, ...(isBlank ? WINDOW_WORDS : [])].join(' ');
  return {
    href: buildHref(values),
    title: toText(values.Description) || null,
    target: isBlank ? '_blank' : null,
    rel: rel || null,
  };
};

const decode = (text: string): string => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

const readEmail = (address: string, title: string) => {
  const [link = '', ...query] = address.split('?');
  const subject = query
    .join('?')
    .split('&')
    .find((part) => part.startsWith('subject='));
  return {
    type: 'email',
    values: {
      Link: link,
      Subject: subject === undefined ? '' : decode(subject.slice('subject='.length)),
      Description: title,
    },
  };
};

/** The type and form values of a link, or null for one that no dialog here edits */
export const readLink = ({
  href,
  title,
  target,
}: Link): { type: string; values: LinkValues } | null => {
  const Description = title ?? '';
  const TargetBlank = target === '_blank';
  if (href.startsWith('[file_link')) {
    return null;
  }
  const page = PAGE_LINK.exec(href);
  if (page) {
    const values = { PageID: Number(page[2]), Description, TargetBlank };
    const anchor = page[3];
    return anchor
      ? { type: 'anchor', values: { ...values, Anchor: anchor } }
      : { type: 'internal', values };
  }
  if (href.startsWith('mailto:')) {
    return readEmail(href.slice('mailto:'.length), Description);
  }
  if (href.startsWith('tel:')) {
    return { type: 'phone', values: { Link: href.slice('tel:'.length), Description } };
  }
  const [link = '', ...anchor] = href.split('#');
  return {
    type: 'external',
    values: { Link: link, Anchor: anchor.join('#'), Description, TargetBlank },
  };
};
