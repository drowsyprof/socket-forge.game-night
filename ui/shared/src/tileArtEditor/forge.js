// Whether Forge has a printing, asked of the dev server (tileArtPlugin.js, POST /__tile-art/forge),
// which reads Forge's own card files. The answers are kept for the page's life.

const answers = {};

/** 'printing', 'other' (Forge shows another printing) or 'none' (Forge has no such card) once asked; undefined before. */
export const forgeHas = art => answers[art];

/** Asks about every art not asked about yet. Throws with the dev server's reason when it can't tell. */
export async function checkForge(arts) {
  const todo = [...new Set(arts.filter(a => a && !(a in answers)))];
  if (!todo.length) return;
  const r = await fetch('/__tile-art/forge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(todo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `the dev server answered ${r.status}`);
  for (const a of todo) answers[a] = j.forge?.[a] ?? 'none';
}
