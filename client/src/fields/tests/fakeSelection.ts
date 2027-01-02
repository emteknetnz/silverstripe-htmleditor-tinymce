/** The selection and DOM helpers of the fake editor, on the real DOM of its iframe, as TinyMCE 6.8.6 has them */

export const isElement = (node: Node): node is Element => node.nodeType === Node.ELEMENT_NODE;

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (match) => `&#${match.charCodeAt(0)};`);

export type Attributes = Record<string, string | number | boolean | null | undefined>;

const toKebab = (name: string): string =>
  name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

const toWords = (text: string): string[] => text.split(/\s+/).filter(Boolean);

const closestElement = (node: Node, fallback: Element): Element => {
  if (isElement(node)) {
    return node;
  }
  return node.parentElement ?? fallback;
};

/** The attributes that TinyMCE keeps a copy of, which it writes out in place of the attribute */
const COPIED = ['src', 'style', 'href'];

/** Whether a half of a split block holds something that TinyMCE keeps */
export const hasContent = (node: Element | DocumentFragment): boolean =>
  Boolean(node.textContent) || node.querySelector('img, br, hr, input, div, p') !== null;

const isStyled = (element: Element): element is HTMLElement => 'style' in element;

const readStyled = (element: Element): HTMLElement => {
  if (!isStyled(element)) {
    throw new Error('The element has no style');
  }
  return element;
};

export const createDom = (getBody: () => HTMLElement) => {
  const setAttribs = (element: Element, attributes: Attributes) => {
    Object.entries(attributes).forEach(([name, value]) => {
      const copy = `data-mce-${name}`;
      const names = COPIED.includes(name) && element.hasAttribute(copy) ? [name, copy] : [name];
      names.forEach((target) => {
        if (value === null || value === undefined || value === '') {
          element.removeAttribute(target);
        } else {
          element.setAttribute(target, String(value));
        }
      });
    });
  };
  const getStyle = (element: Element, name: string): string =>
    readStyled(element).style.getPropertyValue(toKebab(name));
  /** Splits the parent around the element, and drops a half that is empty */
  const split = (parent: Element, element: Element) => {
    const takeHalf = (bound: (range: Range) => void) => {
      const range = parent.ownerDocument.createRange();
      range.selectNodeContents(parent);
      bound(range);
      const half = parent.ownerDocument.importNode(parent, false);
      half.append(range.extractContents());
      return half;
    };
    const before = takeHalf((range) => range.setEndBefore(element));
    const after = takeHalf((range) => range.setStartAfter(element));
    parent.replaceWith(
      ...[before, element, after].filter((node) => node === element || hasContent(node)),
    );
    return element;
  };
  return {
    split,
    getStyle,
    setStyle: (element: Element, name: string, value: string | number | null) => {
      const text = typeof value === 'number' ? `${value}px` : (value ?? '');
      readStyled(element).style.setProperty(toKebab(name), text);
      const style = element.getAttribute('style') ?? '';
      if (element.hasAttribute('data-mce-style')) {
        element.setAttribute('data-mce-style', style);
      }
    },
    addClass: (element: Element, names: string) => element.classList.add(...toWords(names)),
    removeClass: (element: Element, names: string) => element.classList.remove(...toWords(names)),
    hasClass: (element: Element, name: string) => element.classList.contains(name),
    insertAfter: (node: Element, reference: Element) => {
      reference.after(node);
      return node;
    },
    replace: (newElement: Element, oldElement: Element) => {
      oldElement.replaceWith(newElement);
      return oldElement;
    },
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

  /** As `setContent()`, but a block that comes into a paragraph splits the paragraph */
  insertContent(html: string) {
    const range = this.current;
    const fragment = range.createContextualFragment(html);
    const hasBlock = Array.from(fragment.children).some((child) => child.matches('div, p'));
    const { startContainer } = range;
    const start = isElement(startContainer) ? startContainer : startContainer.parentElement;
    const paragraph = start?.closest('p');
    if (!hasBlock || !paragraph) {
      this.setContent(html);
      return;
    }
    range.deleteContents();
    const tail = range.cloneRange();
    tail.setEnd(paragraph, paragraph.childNodes.length);
    const after = paragraph.ownerDocument.importNode(paragraph, false);
    after.append(tail.extractContents());
    const last = fragment.lastChild;
    paragraph.after(fragment);
    if (last && hasContent(after)) {
      last.after(after);
    }
    if (!hasContent(paragraph)) {
      paragraph.remove();
    }
    this.moveAfter(last);
  }

  /** Replaces the selection, and leaves the caret at the end inside the last inserted element */
  setContent(html: string) {
    const range = this.current;
    range.deleteContents();
    const fragment = range.createContextualFragment(html);
    const last = fragment.lastChild;
    range.insertNode(fragment);
    this.moveAfter(last);
  }

  private moveAfter(last: Node | null) {
    const range = this.current;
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
