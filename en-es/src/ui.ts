// Tiny DOM helpers (all text goes through textContent, so nothing is parsed as HTML).
type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | EventListener | undefined | null>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function mount(root: HTMLElement, ...nodes: Node[]) { root.replaceChildren(...nodes); }

/** Buttons that type Spanish characters into an input at the cursor. */
export function accentBar(input: HTMLInputElement) {
  const chars = ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿', '¡'];
  return h('div', { class: 'accents' }, chars.map(ch => h('button', {
    type: 'button', class: 'accent', tabindex: -1,
    onclick: () => {
      const s = input.selectionStart ?? input.value.length, e = input.selectionEnd ?? s;
      input.value = input.value.slice(0, s) + ch + input.value.slice(e);
      input.focus(); input.setSelectionRange(s + 1, s + 1);
    },
  }, ch)));
}

/** One keyboard handler at a time, removed when the view changes. */
let currentKeys: ((e: KeyboardEvent) => void) | null = null;
export function onKeys(fn: ((e: KeyboardEvent) => void) | null) {
  if (currentKeys) window.removeEventListener('keydown', currentKeys);
  currentKeys = fn;
  if (fn) window.addEventListener('keydown', fn);
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
