export interface Breadcrumb {
  at: number;
  type: string;
  detail: string;
}

export function createBreadcrumbLog(max = 30) {
  const items: Breadcrumb[] = [];
  return {
    add(type: string, detail = '', at = Date.now()) {
      items.push({ at, type, detail: detail.slice(0, 200) });
      if (items.length > max) items.splice(0, items.length - max);
    },
    list(): Breadcrumb[] {
      return items.map((item) => ({ ...item }));
    },
    clear() {
      items.length = 0;
    },
  };
}
