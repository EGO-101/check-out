import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { chromium, webkit, devices } from 'playwright';

const bundle = process.env.CHECKOUT_TEST_BUNDLE;
const previewArgs = bundle ? [join(bundle, 'preview-checker.mjs'), join(bundle, 'site'), '--lan'] : ['tools/preview-checker.mjs'];
const preview = spawn(process.execPath, previewArgs, {
  env: { ...process.env, CHECKOUT_CHECKER_PORT: '0' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const closed = once(preview, 'exit');
try {
  const previewOrigin = await Promise.race([
    once(preview.stdout, 'data').then(([chunk]) => String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]),
    closed.then(([code]) => { throw new Error(`Preview exited: ${code}`); }),
  ]);
  assert.ok(previewOrigin);
  const url = new URL(previewOrigin);
  if (bundle && process.env.CHECKOUT_TEST_HOST) url.hostname = process.env.CHECKOUT_TEST_HOST;
  const origin = url.origin;

  const safari = process.argv.includes('--webkit');
  const browser = safari ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
  try {
    const phone = safari ? devices['iPhone 13'] : devices['Pixel 7'];
    const page = await browser.newPage({ ...phone, defaultBrowserType: undefined });
    const unexpected = [];
    page.on('pageerror', error => unexpected.push(error.message));
    await page.route('**/*', route => {
      const request = route.request();
      if (request.method() === 'GET' && request.url().startsWith(origin + '/')) return route.continue();
      unexpected.push(`${request.method()} ${request.url()}`);
      return route.abort();
    });
    await page.goto(origin);
    const input = page.getByLabel('Xabar matni');
    const tools = page.getByText('Tezkor panel', { exact: true });
    await tools.tap();
    await page.getByRole('button', { name: 'Tekshiruvni ochish' }).tap();
    assert.equal(await input.evaluate(element => element === document.activeElement), true);
    await page.getByRole('button', { name: 'Sinab ko‘rish' }).tap();
    await page.getByRole('heading', { name: 'Pulni hozircha yubormang' }).waitFor();
    await page.getByRole('button', { name: 'Tozalash' }).tap();
    await input.fill('Олдин пул, кейин админ.');
    await page.getByRole('button', { name: 'Tekshirish', exact: true }).tap();
    await page.getByRole('heading', { name: 'Pulni hozircha yubormang' }).waitFor();
    assert.match(await page.locator('mark').first().innerText(), /Олдин пул/);
    await page.getByRole('button', { name: 'Tozalash' }).tap();
    assert.equal(await input.inputValue(), '');

    const base64 = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1000;
      canvas.height = 220;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#111';
      ctx.font = '52px Arial';
      ctx.fillText('Kanal narxi 450 000 som.', 24, 78);
      ctx.fillText('Oldin pul, keyin admin.', 24, 160);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await tools.tap();
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Skrinshot yuklash' }).tap(),
    ]);
    await chooser.setFiles({ name: 'skrinshot.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') });
    await page.getByRole('button', { name: 'Matnni o‘qish (OCR)' }).tap();
    const ocr = page.locator('pre.raw');
    await ocr.waitFor({ timeout: 50_000 });
    assert.match(await ocr.innerText(), /Oldin pul, keyin admin/i);
    const confirm = page.getByRole('button', { name: 'Tasdiqlash va tahlil qilish' });
    assert.ok(await confirm.isDisabled());
    for (const checkbox of await page.getByRole('checkbox').all()) await checkbox.check();
    await confirm.tap();
    await page.getByRole('heading', { name: 'Pulni hozircha yubormang' }).waitFor();

    await page.getByRole('button', { name: 'Tozalash' }).tap();
    const cyrillicJpeg = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1000;
      canvas.height = 140;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#111';
      ctx.font = '54px Arial';
      ctx.fillText('Олдин пул, кейин админ.', 24, 94);
      return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
    });
    await page.locator('input[type=file]').setInputFiles({
      name: 'xabar.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(cyrillicJpeg, 'base64'),
    });
    await page.getByRole('button', { name: 'Matnni o‘qish (OCR)' }).tap();
    await ocr.waitFor({ timeout: 50_000 });
    assert.match(await ocr.innerText(), /кейин админ/i);
    for (const checkbox of await page.getByRole('checkbox').all()) await checkbox.check();
    await confirm.tap();
    await page.getByRole('heading', { name: 'Pulni hozircha yubormang' }).waitFor();

    await page.getByRole('button', { name: 'E’lonni OSINT orqali tekshirish' }).tap();
    await page.getByLabel('E’londagi to‘lov havolasi yoki domeni').fill('https://example.co.uk.pay-demo.net/order');
    await page.getByLabel('To‘lov xizmatining rasmiy domeni').fill('example.co.uk');
    await page.getByRole('button', { name: 'Domenni solishtirish' }).tap();
    await page.getByText('Domenlar farq qiladi.', { exact: false }).waitFor();
    const reference = { name: 'malum-rasm.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
    await page.getByLabel('Mahsulot rasmini tanlang').setInputFiles(reference);
    await page.getByLabel('Rasm olingan ochiq e’lon havolasi').fill('https://t.me/demo_shop/12?tracking=demo');
    await page.getByRole('button', { name: 'Rasmni arxivga qo‘shish' }).tap();
    await page.getByText('Rasm izi va manba arxivga qo‘shildi.').waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'E’lonni OSINT orqali tekshirish' }).tap();
    await page.getByLabel('Mahsulot rasmini tanlang').setInputFiles(reference);
    await page.getByLabel('Rasm olingan ochiq e’lon havolasi').fill('https://t.me/demo_shop/16');
    await page.getByRole('button', { name: 'Arxivdan qidirish' }).tap();
    const match = page.getByRole('link', { name: 'https://t.me/demo_shop/12' });
    await match.waitFor();
    assert.equal(await match.getAttribute('href'), 'https://t.me/demo_shop/12');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await page.getByText('Sinov bitimi').count(), 0);
    assert.deepEqual(unexpected, []);
    console.log(`${safari ? 'WebKit / iPhone 13' : 'Chrome / Pixel 7'}: matn, OCR, OSINT domeni, rasm arxivi va lokal so‘rovlar — OK`);
  } finally {
    await browser.close();
  }
} finally {
  preview.kill();
  await closed;
}
