// Outils sur les fichiers importes : type, numero d'episode devine depuis le nom, lecture des sous-titres.

export const VIDEO_EXT = ['mp4', 'm4v', 'webm', 'mkv', 'mov'];
export const SUBTITLE_EXT = ['srt', 'vtt', 'ass', 'ssa'];

export const extOf = (name) => (name.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
export const isVideo = (f) => VIDEO_EXT.includes(extOf(f.name));
export const isSubtitle = (f) => SUBTITLE_EXT.includes(extOf(f.name));

/**
 * Devine le numero d'episode depuis un nom de fichier, ex. :
 * "[Groupe] Titre - 03 [1080p].mkv" -> 3, "Titre S01E12.mp4" -> 12, "Titre 第5話.mp4" -> 5.
 * Retourne null si aucun numero fiable n'est trouve.
 */
export function guessEpisodeNumber(name) {
  const base = name.replace(/\.[^.]+$/, '').replace(/[_.]+/g, ' ');
  const explicit = base.match(/(?:\bS\d{1,2}\s*E|\bEP?\.?\s*|\bEpisode\s*)(\d{1,4})(?:\.\d)?/i)
    || base.match(/第\s*(\d{1,4})\s*[話话集]/);
  if (explicit) return Number(explicit[1]);
  const cleaned = base
    .replace(/\[[^\]]*\]|\([^)]*\)|\{[^}]*\}/g, ' ')                 // [Groupe], (1080p), {...}
    .replace(/第\s*\d{1,2}\s*期|\b(?:saison|season|arc|part|partie|cour)\s*-?\s*\d{1,2}\b/gi, ' ') // saison / arc
    .replace(/\b\d{3,4}p\b|\b[xh]\.?26[45]\b|\b10\s?bits?\b|\b(19|20)\d{2}\b|\bS\d{1,2}\b/gi, ' ');
  const dash = cleaned.match(/\s-\s*(\d{1,4})(?:v\d)?\b/);
  if (dash) return Number(dash[1]);
  const nums = cleaned.match(/\b\d{1,4}\b/g);
  return nums ? Number(nums[nums.length - 1]) : null;
}

/**
 * Langue devinee depuis le DERNIER mot du nom (ex. "ep01.fr.srt", "ep01_eng.ass", "ep01 [ja].srt").
 * Un mot comme "JP" ailleurs dans le nom ("ARC 01 - EP 1 - JP - FR.srt") designe souvent l'audio : ignore.
 * Francais par defaut.
 */
export function guessSubtitleLang(name) {
  const tokens = name.toLowerCase().replace(/\.[^.]+$/, '').split(/[^a-z]+/).filter(Boolean);
  const last = tokens[tokens.length - 1];
  if (['en', 'eng', 'english'].includes(last)) return { lang: 'en', label: 'English' };
  if (['ja', 'jpn', 'japanese'].includes(last)) return { lang: 'ja', label: '日本語' };
  return { lang: 'fr', label: 'Français' };
}

export const SUBTITLE_LANGS = [
  { lang: 'fr', label: 'Français' },
  { lang: 'en', label: 'English' },
  { lang: 'ja', label: '日本語' },
];

/** Lit un fichier texte en UTF-8, UTF-16 (BOM) ou, a defaut, Windows-1252 (anciens SRT francais). */
export async function readTextFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export function formatBytes(n) {
  if (n === null || n === undefined) return '—';
  const units = ['o', 'Ko', 'Mo', 'Go', 'To'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
  return `${v.toLocaleString('fr-FR', { maximumFractionDigits: i >= 3 ? 1 : 0 })} ${units[i]}`;
}

export const episodeLabel = (e) => {
  const num = e.number !== null && e.number !== undefined ? `Épisode ${String(e.number).replace('.', ',')}` : 'Épisode';
  return e.title ? `${num} · ${e.title}` : num;
};

// Teinte stable par titre (vignettes sans image).
export function hueOf(title) {
  let h = 0;
  for (const c of String(title)) h = (h * 31 + c.codePointAt(0)) % 360;
  return h;
}

/**
 * Devine la saison (ou l'arc) depuis un nom de fichier : "S02E05", "Saison 2", "Season 2", "ARC 02", "Part 2",
 * "第2期". Retourne null si rien de fiable.
 */
export function guessSeason(name) {
  const base = name.replace(/\.[^.]+$/, '').replace(/[_.]+/g, ' ');
  const m = base.match(/\bS(\d{1,2})\s*E\d/i)
    || base.match(/\b(?:saison|season|arc|part|partie|cour)\s*-?\s*(\d{1,2})\b/i)
    || base.match(/第\s*(\d{1,2})\s*期/);
  return m ? Number(m[1]) : null;
}

export const seasonName = (series, season) => series?.season_names?.[season] || `Saison ${season}`;

// Erreur ffmpeg brute -> phrase comprehensible (le detail reste dans l'infobulle).
export function friendlyError(err) {
  const e = String(err || '');
  if (/Invalid data|moov atom not found|could not find codec|Invalid argument/i.test(e)) return 'Fichier vidéo endommagé ou incomplet : ffmpeg ne peut pas le lire. Réimporte la vidéo.';
  if (/Espace disque/i.test(e)) return e;
  if (/No such file/i.test(e)) return 'Fichier vidéo introuvable sur le serveur.';
  return e.length > 160 ? `${e.slice(0, 160)}…` : e;
}


/** Variables CSS de la couleur d'ambiance d'une serie (null : couleurs du site). */
export function accentStyle(hex) {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return undefined;
  // Texte pose sur le degrade --grad-warm, qui va de la couleur a un melange 60 % couleur / 40 % #ff8a5c :
  // on teste blanc et presque noir sur les DEUX extremites et on garde celui dont le pire contraste est le meilleur.
  const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const lum = (c) => {
    const f = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const start = rgb(hex);
  const warm = rgb('#ff8a5c');
  const end = start.map((c, k) => Math.round(c * 0.6 + warm[k] * 0.4)); // = color-mix(in srgb, hex 60%, #ff8a5c)
  const ends = [lum(start), lum(end)];
  const dark = lum(rgb('#16121f'));
  const whiteWorst = Math.min(...ends.map((l) => ratio(1, l)));
  const darkWorst = Math.min(...ends.map((l) => ratio(dark, l)));
  const onAccent = whiteWorst >= darkWorst ? '#ffffff' : '#16121f';
  return {
    '--accent': hex,
    '--on-accent': onAccent,
    '--accent-soft': `${hex}26`,
    '--grad-warm': `linear-gradient(135deg, ${hex}, color-mix(in srgb, ${hex} 60%, #ff8a5c))`,
    '--grad': `linear-gradient(135deg, ${hex}, color-mix(in srgb, ${hex} 50%, #8b5cf6))`,
    '--glow': `${hex}55`,
  };
}

/** Duree lisible : « 24 min », « 1 h 05 ». */
export function formatDurationShort(seconds) {
  if (!seconds) return null;
  const m = Math.round(seconds / 60);
  if (m < 60) return `${Math.max(1, m)} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/** Duree en horloge pour la miniature : « 24:06 ». */
export function formatClock(seconds) {
  if (!seconds) return null;
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** Date d'ajout : « aujourd'hui », « hier », « il y a 3 j », puis « le 12 nov. ». */
export function addedLabel(sqlDate) {
  if (!sqlDate) return null;
  const d = new Date(`${String(sqlDate).replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return null;
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  if (days <= 0) return "ajouté aujourd'hui";
  if (days === 1) return 'ajouté hier';
  if (days < 7) return `ajouté il y a ${days} j`;
  return `ajouté le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined })}`;
}
