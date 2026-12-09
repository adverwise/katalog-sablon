// Powder Shop · Yılbaşı Hediye Seçkisi 2026 kataloğu (Meta, tek feed). Kampanya 31 Aralık'ta kapanır.
// Ürünler: ikas'taki "Yılbaşı Hediye Seçkisi" kategorisi, stoktaki her renk ayrı kart.
//   - İndirimli ürün: üstü çizili eski fiyat + yeni fiyat + -%X · indirimsiz ürün: tek fiyat (aynı tasarım). Fiyatlar yuvarlanmaz.
//   - Feed'e rengin stoktaki tüm bedenleri girer (piksel her bedenin varyant ID'sini gönderir), hepsi aynı görseli kullanır.
//     item_group_id = ikas ürün ID'si + renk: Meta aynı rengin bedenlerini tek kart sayar, renkleri ayrı gösterir.
//   - custom_label_0 = set grubu: stanley · giyim-ayakkabi · aksesuar · canta · diger · dusuk-deger (setleri filtrelemek için).
// Kaynak: ikas'ın varyant bazlı Facebook CSV'si (renk/beden burada) + kategori listesi için ikas'ın parent XML'i.
const fs = require('fs');
const path = require('path');

const MERCHANT = '39581dee-b538-4266-aeaa-5ae8461bdd8a';
const CATEGORY = 'Yılbaşı Hediye Seçkisi';

// Süs topundaki marka logoları (beyaz, şeffaf). Listede olmayan markada logo yerine marka adı yazılır.
const LOGO_FILES = {
  'The North Face': 'the-north-face.png', Stanley: 'stanley.png', Asics: 'asics.png', Atomic: 'atomic.png',
  Blackspade: 'blackspade.png', 'Crab Grab': 'crabgrab.png', 'Dr. Plus': 'drplus.png', 'Lib Tech': 'libtech.png',
  Sis: 'sis.png', SnoWax: 'snowax.png', Vans: 'vans.png',
};
const LOGOS = Object.fromEntries(Object.entries(LOGO_FILES).map(([b, f]) =>
  [b, 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'assets', f)).toString('base64')]));

const lower = (s) => String(s || '').toLocaleLowerCase('tr').trim();
// Varyantın rengi: Beden dışındaki ilk özellik (ikas'ta "Tekstil Rengi", "Stanley Renk", "Crab Grab" gibi farklı adlarla)
const colorOf = (it) => { const k = Object.keys(it.options || {}).find((n) => lower(n) !== 'beden'); return k ? it.options[k] : ''; };
const slug = (s) => lower(s).normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');

// Fiyatlar yuvarlanmaz, sitedeki fiyat neyse o: 1.299₺ · 3.999,20₺ (kuruş varsa iki hane). İndirim yüzdesi aşağı yuvarlanır.
const tl = (n) => { const k = Math.round(n * 100) / 100; return k.toLocaleString('tr-TR', { minimumFractionDigits: k % 1 ? 2 : 0, maximumFractionDigits: 2 }) + '₺'; };

// Set grupları (custom_label_0). Düşük değerli ürünler tasarımda kalır ama "tüm seçki" setine girmez (harcama gitmesin).
const LOW_VALUE = [/^snowax /i, /^dr\. plus /i, /peace of foam/i, /banana\s+snowboard wax/i, /^sis /i];
const APPAREL = /polar|mont|içlik|bot\b|terlik|mule|traction|fleece/i;
const ACCESSORY = /eldiven|glove|mitt|bere|beanie|balaclava|tuke|çorab|sock|baby bear set/i;
const BAG = /bag\b|çanta/i;
function groupOf(it) {
  const t = lower(it.baseTitle || it.title);
  if (LOW_VALUE.some((r) => r.test(t))) return 'dusuk-deger';
  if (lower(it.brand) === 'stanley') return 'stanley';
  if (ACCESSORY.test(t)) return 'aksesuar';
  if (APPAREL.test(t)) return 'giyim-ayakkabi';
  if (BAG.test(t)) return 'canta';
  return 'diger';
}

