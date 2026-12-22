// Player-made levels: kept in this browser, and passed around as links.
const MINE = 'tumbits.mine', DRAFT = 'tumbits.draft';
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

export const myLevels = () => { const v = read(MINE); return Array.isArray(v) ? v : []; };
export const readDraft = () => read(DRAFT);
export const saveDraft = L => write(DRAFT, L);
export function saveMine(L) { const all = myLevels(), i = all.findIndex(m => m?.id === L.id); if (i < 0) all.push(L); else all[i] = L; return write(MINE, all); }
export const deleteMine = id => write(MINE, myLevels().filter(m => m?.id !== id));

// Level <-> text that is safe in a URL
export function encodeLevel(L) {
  let s = ''; for (const b of new TextEncoder().encode(JSON.stringify(L))) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeLevel(text) {
  try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))); }
  catch { return null; }
}
