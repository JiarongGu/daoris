/**
 * 把一项滚进 box 里看得见的地方。只动它，不像 scrollIntoView 那样连外面的页面一起滚走。
 * above、below 是上下另外多露出的像素；box 太矮时先顾这一项自己。
 */
export function revealWithin(box: HTMLElement | null | undefined, item: Element | null | undefined, above = 0, below = 0): void {
  if (!box || !item) return;
  const outer = box.getBoundingClientRect();
  const inner = item.getBoundingClientRect();
  const shift = (start: number, end: number, from: number, to: number) => (start < from ? start - from : end > to ? Math.min(end - to, start - from) : 0);
  const spare = Math.max(0, outer.height - inner.height), under = Math.min(below, spare), over = Math.min(above, spare - under);
  const left = shift(inner.left, inner.right, outer.left, outer.right);
  const top = shift(inner.top - over, inner.bottom + under, outer.top, outer.bottom);
  if (left) box.scrollLeft += left;
  if (top) box.scrollTop += top;
}
