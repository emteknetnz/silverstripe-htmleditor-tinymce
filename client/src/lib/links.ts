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

const isSubject = (parameter: string) => parameter.split('=', 1)[0]?.toLowerCase() === 'subject';

const decode = (text: string): string => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/** The parts of what follows `mailto:`, with each parameter as it is written */
const splitEmail = (text: string) => {
  const [address = '', ...rest] = text.split('?');
  const query = rest.join('?');
  return { address, parameters: query === '' ? [] : query.split('&') };
};

const readSubject = (parameters: string[]) =>
  decode(parameters.find(isSubject)?.slice('subject='.length) ?? '');

/** The current parameters with the subject of the form in the place of the old one */
const setSubject = (parameters: string[], subject: string) => {
  // An unchanged subject keeps its encoding
  if (subject !== '' && subject === readSubject(parameters)) {
    return parameters;
  }
  const others = parameters.filter((parameter) => !isSubject(parameter));
  if (subject !== '') {
    const index = parameters.findIndex(isSubject);
    const name = parameters[index]?.split('=', 1)[0] ?? 'subject';
    const added = `${name}=${encodeURIComponent(subject)}`;
    others.splice(index === -1 ? others.length : index, 0, added);
  }
  return others;
};

type BuildHref = (values: LinkValues, currentHref: string | null) => string;

const HREFS: Record<string, BuildHref> = {
  internal: pageHref,
  anchor: (values) => `${pageHref(values)}${withHash(values.Anchor)}`,
  external: (values) => `${toText(values.Link)}${withHash(values.Anchor)}`,
  email: (values, currentHref) => {
    const current = currentHref?.startsWith('mailto:')
      ? splitEmail(currentHref.slice('mailto:'.length)).parameters
      : [];
    const parameters = setSubject(current, toText(values.Subject));
    const query = parameters.length === 0 ? '' : `?${parameters.join('&')}`;
    return `mailto:${toText(values.Link).replace(/^mailto:/, '')}${query}`;
  },
  phone: (values) => `tel:${toText(values.Link).replace(/^tel:/, '')}`,
};

/** Throws for a type that is not in the table. The current values are of the link being edited */
export const buildLinkAttributes = (
  type: string,
  values: LinkValues,
  currentRel: string | null = null,
  currentHref: string | null = null,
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
    href: buildHref(values, currentHref),
    title: toText(values.Description) || null,
    target: isBlank ? '_blank' : null,
    rel: rel || null,
  };
};

const readEmail = (text: string, title: string) => {
  const { address, parameters } = splitEmail(text);
  return {
    type: 'email',
    values: { Link: address, Subject: readSubject(parameters), Description: title },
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
