import { vi } from 'vitest';
import { createRegistry } from './fakeRegistry';
import { createDom, FakeSelection, type Attributes } from './fakeSelection';

export type { MenuItem } from './fakeRegistry';

type EditorEvent = { type: string; content?: string };

type Listener = (event: EditorEvent) => void;

export type FakeOptions = Record<string, unknown> & { setup?: (editor: FakeEditor) => void };

const BLOCKS = '(?:p|div|h[1-6]|ul|ol|table|blockquote|pre)';
const BETWEEN_BLOCKS = new RegExp(`(</${BLOCKS}>)\\s*(?=<${BLOCKS}[\\s>])`, 'g');

/** The content as TinyMCE gives it back, which is not the text it was given */
const rewrite = (html: string): string => {
  if (html === '') {
    return '';
  }
  const wrapped = html.startsWith('<') ? html : `<p>${html}</p>`;
  return wrapped.replace(BETWEEN_BLOCKS, '$1\n');
};

const splitNames = (names: string): string[] => names.toLowerCase().split(/\s+/).filter(Boolean);

export const editors: FakeEditor[] = [];

export class FakeEditor {
  readonly id: string;

  initialized = false;

  removed = false;

  readonly setCalls: string[] = [];

  iframeElement: HTMLIFrameElement | undefined;

  readonly focus = vi.fn(() => {
    if (!this.removed) {
      this.iframeElement?.focus();
    }
  });

  readonly undoManager = {
    add: vi.fn(() => this.addLevel()),
    clear: vi.fn(() => {
      this.levels = [this.html];
      this.levelIndex = 0;
    }),
    transact: vi.fn((callback: () => void) => this.change(callback)),
    undo: () => {
      if (this.levelIndex === 0) {
        return;
      }
      this.levelIndex -= 1;
      this.html = this.beforeSetContent(this.levels[this.levelIndex] ?? '', 'raw');
      this.dispatch('undo');
    },
  };

  readonly ui = { registry: createRegistry() };

  readonly shortcuts = new Map<string, unknown>();

  private readonly commands = new Map<string, (ui: boolean, value: unknown) => void>();

  private levels: string[] = [''];

  private levelIndex = 0;

  private transactionDepth = 0;

  private readonly fakeSelection = new FakeSelection(() => this.requireBody());

  private readonly fakeDom = createDom(() => this.requireBody());

  readonly mode = { set: vi.fn(), get: vi.fn(() => 'design') };

  private stored = '';

  private container: HTMLDivElement | undefined;

  private readonly listeners = new Map<string, Listener[]>();

  private announce: (result: FakeEditor[]) => void = () => {};

  readonly started = new Promise<FakeEditor[]>((resolve) => {
    this.announce = resolve;
  });

  constructor(
    readonly options: FakeOptions,
    readonly target: HTMLTextAreaElement,
  ) {
    this.id = target.id;
  }

  private get html(): string {
    return this.getBody()?.innerHTML ?? this.stored;
  }

  private set html(value: string) {
    this.stored = value;
    const body = this.getBody();
    if (body) {
      body.innerHTML = value;
    }
  }

  /** The number of undo levels, the first content included */
  get levelCount(): number {
    return this.levelIndex + 1;
  }

  get selection(): FakeSelection {
    this.requireEditor('selection');
    return this.fakeSelection;
  }

  get dom() {
    this.requireEditor('dom');
    return this.fakeDom;
  }

  private requireEditor(member: string) {
    if (this.removed) {
      throw new Error(`${member} was used on a removed editor`);
    }
  }

  private requireBody(): HTMLElement {
    const body = this.getBody();
    if (!body) {
      throw new Error('The editor has no body');
    }
    return body;
  }

  private addLevel() {
    if (this.transactionDepth > 0 || this.html === this.levels[this.levelIndex]) {
      return;
    }
    this.levels = [...this.levels.slice(0, this.levelIndex + 1), this.html];
    this.levelIndex += 1;
    this.dispatch('change');
  }

