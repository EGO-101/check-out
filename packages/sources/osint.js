// @ts-check
import { classifyUrl } from './parse.js';

const ARCHIVE_KEY = 'checkout:osint-images:v1';
const ARCHIVE_LIMIT = 100;
const HEX = /^[0-9a-f]{32}$/;

/**
 * Compare registrable domains using the locally bundled Public Suffix List.
 * @param {string} link
 * @param {string} official
 * @param {typeof import('tldts').parse} parse
 */
export function comparePaymentDomains(link, official, parse) {
  const get = (value) => {
    const candidate = classifyUrl(value.trim());
    if (candidate.kind !== 'web' || !candidate.host) return null;
    const result = parse(candidate.host, { allowPrivateDomains: true });
    return !result.isIp && (result.isIcann || result.isPrivate) && result.domain
      ? { host: candidate.host, domain: result.domain } : null;
  };
  const payment = get(link);
  const reference = official.trim() ? get(official) : null;
  const status = !payment ? 'invalid_payment'
    : !official.trim() ? 'missing_reference'
      : !reference ? 'invalid_reference'
        : payment.domain === reference.domain ? 'match' : 'mismatch';
  return { status, payment, reference };
}

/** Only public HTTPS evidence links. Drop query and fragment before storage. */
export function publicSource(value) {
  try {
    const url = new URL(value.trim());
    const candidate = classifyUrl(url.href);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    if (['t.me', 'www.t.me', 'telegram.me'].includes(url.hostname.replace(/\.$/, ''))) {
      const match = url.pathname.match(/^\/(?:s\/)?([a-z][a-z0-9_]{3,31})\/(\d+)\/?$/i);
      return match && candidate.kind !== 'telegram_invite' && match[1].toLowerCase() !== 'joinchat'
        ? `https://t.me/${match[1].toLowerCase()}/${match[2]}` : null;
    }
    if (candidate.kind !== 'web' || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(url.hostname)) return null;
    return url.origin + url.pathname;
  } catch {
    return null;
  }
}

/** dHash across rows and columns of a downsampled 9×9 grayscale image. */
export function imageFingerprint(/** @type {ArrayLike<number>} */ pixels) {
  if (pixels.length !== 81 || Math.max(...Array.from(pixels)) - Math.min(...Array.from(pixels)) < 20) return null;
  const bits = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const i = y * 9 + x;
      bits.push(pixels[i] > pixels[i + 1] ? 1 : 0, pixels[i] > pixels[i + 9] ? 1 : 0);
    }
  }
  return Array.from({ length: 32 }, (_, i) => parseInt(bits.slice(i * 4, i * 4 + 4).join(''), 2).toString(16)).join('');
}

function distance(a, b) {
  const bitCount = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
  return [...a].reduce((sum, digit, i) => sum + bitCount[parseInt(digit, 16) ^ parseInt(b[i], 16)], 0);
}

/** @typedef {{hash:string, source:string, addedAt:string}} ImageReference */

/** @returns {ImageReference[]} */
export function readImageArchive(storage) {
  const entries = JSON.parse(storage.getItem(ARCHIVE_KEY) ?? '[]');
  return Array.isArray(entries) ? entries.filter((e) => e && typeof e.hash === 'string' && HEX.test(e.hash)
    && typeof e.source === 'string' && publicSource(e.source) === e.source && typeof e.addedAt === 'string'
    && Number.isFinite(Date.parse(e.addedAt))).slice(0, ARCHIVE_LIMIT) : [];
}

export function findImageMatches(entries, hash, currentSource = null) {
  return entries.filter((e) => e.source !== currentSource)
    .map((e) => ({ ...e, distance: distance(e.hash, hash) }))
    .filter((e) => e.distance <= 8).sort((a, b) => a.distance - b.distance);
}

export function saveImageReference(storage, hash, source) {
  const entries = readImageArchive(storage);
  if (entries.some((e) => e.hash === hash && e.source === source)) return 'existing';
  if (entries.length >= ARCHIVE_LIMIT) return 'full';
  storage.setItem(ARCHIVE_KEY, JSON.stringify([{ hash, source, addedAt: new Date().toISOString() }, ...entries]));
  return 'saved';
}

export function clearImageArchive(storage) {
  storage.removeItem(ARCHIVE_KEY);
}
