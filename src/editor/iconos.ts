// Dibujos de los botones del editor, de 24 × 24, del color del texto.
const TRAZOS = {
  flecha: '<path d="M5 3l6 17 2.6-7.2L21 10z" fill="currentColor"/>',
  zona: '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="4 3"/>',
  bloque: '<path d="M4 4h9v7h7v9h-9v-7H4z" fill="currentColor" fill-opacity=".3"/>',
  pincel: '<path d="M20 4c-5 2-9 6-10.500 9l1.800 1.800C14.500 13 18.500 9 20 4z" fill="currentColor"/><path d="M9 14.500c-2.500 0-3 2-3 3.500 0 1-1 2-2.500 2 4 1.500 8 .5 8-3.200z" fill="currentColor"/>',
  borrar: '<path d="M8.500 19.500L3.800 14.800a1.500 1.500 0 010-2.100l8.400-8.400a1.500 1.500 0 012.100 0l5.400 5.400a1.500 1.500 0 010 2.100l-7.700 7.700zM8 8.500l7.500 7.500M8.500 19.500H20"/>',
  colores: '<circle cx="9" cy="9" r="5.500" fill="#ff7d7d"/><circle cx="15.500" cy="10" r="5.500" fill="#7fc8ff" fill-opacity=".9"/><circle cx="11.500" cy="15.500" r="5.500" fill="#fef200" fill-opacity=".9"/>',
  entero: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  deshacer: '<path d="M9 5L4 10l5 5M4.500 10H14a5.500 5.500 0 010 11h-3"/>',
  rehacer: '<path d="M15 5l5 5-5 5M19.500 10H10a5.500 5.500 0 000 11h3"/>',
  probar: '<path d="M7 4l13 8-13 8z" fill="currentColor"/>',
  entrar: '<path d="M12 3v11M6.500 9.500L12 15l5.500-5.500M5 20h14"/>',
  compuerta: '<path d="M4 5v14M20 5v14M4 9h16M4 15h16M9.300 9v6M14.700 9v6"/>',
  ayuda: '<path d="M8.500 9a3.500 3.500 0 117 0c0 2.500-3.500 2.500-3.500 5M12 18.500v.1"/>',
  volver: '<path d="M11 5l-7 7 7 7M4.500 12H20"/>',
} as const;

export type Icono = keyof typeof TRAZOS;

export function icono(cual: Icono): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = TRAZOS[cual];
  return svg;
}
