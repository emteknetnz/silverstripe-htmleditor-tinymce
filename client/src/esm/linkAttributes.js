const hasValue = (value) => value !== undefined && value !== null && String(value) !== '';

const buildHref = (type, values) => {
  const anchor = hasValue(values.Anchor) ? `#${values.Anchor}` : '';
  switch (type) {
    case 'internal':
      return `[sitetree_link,id=${values.PageID}]${anchor}`;
    case 'external':
      return `${values.Link}${anchor}`;
    case 'email': {
      const subject = hasValue(values.Subject) ? `?subject=${encodeURIComponent(values.Subject)}` : '';
      return `mailto:${values.Link}${subject}`;
    }
    default:
      throw new Error(`Unknown link type "${type}"`);
  }
};

/**
 * The attributes of the link element for a link type and the values the server validated
 */
export const buildLinkAttributes = (type, values) => {
  const attributes = { href: buildHref(type, values) };
  if (type !== 'email' && values.TargetBlank) {
    attributes.target = '_blank';
    attributes.rel = 'noopener noreferrer';
  }
  if (hasValue(values.Description)) {
    attributes.title = values.Description;
  }
  return attributes;
};
