/** The `ui.registry` of the fake editor: it records each name with its spec */

export type MenuItem = {
  type?: string;
  text?: string;
  onAction: () => void;
};

export type UiSpec = Record<string, unknown> & {
  text?: string;
  tooltip?: string;
  icon?: string;
  fetch?: (callback: (items: MenuItem[]) => void) => void;
  getSubmenuItems?: () => MenuItem[];
  onAction?: () => void;
  predicate?: (node: Element) => boolean;
  items?: string;
};

export const createRegistry = () => {
  const all = {
    buttons: {} as Record<string, UiSpec>,
    menuItems: {} as Record<string, UiSpec>,
    contextToolbars: {} as Record<string, UiSpec>,
    contextMenus: {} as Record<string, UiSpec>,
    icons: {} as Record<string, string>,
  };
  const record = (kind: Record<string, UiSpec>) => (name: string, spec: UiSpec) => {
    kind[name] = spec;
  };
  return {
    addButton: record(all.buttons),
    addMenuButton: record(all.buttons),
    addMenuItem: record(all.menuItems),
    addNestedMenuItem: record(all.menuItems),
    addContextToolbar: record(all.contextToolbars),
    addContextMenu: record(all.contextMenus),
    addIcon: (name: string, svg: string) => {
      all.icons[name] = svg;
    },
    getAll: () => all,
  };
};
