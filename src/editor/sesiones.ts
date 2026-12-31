// Qué páginas del editor están abiertas: lo que cada una tiene a medias es suyo, y no se ofrece en otra (plan, T7.6).
const CERROJO = 'editor:sesion:';

/** Cada página mantiene un cerrojo, que el navegador suelta al cerrarla, también si se cuelga. */
export function abrirSesion(): string {
  const sesion = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  if ('locks' in navigator) void navigator.locks.request(CERROJO + sesion, () => new Promise(() => {})).catch(() => {});
  return sesion;
}

/** Sin cerrojos no se sabe: se ofrecería también lo de otra pestaña abierta. */
export async function sesionesVivas(): Promise<ReadonlySet<string>> {
  if (!('locks' in navigator)) return new Set();
  const { held = [] } = await navigator.locks.query().catch(() => ({ held: [] }));
  return new Set(held.flatMap(({ name }) => (name?.startsWith(CERROJO) ? [name.slice(CERROJO.length)] : [])));
}
