// @ts-check
import { clearImageArchive, comparePaymentDomains, findImageMatches, imageFingerprint, publicSource, readImageArchive, saveImageReference } from '../sources/osint.js';
import { decodeImage, validateFile } from '../ocr/ocr.js';
import { h, tashkent } from './dom.js';

const link = (url, label) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, label);

function field(id, attrs) {
  return /** @type {HTMLInputElement} */ (h('input', { id, ...attrs }));
}

async function fingerprint(file) {
  const valid = await validateFile(file);
  if (valid.ok === false) throw new Error(valid.message);
  const decoded = await decodeImage(file);
  if (!decoded.bitmap) throw new Error(decoded.message);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 9;
  try {
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 9, 9);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.bitmap, 0, 0, 9, 9);
    const { data } = ctx.getImageData(0, 0, 9, 9);
    const gray = Array.from({ length: 81 }, (_, i) => {
      const p = i * 4;
      return 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    });
    const hash = imageFingerprint(gray);
    if (!hash) throw new Error('Rasmda solishtirish uchun tafsilot kam. Mahsulotning aniqroq rasmini tanlang.');
    return hash;
  } finally {
    decoded.bitmap.close();
  }
}

/** @param {{assetBase:string, storage:() => Storage, candidates:import('../sources/parse.js').Candidate[], onBack:() => void}} options */
export function osintView({ assetBase, storage, candidates, onBack }) {
  const payment = field('osint-payment', { type: 'text', inputmode: 'url', maxlength: 2048, required: true, autocomplete: 'off' });
  const official = field('osint-official', { type: 'text', inputmode: 'url', maxlength: 2048, autocomplete: 'off' });
  const web = [...new Set(candidates.filter((c) => c.kind === 'web').map((c) => c.host))];
  if (web.length === 1) payment.value = web[0];
  const domainOut = h('div', { class: 'stack', 'aria-live': 'polite' });
  const domainButton = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Domenni solishtirish');
  let comparison = 0;
  const onDomainChange = () => { comparison++; domainOut.replaceChildren(); };
  payment.addEventListener('input', onDomainChange);
  official.addEventListener('input', onDomainChange);
  const domainForm = h('form', { class: 'stack', onsubmit: async (e) => {
    e.preventDefault();
    const request = ++comparison;
    domainOut.textContent = 'Domen ajratilmoqda…';
    try {
      const moduleUrl = new URL('osint/index.esm.min.js', assetBase.replace(/\/?$/, '/'));
      const { parse } = /** @type {typeof import('tldts')} */ (await import(moduleUrl.href));
      if (request !== comparison) return;
      const result = comparePaymentDomains(payment.value, official.value, parse);
      const messages = {
        invalid_payment: 'E’londagi to‘lov havolasi yoki domenini tekshirib kiriting.',
        invalid_reference: 'Rasmiy xizmat domenini tekshirib kiriting.',
        missing_reference: 'Domen ajratildi. Solishtirish uchun xizmatning rasmiy domenini kiriting.',
        match: 'Ro‘yxatdan o‘tkaziladigan domenlar bir xil. To‘lov sahifasi va sotuvchining egaligi alohida tekshiriladi.',
        mismatch: 'Domenlar farq qiladi. Avans yuborishdan oldin havolani xizmatning rasmiy sahifasi orqali tasdiqlang.',
      };
      domainOut.replaceChildren(h('p', { class: result.status === 'mismatch' ? 'msg' : 'hint' }, messages[result.status]),
        ...(result.payment ? [
          h('p', { class: 'wrap' }, `E’londagi manzil: ${result.payment.host} · Domen: ${result.payment.domain}`),
          result.reference ? h('p', { class: 'wrap' }, `Siz kiritgan rasmiy domen: ${result.reference.domain}`) : null,
          link('https://lookup.icann.org/', 'Domen qaydini ICANN’da ochish'),
        ] : []));
    } catch {
      if (request === comparison) domainOut.textContent = 'Domen ro‘yxatini yuklab bo‘lmadi. Ilovani qayta ochib ko‘ring.';
    }
  } },
  h('label', { for: payment.id }, 'E’londagi to‘lov havolasi yoki domeni'), payment,
  h('label', { for: official.id }, 'To‘lov xizmatining rasmiy domeni'), official,
  h('p', { class: 'hint' }, 'Taqqoslash uchun xizmatning o‘z saytidan olingan domenni kiriting.'),
  domainButton, domainOut);

  const file = field('osint-image', { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
  const source = field('osint-image-source', { type: 'text', inputmode: 'url', maxlength: 2048, autocomplete: 'off', placeholder: 'https://t.me/kanal_nomi/123' });
  const posts = [...new Set(candidates.filter((c) => c.kind === 'telegram_public')
    .map((c) => publicSource(/^https:\/\//i.test(c.raw) ? c.raw : `https://${c.raw}`)).filter(Boolean))];
  if (posts.length === 1) source.value = posts[0];
  const imageOut = h('div', { class: 'stack', role: 'status' });
  const archiveCount = h('p', { class: 'hint' });
  const compare = /** @type {HTMLButtonElement} */ (h('button', { class: 'btn btn-primary', type: 'button' }, 'Arxivdan qidirish'));
  const save = /** @type {HTMLButtonElement} */ (h('button', { class: 'btn btn-secondary', type: 'button' }, 'Rasmni arxivga qo‘shish'));
  const clear = /** @type {HTMLButtonElement} */ (h('button', { class: 'btn btn-ghost', type: 'button' }, 'Rasm arxivini tozalash'));
  function updateCount() {
    try {
      const count = readImageArchive(storage()).length;
      archiveCount.textContent = `Shu brauzerdagi arxiv: ${count} ta yozuv.`;
      clear.disabled = count === 0;
    } catch {
      archiveCount.textContent = 'Brauzer arxivini o‘qib bo‘lmadi.';
      clear.disabled = false;
    }
  }
  updateCount();
  let busy = false;
  const sync = () => { compare.disabled = save.disabled = busy || !file.files?.length; };
  sync();
  for (const input of [file, source]) input.addEventListener('input', () => { imageOut.replaceChildren(); sync(); });
  async function inspect(saveReference) {
    const selected = file.files?.[0];
    const url = publicSource(source.value);
    if (!selected || busy) return;
    if ((saveReference || source.value.trim()) && !url) {
      imageOut.textContent = 'Ochiq HTTPS manba havolasini kiriting. Telegram uchun e’lonning aniq post havolasini ishlating.';
      return;
    }
    busy = source.disabled = file.disabled = true;
    clear.disabled = true;
    sync();
    imageOut.textContent = 'Rasm shu qurilmada solishtirilmoqda…';
    try {
      const hash = await fingerprint(selected);
      if (!imageOut.isConnected) return;
      const archive = storage();
      if (saveReference) {
        const status = saveImageReference(archive, hash, url);
        imageOut.textContent = { saved: 'Rasm izi va manba arxivga qo‘shildi.', existing: 'Bu rasm izi shu manba bilan arxivda bor.', full: 'Arxiv 100 ta yozuv bilan to‘lgan.' }[status];
        return;
      }
      const entries = readImageArchive(archive);
      const matches = findImageMatches(entries, hash, url);
      imageOut.replaceChildren(h('p', null, matches.length ? 'O‘xshash rasm izlari topildi. Manbadagi rasmni ko‘z bilan solishtiring.'
        : entries.length ? 'Mahalliy arxivda mos rasm izi topilmadi.' : 'Mahalliy arxiv bo‘sh. Avval manbali rasm qo‘shing.'),
      ...matches.slice(0, 5).map((match) => h('p', { class: 'wrap' }, link(match.source, match.source),
        ` · Arxivga qo‘shilgan: ${tashkent(match.addedAt, true)}`)));
    } catch (error) {
      imageOut.textContent = error instanceof Error && error.name === 'Error' ? error.message : 'Rasm yoki mahalliy arxiv bilan ishlashda xato yuz berdi.';
    } finally {
      busy = source.disabled = file.disabled = false;
      updateCount();
      sync();
    }
  }
  compare.onclick = () => void inspect(false);
  save.onclick = () => void inspect(true);
  clear.onclick = () => {
    if (!window.confirm('Shu brauzerdagi OSINT rasm arxivini tozalaysizmi?')) return;
    try {
      clearImageArchive(storage());
      imageOut.textContent = 'Mahalliy arxiv tozalandi.';
      updateCount();
    } catch {
      imageOut.textContent = 'Mahalliy arxivni tozalab bo‘lmadi.';
    }
  };
  const handles = [...new Set(candidates.filter((c) => c.kind === 'handle').map((c) => c.name))];
  return h('section', { class: 'view', 'aria-labelledby': 'osint-h' },
    h('h2', { id: 'osint-h' }, 'E’lonni OSINT orqali tekshirish'),
    h('section', { class: 'source-block stack' }, h('h3', null, 'To‘lov domeni'), domainForm),
    h('section', { class: 'source-block stack' }, h('h3', null, 'Mahsulot rasmi'),
      h('label', { for: file.id }, 'Mahsulot rasmini tanlang'), file,
      h('label', { for: source.id }, 'Rasm olingan ochiq e’lon havolasi'), source,
      h('p', { class: 'hint' }, 'Arxivda faqat rasm izi, manba va qo‘shilgan vaqt saqlanadi. Qidiruv shu qurilmada bajariladi.'),
      h('div', { class: 'row' }, compare, save), archiveCount, imageOut,
      h('div', { class: 'row' }, link('https://lens.google.com/', 'Google Lens’da qo‘lda qidirish'), link('https://tineye.com/', 'TinEye’da qo‘lda qidirish')),
      clear),
    handles.length ? h('section', { class: 'source-block stack' }, h('h3', null, 'E’londagi ochiq savdo nomlari'),
      h('p', { class: 'wrap' }, handles.slice(0, 10).map((name) => `@${name}`).join(', ')),
      h('p', { class: 'hint' }, 'Mos profil topilsa, ochiq post yoki rasmiy savdo sahifasidagi bog‘lovchi havolani tekshiring.'),
      link('https://www.kali.org/tools/sherlock/', 'Sherlock qo‘llanmasi')) : null,
    h('button', { class: 'btn btn-ghost', type: 'button', onclick: onBack }, 'Orqaga'));
}
