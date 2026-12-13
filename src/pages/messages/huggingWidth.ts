import { useLayoutEffect, useRef } from 'react';

/**
 * Comme `HuggingWidth` de l'app : un texte sur plusieurs lignes ne remplit plus toute la largeur permise, sa bulle
 * s'arrête à sa ligne la plus longue (bulle du fil, citation au-dessus d'une réponse). Le navigateur ne sait pas le
 * faire seul : on mesure les lignes du texte à la largeur permise, puis la boîte prend la largeur de la plus longue (les
 * lignes se coupent donc aux mêmes endroits). Les bulles se mesurent ensemble, avant l'affichage, puis de nouveau quand
 * la fenêtre change de taille ou qu'une police arrive.
 */

type Hugged = { box: HTMLElement; text: HTMLElement };

const mounted = new Set<Hugged>();
const pending = new Set<Hugged>();

function schedule(items: Iterable<Hugged>) {
  const idle = pending.size === 0;
  for (const item of items) pending.add(item);
  if (idle && pending.size > 0) queueMicrotask(flush);
}

/**
 * Toutes les largeurs retirées, puis toutes mesurées, puis toutes posées. Une bulle qui gagne une ligne (moteur qui
 * compte autrement l'espace en fin de ligne) reprend toute la largeur : le texte ne se coupe jamais ailleurs.
 */
function flush() {
  const items = [...pending].filter((item) => item.box.isConnected);
  pending.clear();
  for (const item of items) item.box.style.width = '';
  const sizes = items.map(huggedSize);
  items.forEach((item, index) => {
    const size = sizes[index];
    if (size) item.box.style.width = `${size.width}px`;
  });
  items.forEach((item, index) => {
    const size = sizes[index];
    if (size && Math.abs(item.box.getBoundingClientRect().height - size.height) > 0.5) item.box.style.width = '';
  });
}

/**
 * Largeur de la ligne la plus longue, marges intérieures comprises, et hauteur de la boîte ; null sur une seule ligne (la
 * boîte l'épouse déjà) ou pour un texte coupé (citation de plus de 2 lignes : ses lignes remplissent la largeur).
 */
function huggedSize({ box, text }: Hugged): { width: number; height: number } | null {
  if (text.scrollHeight > text.clientHeight + 1) return null;
  const range = document.createRange();
  if (typeof range.getClientRects !== 'function') return null;
  range.selectNodeContents(text);
  const rects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
  if (rects.length < 2) return null;
  const top = Math.min(...rects.map((rect) => rect.top));
  if (!rects.some((rect) => rect.top > top + rect.height / 2)) return null;
  const longest = Math.max(...rects.map((rect) => rect.right)) - Math.min(...rects.map((rect) => rect.left));
  const style = getComputedStyle(box);
  const sides = style.boxSizing === 'border-box'
    ? ['padding-left', 'padding-right', 'border-left-width', 'border-right-width'].reduce((sum, name) => sum + (parseFloat(style.getPropertyValue(name)) || 0), 0)
    : 0;
  const width = Math.ceil(longest) + sides;
  const { width: full, height } = box.getBoundingClientRect();
  return width < full - 0.5 ? { width, height } : null;
}

if (typeof window !== 'undefined') {
  window.addEventListener('resize', () => schedule(mounted));
  document.fonts?.addEventListener?.('loadingdone', () => schedule(mounted));
}

/** Refs à poser sur la boîte (la bulle) et sur son texte ; `content` : le texte montré, mesuré de nouveau s'il change. */
export function useHuggingWidth<Box extends HTMLElement, Text extends HTMLElement>(content: unknown) {
  const box = useRef<Box>(null);
  const text = useRef<Text>(null);
  useLayoutEffect(() => {
    if (!box.current || !text.current) return undefined;
    const item: Hugged = { box: box.current, text: text.current };
    mounted.add(item);
    schedule([item]);
    return () => {
      mounted.delete(item);
      pending.delete(item);
    };
  }, [content]);
  return { box, text };
}
