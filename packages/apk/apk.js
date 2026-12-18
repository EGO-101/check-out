// @ts-check
/**
 * Local APK inspector (MVP-016). Runs in the browser; the file is never uploaded.
 * - ZIP: reads the central directory, extracts AndroidManifest.xml (stored or deflate via
 *   DecompressionStream('deflate-raw')).
 * - AXML: a real Android Binary XML reader — string pool (UTF-16 and UTF-8), start-element chunks
 *   and typed attribute values — not a text regex over the bytes.
 * - Result: package name, every requested permission and the ones fraud APKs rely on.
 */

/** Permissions that let an app steal codes, act for the user or install more payloads. */
export const DANGEROUS = Object.freeze({
  'android.permission.RECEIVE_SMS': 'high', 'android.permission.READ_SMS': 'high', 'android.permission.SEND_SMS': 'high',
  'android.permission.BIND_ACCESSIBILITY_SERVICE': 'high', 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE': 'high',
  'android.permission.REQUEST_INSTALL_PACKAGES': 'medium', 'android.permission.SYSTEM_ALERT_WINDOW': 'medium',
  'android.permission.READ_CONTACTS': 'medium', 'android.permission.READ_CALL_LOG': 'medium', 'android.permission.CALL_PHONE': 'medium',
  'android.permission.QUERY_ALL_PACKAGES': 'medium', 'android.permission.READ_PHONE_STATE': 'low', 'android.permission.RECEIVE_BOOT_COMPLETED': 'low',
});

const u16 = (/** @type {DataView} */ v, /** @type {number} */ o) => v.getUint16(o, true);
const u32 = (/** @type {DataView} */ v, /** @type {number} */ o) => v.getUint32(o, true);

/** @param {Uint8Array} buf @returns {{name:string, method:number, compSize:number, size:number, offset:number}[]} */
export function zipEntries(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) if (u32(v, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw Object.assign(new Error('not_zip'), { code: 'not_zip' });
  const count = u16(v, eocd + 10);
  let p = u32(v, eocd + 16);
  const out = [];
  for (let i = 0; i < count; i++) {
    if (u32(v, p) !== 0x02014b50) throw Object.assign(new Error('bad_zip'), { code: 'bad_zip' });
    const method = u16(v, p + 10), compSize = u32(v, p + 20), size = u32(v, p + 24);
    const nameLen = u16(v, p + 28), extraLen = u16(v, p + 30), commentLen = u16(v, p + 32), offset = u32(v, p + 42);
    out.push({ name: new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nameLen)), method, compSize, size, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** @param {Uint8Array} buf @param {{method:number, compSize:number, offset:number}} e @returns {Promise<Uint8Array>} */
export async function zipRead(buf, e) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (u32(v, e.offset) !== 0x04034b50) throw Object.assign(new Error('bad_zip'), { code: 'bad_zip' });
  const start = e.offset + 30 + u16(v, e.offset + 26) + u16(v, e.offset + 28);
  const data = buf.subarray(start, start + e.compSize);
  if (e.method === 0) return data;
  if (e.method !== 8) throw Object.assign(new Error('zip_method'), { code: 'zip_method' });
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([/** @type {any} */ (data)]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Android Binary XML → elements with resolved attribute values. @param {Uint8Array} buf */
export function parseAxml(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (u16(v, 0) !== 0x0003) throw Object.assign(new Error('not_axml'), { code: 'not_axml' });
  /** @type {string[]} */ let strings = [];
  /** @type {{name:string, attrs:Record<string,string>}[]} */ const elements = [];
  let p = u16(v, 2);
  while (p + 8 <= buf.length) {
    const type = u16(v, p), headerSize = u16(v, p + 2), size = u32(v, p + 4);
    if (size < 8 || p + size > buf.length) break;
    if (type === 0x0001) strings = readStringPool(buf, v, p);
    else if (type === 0x0102) {
      const ext = p + headerSize;
      const name = strings[u32(v, ext + 4)] ?? '';
      const attrStart = u16(v, ext + 8), attrSize = u16(v, ext + 10), attrCount = u16(v, ext + 12);
      /** @type {Record<string,string>} */ const attrs = {};
      for (let i = 0; i < attrCount; i++) {
        const a = ext + attrStart + i * attrSize;
        const an = strings[u32(v, a + 4)] ?? '';
        const raw = u32(v, a + 8);
        const dataType = buf[a + 15], data = u32(v, a + 16);
        attrs[an] = raw !== 0xffffffff ? (strings[raw] ?? '') : dataType === 0x03 ? (strings[data] ?? '') : dataType === 0x12 ? String(data !== 0) : String(data);
      }
      elements.push({ name, attrs });
    }
    p += size;
  }
  return { strings, elements };
}

/** @param {Uint8Array} buf @param {DataView} v @param {number} p */
function readStringPool(buf, v, p) {
  const count = u32(v, p + 8), flags = u32(v, p + 16), stringsStart = u32(v, p + 20);
  const utf8 = (flags & 0x100) !== 0;
  const base = p + stringsStart;
  const out = [];
  for (let i = 0; i < count; i++) {
    let o = base + u32(v, p + u16(v, p + 2) + i * 4);
    if (utf8) {
      let n = buf[o++]; if (n & 0x80) o++; // utf16 length (skipped)
      let len = buf[o++]; if (len & 0x80) len = ((len & 0x7f) << 8) | buf[o++];
      out.push(new TextDecoder().decode(buf.subarray(o, o + len)));
    } else {
      let len = u16(v, o); o += 2;
      if (len & 0x8000) { len = ((len & 0x7fff) << 16) | u16(v, o); o += 2; }
      let s = ''; for (let k = 0; k < len; k++) s += String.fromCharCode(u16(v, o + k * 2));
      out.push(s);
    }
  }
  return out;
}

/**
 * @param {Uint8Array} buf the whole .apk
 * @returns {Promise<{ok:true, packageName:string, permissions:string[], dangerous:{name:string, sev:string}[], level:'high'|'caution'|'low'} | {ok:false, code:string}>}
 */
export async function analyseApk(buf) {
  try {
    const entries = zipEntries(buf);
    const man = entries.find((e) => e.name === 'AndroidManifest.xml');
    if (!man) return { ok: false, code: 'no_manifest' };
    if (man.size > 4 * 1024 * 1024) return { ok: false, code: 'manifest_too_big' };
    const { elements } = parseAxml(await zipRead(buf, man));
    const packageName = elements.find((e) => e.name === 'manifest')?.attrs.package ?? '';
    const perms = new Set();
    for (const e of elements) {
      if (/^uses-permission(?:-sdk-23)?$/.test(e.name) && e.attrs.name) perms.add(e.attrs.name);
      // services declare e.g. android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"
      if (e.name === 'service' && e.attrs.permission) perms.add(e.attrs.permission);
    }
    const permissions = [...perms].sort();
    const dangerous = permissions.filter((x) => x in DANGEROUS).map((name) => ({ name, sev: /** @type {any} */ (DANGEROUS)[name] }));
    const level = dangerous.some((d) => d.sev === 'high') ? 'high' : dangerous.filter((d) => d.sev === 'medium').length >= 1 ? 'caution' : 'low';
    return { ok: true, packageName, permissions, dangerous, level };
  } catch (e) {
    return { ok: false, code: /** @type {any} */ (e).code || 'parse_failed' };
  }
}
