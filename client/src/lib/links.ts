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
const FILE_LINK = /^\[file_link(?:,|\s+)id=(["']?)(\d+)\1\](?:#(.*))?$/s;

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

const readHref = (type: string, attributes: LinkValues): string => {
  const href = toText(attributes.href);
  if (href === '') {
    throw new Error(`The link type is not known: "${type}"`);
  }
  return href;
};

type BuildHref = (values: LinkValues, currentHref: string | null, attributes: LinkValues) => string;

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
  // The server builds the short code, which has no anchor
  file: (values, _currentHref, attributes) =>
    `${readHref('file', attributes)}${withHash(values.Anchor)}`,
};

const readCurrentWords = (rel: string | null) =>
  (rel ?? '').split(/\s+/).filter((word) => word !== '' && !WINDOW_WORDS.includes(word));

const joinRel = (currentRel: string | null, isBlank: boolean) =>
  [...readCurrentWords(currentRel), ...(isBlank ? WINDOW_WORDS : [])].join(' ') || null;

/** The link of a type that a module brings, which the server or the module's component builds */
const buildModuleLink = (
  type: string,
  values: LinkValues,
  currentRel: string | null,
  attributes: LinkValues,
): LinkAttributes => {
  const href = readHref(type, attributes);
  const target = toText(attributes.target) || (values.TargetBlank ? '_blank' : '');
  return {
    href,
    title: toText(attributes.title) || toText(values.Description) || null,
    target: target || null,
    rel: toText(attributes.rel) || joinRel(currentRel, target === '_blank'),
  };
};

/**
 * Throws for a type that is not in the table and has no `attributes.href`. The current values are of
 * the link being edited
 */
export const buildLinkAttributes = (
  type: string,
  values: LinkValues,
  currentRel: string | null = null,
  currentHref: string | null = null,
  attributes: LinkValues = {},
): LinkAttributes => {
  const buildHref = Object.hasOwn(HREFS, type) ? HREFS[type] : undefined;
  if (!buildHref) {
    return buildModuleLink(type, values, currentRel, attributes);
  }
  const isPageLink = type !== 'email' && type !== 'phone';
  const isBlank = isPageLink && Boolean(values.TargetBlank);
  return {
    href: buildHref(values, currentHref, attributes),
    title: toText(values.Description) || null,
    target: isBlank ? '_blank' : null,
    rel: joinRel(currentRel, isBlank),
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
  const page = PAGE_LINK.exec(href);
  if (page) {
    const values = { PageID: Number(page[2]), Description, TargetBlank };
    const anchor = page[3];
    return anchor
      ? { type: 'anchor', values: { ...values, Anchor: anchor } }
      : { type: 'internal', values };
  }
  const file = FILE_LINK.exec(href);
  if (file) {
    const values = { FileID: Number(file[2]), Anchor: file[3] ?? '', Description, TargetBlank };
    return { type: 'file', values };
  }
  // Another short code has no dialog here, and the fields of an external link would break it
  if (href.startsWith('[')) {
    return null;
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