  /** Runs a change of the content as one undo level */
  private change(callback: () => void) {
    this.requireEditor('A change');
    if (this.transactionDepth === 0 && this.html !== this.levels[this.levelIndex]) {
      // An edit with no level of its own, which TinyMCE keeps before it changes the content
      this.levels = [...this.levels.slice(0, this.levelIndex + 1), this.html];
      this.levelIndex += 1;
    }
    this.transactionDepth += 1;
    try {
      callback();
    } finally {
      this.transactionDepth -= 1;
    }
    this.addLevel();
  }

  /** The content that the listeners of `BeforeSetContent` leave */
  private beforeSetContent(content: string, format: string, args: object = {}): string {
    return this.dispatch('BeforeSetContent', { ...args, format, content }).content ?? '';
  }

  insertContent(html: string) {
    this.requireEditor('insertContent()');
    const content = this.beforeSetContent(html, 'html', { selection: true });
    this.change(() => this.fakeSelection.insertContent(content));
  }

  private insertLink(attributes: Attributes) {
    const range = this.fakeSelection.getRng();
    if (range.collapsed) {
      return;
    }
    const { href } = attributes;
    const link = this.fakeDom.create('a', {
      ...attributes,
      href: typeof href === 'string' ? href.replace(/ /g, '%20') : href,
    });
    link.append(range.extractContents());
    range.insertNode(link);
    range.selectNodeContents(link);
    this.fakeSelection.setRng(range);
  }

  private unlink() {
    const range = this.fakeSelection.getRng();
    // The real command unlinks only the selected part and splits the link
    if (!range.collapsed) {
      throw new Error('the fake has no unlink of a range');
    }
    const link = this.fakeDom.getParent(range.startContainer, 'a');
    if (link) {
      this.fakeDom.remove(link, true);
    }
  }

  execCommand(name: string, ui = false, value?: unknown) {
    this.requireEditor('execCommand()');
    let isPrevented = false;
    this.dispatch('BeforeExecCommand', {
      command: name,
      ui,
      value,
      preventDefault: () => {
        isPrevented = true;
      },
      isDefaultPrevented: () => isPrevented,
    });
    if (isPrevented) {
      return false;
    }
    const command = this.commands.get(name.toLowerCase());
    if (command) {
      command(ui, value);
    } else if (name === 'mceInsertLink') {
      const attributes: Attributes =
        typeof value === 'string' ? { href: value } : Object.assign({}, value);
      this.change(() => this.insertLink(attributes));
    } else if (name === 'unlink') {
      this.change(() => this.unlink());
    } else if (name === 'mceInsertContent') {
      this.insertContent(String(value));
    }
    return true;
  }

  addCommand(name: string, command: (ui: boolean, value: unknown) => void) {
    this.commands.set(name.toLowerCase(), command);
  }

  addShortcut(pattern: string, description: string, command: unknown) {
    this.shortcuts.set(pattern.toLowerCase(), command);
  }

  getDoc() {
    return this.iframeElement?.contentDocument;
  }

  on(names: string, callback: Listener): this {
    splitNames(names).forEach((name) => {
      this.listeners.set(name, [...(this.listeners.get(name) ?? []), callback]);
    });
    return this;
  }

  off(names?: string, callback?: Listener): this {
    (names === undefined ? [...this.listeners.keys()] : splitNames(names)).forEach((name) => {
      const kept = (this.listeners.get(name) ?? []).filter(
        (listener) => callback !== undefined && listener !== callback,
      );
      this.listeners.set(name, kept);
    });
    return this;
  }

  dispatch(name: string, args: object = {}) {
    const type = name.toLowerCase();
    const event: EditorEvent = { ...args, type };
    (this.listeners.get(type) ?? []).forEach((listener) => listener(event));
    return event;
  }

  fire(name: string, args: object = {}) {
    return this.dispatch(name, args);
  }

  private read(format: string): string {
    if (format === 'raw') {
      return this.html;
    }
    if (format === 'text') {
      return this.getBody()?.textContent ?? '';
    }
    return rewrite(this.html);
  }

  getContent({ format = 'html' }: { format?: string } = {}): string {
    return this.dispatch('GetContent', { format, content: this.read(format) }).content ?? '';
  }

