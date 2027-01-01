// Dibujos de las opciones de los menús, de 24 × 24, del color del texto. El mismo trazo que los del editor.
const TRAZOS = {
  jugar: '<path d="M7 4l13 8-13 8z" fill="currentColor"/>',
  continuar: '<path d="M5 21V4M5 4h15v10H5"/><path d="M5 4h5v5H5zM15 4h5v5h-5zM10 9h5v5h-5z" fill="currentColor" stroke="none"/>',
  niveles: '<path d="M3 6l6-2.500 6 2.500 6-2.500v14.500L15 20.500 9 18l-6 2.500z" fill="currentColor" fill-opacity=".25"/><path d="M9 3.500V18M15 6v14.500"/>',
  opciones: '<path d="M4 7h9M18 7h2M4 17h3M12 17h8"/><circle cx="15.500" cy="7" r="2.500" fill="currentColor"/><circle cx="9.500" cy="17" r="2.500" fill="currentColor"/>',
  controles: '<rect x="8.750" y="3.500" width="6.500" height="6.500" rx="1.500" fill="currentColor"/><rect x="1.500" y="13" width="6.500" height="6.500" rx="1.500"/><rect x="8.750" y="13" width="6.500" height="6.500" rx="1.500"/><rect x="16" y="13" width="6.500" height="6.500" rx="1.500"/>',
  editor: '<path d="M14.500 5.500a4.500 4.500 0 005.700 5.700L9.500 21.500l-4-4z" fill="currentColor" fill-opacity=".3"/><path d="M14.500 5.500a4.500 4.500 0 016-2.800l-2.700 2.800 1 2 2.500.5"/>',
  reiniciar: '<path d="M19.500 12a7.500 7.500 0 11-2.300-5.400M19.500 3v5h-5"/>',
  chatarra: '<path d="M5 2.500H14L19.500 8v13.500H5z" fill="currentColor" fill-opacity=".2"/><path d="M14 2.500V8h5.500"/><circle cx="12.200" cy="14.500" r="2.300"/><path d="M12.200 10.300v1.500M12.200 17.200v1.500M8 14.500h1.500M14.900 14.500h1.500M9.300 11.600l1 1M14.100 16.400l1 1M15.100 11.600l-1 1M10.300 16.400l-1 1" stroke-width="1.700"/>',
  grua: '<path d="M9.500 17h5M2 17h2.500M19.500 17H22v-4.500L19.500 9H14.500v8M14.500 13h-3L4 4.500v4"/><path d="M4 8.500a1.700 1.700 0 101.700 1.700"/><circle cx="7" cy="17.500" r="2.200" fill="currentColor"/><circle cx="17" cy="17.500" r="2.200" fill="currentColor"/>',
  velocidad: '<path d="M4 17a8.500 8.500 0 1116 0"/><path d="M12 16.500l4.500-5" stroke-width="2.600"/><circle cx="12" cy="16.500" r="1.600" fill="currentColor"/>',
  maletero: '<rect x="3" y="8" width="18" height="11.500" rx="2" fill="currentColor" fill-opacity=".25"/><path d="M8.500 8V5.500a1.500 1.500 0 011.500-1.500h4a1.500 1.500 0 011.500 1.500V8M3 13h18M12 11.500v3"/>',
  mapa: '<path d="M12 21s7-6.500 7-11.500a7 7 0 10-14 0C5 14.500 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.300" fill="currentColor"/>',
  pausa: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  hecho: '<path d="M4.500 12.500l5 5L20 7" stroke-width="3.200"/>',
  volver: '<path d="M11 5l-7 7 7 7M4.500 12H20"/>',
  editar: '<path d="M4 20l1-4.500L16.500 4a2 2 0 013 3L8.500 19z"/>',
  exportar: '<path d="M12 3v11M6.500 9.500L12 15l5.500-5.500M5 20h14"/>',
  borrar: '<path d="M4 6.500h16M9 6V3.500h6V6M6 6.500l1 14h10l1-14M10 10.500v6M14 10.500v6"/>',
} as const;

export type IconoMenu = keyof typeof TRAZOS;

export function iconoMenu(cual: IconoMenu): HTMLElement {
  const caja = document.createElement('i');
  caja.className = 'dibujo';
  caja.dataset.icono = cual;
  caja.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${TRAZOS[cual]}</svg>`;
  return caja;
}
