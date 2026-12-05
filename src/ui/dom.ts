/** Маленькие помощники DOM. Не прячут ошибку: если разметки нет — падаем громко. */
export function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Не найден элемент #${id}`);
  return node as T;
}

export function svgEl<T extends SVGElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Не найден SVG-элемент #${id}`);
  return node as unknown as T;
}

export function hasNode(id: string): boolean {
  return Boolean(document.getElementById(id));
}