  setContent(html: string, { format = 'html' }: { format?: string } = {}): string {
    if (this.removed) {
      throw new Error('setContent() was called on a removed editor');
    }
    this.html = this.beforeSetContent(html, format);
    this.setCalls.push(html);
    this.dispatch('SetContent', { content: html });
    return html;
  }

  /** Replaces the content as a user's edit does, then sends the event */
  edit(html: string, eventName = 'input') {
    if (this.removed) {
      throw new Error('A removed editor was edited');
    }
    this.html = html;
    this.dispatch(eventName);
  }

  start() {
    const initial = this.target.value;
    this.buildElements();
    this.html = this.beforeSetContent(initial, 'html');
    this.levels = [this.html];
    this.dispatch('SetContent', { content: initial });
    this.initialized = true;
    this.dispatch('init');
    this.announce([this]);
  }

  getElement(): HTMLTextAreaElement {
    return this.target;
  }

  getContainer() {
    return this.container;
  }

  getContentAreaContainer() {
    return this.container;
  }

  getBody() {
    return this.iframeElement?.contentDocument?.body;
  }

  remove() {
    if (this.removed) {
      return;
    }
    this.stored = this.html;
    this.dispatch('remove');
    this.removed = true;
    this.target.style.display = '';
    this.container?.remove();
    editors.splice(editors.indexOf(this), 1);
  }

  private buildElements() {
    const container = document.createElement('div');
    container.className = 'tox-tinymce';
    const iframe = document.createElement('iframe');
    iframe.id = `${this.id}_ifr`;
    const label = this.options.iframe_aria_text;
    iframe.title = typeof label === 'string' ? label : 'Rich Text Area';
    container.append(iframe);
    this.target.after(container);
    this.target.style.display = 'none';
    this.container = container;
    this.iframeElement = iframe;
  }
}

/** Every editor that `init` made since the last reset, the removed ones too */
export const createdEditors: FakeEditor[] = [];

type PluginFactory = (editor: FakeEditor, url: string) => void;

const plugins = new Map<string, PluginFactory>();

export const pluginNames = (option: unknown): string[] => {
  const names = typeof option === 'string' ? option.split(/[\s,]+/) : option;
  return Array.isArray(names) ? names.map(String).filter(Boolean) : [];
};

export const tinymce = {
  init: (options: FakeOptions): Promise<FakeEditor[]> => {
    const { target } = options;
    if (!(target instanceof HTMLTextAreaElement)) {
      throw new Error('tinymce.init() got no textarea as its target');
    }
    const editor = new FakeEditor(options, target);
    editors.push(editor);
    createdEditors.push(editor);
    options.setup?.(editor);
    pluginNames(options.plugins).forEach((name) => {
      plugins.get(name)?.(editor, '');
    });
    return editor.started;
  },
  get: (id: string): FakeEditor | null => editors.find((editor) => editor.id === id) ?? null,
  remove: (which?: FakeEditor | string) => {
    [...editors]
      .filter(
        (editor) =>
          which === undefined ||
          which === editor ||
          which === editor.id ||
          which === `#${editor.id}`,
      )
      .forEach((editor) => editor.remove());
  },
  PluginManager: {
    add: (name: string, plugin: PluginFactory) => {
      plugins.set(name, plugin);
    },
    get: (name: string) => plugins.get(name),
  },
};

export type FakeTinyMce = typeof tinymce;

export type Load = {
  baseUrl: string;
  isSettled: boolean;
  resolve: () => void;
  reject: () => void;
};

export const loads: Load[] = [];

export const loadTinyMce = vi.fn(
  (baseUrl: string) =>
    new Promise<FakeTinyMce>((resolve, reject) => {
      const load: Load = {
        baseUrl,
        isSettled: false,
        resolve: () => {
          load.isSettled = true;
          Object.assign(window, { tinymce });
          resolve(tinymce);
        },
        reject: () => {
          load.isSettled = true;
          reject(new Error('The script did not load'));
        },
      };
      loads.push(load);
    }),
);

export const resetTinyMce = () => {
  loads.length = 0;
  editors.length = 0;
  createdEditors.length = 0;
  plugins.clear();
  loadTinyMce.mockClear();
  Reflect.deleteProperty(window, 'tinymce');
};