function prepare(items) {
  for (const it of items) {
    const c = colorOf(it);
    it.color = c;
    it.baseTitle = it.title;
    // Başlıkta renk yoksa ekle ("Crab Grab Cinch Glove" → "Crab Grab Cinch Glove - True Black")
    if (c && !lower(it.title).includes(lower(c))) it.title = `${it.title} - ${c}`;
    if (c) it.group = `${it.group}-${slug(c)}`;
    it.custom_label_0 = groupOf(it);
  }
  return {};
}

// Çantalar ve düşük değerli ürünler katalogdan çıkarıldı (Alp, 9 Aralık): feed'e hiç girmez
const inCategory = (it) => (it.categories || []).includes(CATEGORY) && !['canta', 'dusuk-deger'].includes(it.custom_label_0);

// ikas görselini en yüksek kaliteli JPEG'e çevir (webp sürümü fazla sıkıştırılmış, ince dokular kayboluyor)
const hq = (u) => String(u).replace(/(cdn\.myikas\.com\/images\/[^/]+\/[0-9a-f-]{36})\/.*$/i, '$1/image_1950.jpeg');

// Crab Grab eldiven/mitt'lerde 3. görsel beden tablosu: ilk iki görsel kullanılır
function images(it) {
  const cap = lower(it.brand) === 'crab grab' && /glove|mitt/i.test(it.baseTitle || it.title) ? 2 : 3;
  return it.images.slice(0, cap).map(hq);
}

function toProduct(it, imgs) {
  let t = it.title.trim();
  if (lower(t).startsWith(lower(it.brand) + ' ')) t = t.slice(it.brand.length + 1);
  const parts = t.split(/\s-\s?|\s\|\s?/);
  const has = it.sale > 0 && it.sale < it.price;
  const now = has ? it.sale : it.price;
  const disc = has ? Math.floor(Math.round((1 - it.sale / it.price) * 10000) / 100) : 0;
  const n = imgs.length;
  return {
    brand: it.brand, name: parts[0].trim(), sub: parts.slice(1).map((s) => s.trim()).join(' · '), hasSub: parts.length > 1,
    old: tl(it.price), now: tl(now), disc: '-%' + disc, hasDisc: has && disc >= 1,
    img1: imgs[0] || '', img2: imgs[1] || '', img3: imgs[2] || '',
    n1: n === 1, n2: n === 2, n3: n >= 3, notN2: n !== 2,
    bLogo: LOGOS[it.brand] || '',
  };
}

module.exports = {
  name: 'Powder Shop',
  site: 'https://powdershop.com.tr',
  description: 'Powder Shop · Yılbaşı Hediye Seçkisi 2026 kataloğu',
  source: {
    type: 'ikas-csv',
    merchant: MERCHANT,
    url: `https://api.myikas.com/api/admin/ms/${MERCHANT}/3edcc9a1-5fc3-4600-80ef-49f110b7f0e3/facebook/feed.csv`,
    categoryFeed: `https://ikas-exporter-app.ikasapps.com/api/exports/${MERCHANT}/cb1b4ee6-edfb-4537-86e1-f14fe461b754.xml?templateType=10&domainUrl=powdershop.com.tr&salesChannelId=3edcc9a1-5fc3-4600-80ef-49f110b7f0e3&inactiveProducts=false&storeName=powdershop&showOutStocks=false&showStockCount=false&showCurrency=true&showSalePrice=true&showMpn=false&showProductType=true&separateCategoriesWithComma=true`,
  },
  requireDiscount: false, // indirimsiz ürünler de girer (tek fiyatla)
  maxImgs: 3,
  template: path.join(__dirname, 'template.html'),
  logo: path.join(__dirname, 'assets', 'logo.png'),
  prepare,
  images,
  toProduct,
  feeds: [
    { key: 'yilbasi', template: 'Y', title: 'Yılbaşı Hediye Seçkisi', select: inCategory },
  ],
};
