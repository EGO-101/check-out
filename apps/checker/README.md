# CHECK-OUT v1

Xabarni kiriting yoki skrinshot tanlang. Skrinshotdan o‘qilgan matnni asl rasm bilan solishtiring, kerakli joyini tahrirlang va belgilangan son hamda nomlarni tasdiqlang. CHECK-OUT shoshilinch avans va boshqaruv berilishidan oldin pul so‘rash belgilarini ko‘rsatadi. Natija sotuvchiga ishonch kafolatini bermaydi.

**E’lonni OSINT orqali tekshirish** oynasida to‘lov havolasini xizmatning rasmiy domeni bilan solishtiring. Avvalgi mahsulot rasmini ochiq e’lon havolasi bilan arxivga qo‘shing va keyingi rasmni **Arxivdan qidirish** orqali tekshiring. Rasm izlari va manba havolalari shu brauzerda saqlanadi. ICANN, Google Lens va TinEye alohida sahifada ochiladi.

## Telefon va kompyuter

1. ZIP’ni kompyuterga oching. Windows kompyuterda Node.js 22 yoki yangirog‘i o‘rnatilgan bo‘lsin.
2. `TELEFONDA-OCHISH.cmd` faylini ishga tushiring.
3. Telefon va kompyuterni bir Wi-Fi tarmog‘iga ulang. Konsoldagi telefon manzilini Chrome yoki Safari’da oching. Bir nechta manzil chiqsa, Wi-Fi adapteriga tegishlisini tanlang. Windows Firewall so‘rasa, uy yoki ishning ishonchli xususiy tarmog‘i uchun ruxsat bering.

HTTPS orqali ulashish uchun `site/` ichidagi fayllarni birgalikda statik hostingga yuklang. JavaScript, WASM va `.traineddata.gz` fayllari saytning o‘zidan ochilishi kerak. `index.html`ni brauzerda fayl sifatida ochish o‘rniga HTTP yoki HTTPS manzilidan foydalaning.

Rasm formati PNG, JPEG yoki WebP, hajmi 8 MiB va 16 megapikselgacha. Katta yoki uzun skrinshotda kerakli matn atrofidagi qismni belgilang. Brauzer OCR modellari va kodni yuklaydi, tanlangan matn va rasm qurilmada qoladi.
