/** The selection and DOM helpers of the fake editor, on the real DOM of its iframe, as TinyMCE 6.8.6 has them */

export const isElement = (node: Node): node is Element => node.nodeType === Node.ELEMENT_NODE;

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (match) => `&#${match.charCodeAt(0)};`);

export type Attributes = Record<string, string | number | boolean | null | undefined>;

const closestElement = (node: Node, fallback: Element): Element => {
  if (isElement(node)) {
    return node;
  }
  return node.parentElement ?? fallback;
};

export const createDom = (getBody: () => HTMLElement) => {
  const setAttribs = (element: Element, attributes: Attributes) => {
    Object.entries(attributes).forEach(([name, value]) => {
      if (value === null || value === undefined || value === '') {
        element.removeAttribute(name);
      } else {
        element.setAttribute(name, String(value));
      }
    });
  };
  return {
    setAttribs,
    setAttrib: (element: Element, name: string, value: string | null) =>
      setAttribs(element, { [name]: value }),
    create: (name: string, attributes: Attributes = {}, html = '') => {
      const element = getBody().ownerDocument.createElement(name);
      setAttribs(element, attributes);
      element.innerHTML = html;
      return element;
    },
    createHTML: (name: string, attributes: Attributes = {}, html = '') => {
      const pairs = Object.entries(attributes)
        .filter(([, value]) => value !== null && value !== undefined)
        .map(([key, value]) => ` ${key}="${escapeHtml(String(value))}"`)
        .join('');
      return `<${name}${pairs}>${html}</${name}>`;
    },
    encode: escapeHtml,
    getAttrib: (element: Element, name: string) => element.getAttribute(name) ?? '',
    remove: (element: Element, keepChildren = false) => {
      if (keepChildren) {
        element.replaceWith(...Array.from(element.childNodes));
      } else {
        element.remove();
      }
      return element;
    },
    getParent: (
      node: Node | null,
      match: string | ((node: Element) => boolean),
    ): Element | null => {
      let current = node;
      while (current && current !== getBody()) {
        if (
          isElement(current) &&
          (typeof match === 'string' ? current.matches(match) : match(current))
        ) {
          return current;
        }
        current = current.parentNode;
      }
      return null;
    },
    select: (selector: string, scope: Element = getBody()) =>
      Array.from(scope.querySelectorAll(selector)),
    is: (element: Element, selector: string) => element.matches(selector),
  };
};

export class FakeSelection {
  private range: Range | null = null;

  constructor(private readonly getBody: () => HTMLElement) {}

  private get current(): Range {
    if (!this.range) {
      this.range = this.getBody().ownerDocument.createRange();
      this.range.setStart(this.getBody(), 0);
    }
    return this.range;
  }

  getRng(): Range {
    return this.current.cloneRange();
  }

  setRng(range: Range) {
    this.range = range.cloneRange();
  }

  getContent(options: { format?: string } = {}): string {
    if (options.format === 'text') {
      return this.current.toString();
    }
    const holder = this.getBody().ownerDocument.createElement('div');
    holder.append(this.current.cloneContents());
    return holder.innerHTML;
  }

  getNode(): Element {
    const { startContainer, startOffset, endContainer, endOffset } = this.current;
    if (startContainer === endContainer && endOffset - startOffset === 1) {
      const child = startContainer.childNodes[startOffset];
      if (child && isElement(child)) {
        return child;
      }
    }
    return closestElement(this.current.commonAncestorContainer, this.getBody());
  }

  getStart(): Element {
    const { startContainer, startOffset } = this.current;
    const child = isElement(startContainer) ? startContainer.childNodes[startOffset] : undefined;
    return child && isElement(child) ? child : closestElement(startContainer, this.getBody());
  }

  getEnd(): Element {
    const { endContainer, endOffset } = this.current;
    const child = isElement(endContainer) ? endContainer.childNodes[endOffset - 1] : undefined;
    return child && isElement(child) ? child : closestElement(endContainer, this.getBody());
  }

  isCollapsed(): boolean {
    return this.current.collapsed;
  }

  collapse(toStart?: boolean) {
    this.current.collapse(Boolean(toStart));
  }

  select(node: Node) {
    this.current.selectNode(node);
    return node;
  }

  setCursorLocation(node: Node, offset = 0) {
    this.current.setStart(node, offset);
    this.current.collapse(true);
  }

  getBookmark() {
    return { range: this.getRng() };
  }

  moveToBookmark(bookmark: { range: Range }) {
    this.setRng(bookmark.range);
  }

  /** Replaces the selection, and leaves the caret at the end inside the last inserted element */
  setContent(html: string) {
    const range = this.current;
    range.deleteContents();
    const fragment = range.createContextualFragment(html);
    const last = fragment.lastChild;
    range.insertNode(fragment);
    if (!last) {
      return;
    }
    if (isElement(last) && !last.matches('img, br, hr, input')) {
      range.selectNodeContents(last);
    } else {
      range.selectNode(last);
    }
    range.collapse(false);
  }
}
