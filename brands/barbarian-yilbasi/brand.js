// Barbarian Woman · Yılbaşı 2026 "Gifting Season" şablonlu katalog (indirim yok, normal fiyat).
// Tasarım 8 Aralık 2026'da Alp ile onaylandı: kış örgüsü çerçeve, bordo kurdele + fiyonk, hediye etiketi, kar.
// Görsel düzeni ürünün görsel sayısına göre: 3+ = standart, 2 = sağ üstte birinci görselden yakın plan,
// 1 = yakın plan + sağ altta aynı modelin diğer renkleri (+N RENK); başka renk yoksa büyük hediye etiketi.
const path = require('path');
const bf = require('../barbarian/brand.js');
const { model, side, buildSetPrices } = bf._internals;

const DRESS_COLLECTION = 'fw-dresses';
const isSetPiece = (it) => model(it) && side(it);
const isWinterDress = (it) => (it.collections || []).includes(DRESS_COLLECTION);
const upper = (s) => String(s || '').toLocaleUpperCase('tr');
const tl = (n) => n.toLocaleString('tr-TR') + '₺';

// Aynı başlıktaki (= aynı model, farklı renk) stoktaki diğer ürünlerin ilk görselleri
function buildColors(items) {
  const byTitle = new Map(); // title -> Map(product_id -> first image)
  for (const it of items) {
    if (it.availability !== 'in stock' || !it.images.length) continue;
    const t = upper(it.title);
    if (!byTitle.has(t)) byTitle.set(t, new Map());
    const m = byTitle.get(t);
    if (!m.has(it.product_id)) m.set(it.product_id, it.images[0]);
  }
  return (it) => {
    const m = byTitle.get(upper(it.title));
    if (!m) return null;
    const others = [...m.entries()].filter(([pid]) => pid !== it.product_id).map(([, img]) => img);
    return others.length ? { n: others.length, imgs: others.slice(0, 4) } : null;
  };
}

// Elle ayarlanan yakın plan (2 görselli ürünlerde sağ üst): cy/cx görselin oranı, z yakınlaştırma
const ZOOM = [
  [/^jade-trackpant/, { cy: 0.66, z: 2.0, cx: 0.55 }], // alt bacaktaki Barbarian yazısı
  [/^yoko-trackpant-4$/, { cy: 0.22, z: 1.6 }],        // kalçadaki logo kesilmeden
  [/^yoko-trackpant-3$/, { cy: 0.14, z: 2.2 }],        // puantiyeli: bel
];
// Takımın karşı parçası (üst ↔ alt) adayları: aynı model, karşı taraf, stokta, görselli. Aynı renkteki parçayı
// şablon görsel renginden seçer (handle numaraları renklerle her modelde eşleşmiyor).
// Aynı renkte karşı parçası stokta olmayanlar (renk eşleştirmesi yanlış parça seçiyordu): renk seçenekleri gösterilir
// Aynı renkte karşı parçası stokta olmayanlar: sağ altta hediye etiketi durur
const NOPAIR = new Set(['maddy-top-5', 'jade-hoodie-4', 'kella-trackpant', 'gilda-zipper-2']);
// Renk eşleşmesi elle verilenler (karşı parçanın handle'ı)
const PAIRFIX = { 'jade-hoodie': 'jade-trackpant', 'maddy-pant-1': 'maddy-top-4', 'elle-pant': 'elle-top' };
function buildPairs(items) {
  const m = new Map();
  for (const it of items) {
    if (!isSetPiece(it) || it.availability !== 'in stock' || !it.images.length) continue;
    const k = `${model(it)}|${side(it)}`;
    if (!m.has(k)) m.set(k, new Map());
    if (!m.get(k).has(it.product_id)) m.get(k).set(it.product_id, it.images[0].replace(/width=1080/, 'width=1600'));
  }
  return (it) => [...(m.get(`${model(it)}|${side(it) === 'top' ? 'bottom' : 'top'}`) || new Map()).values()];
}
function toProduct(it, imgs, ctx) {
  const set = ctx.setPrice(it);
  const title = upper(it.title);
  const kind = side(it) || (isWinterDress(it) ? 'dress' : 'top');
  const p = { title, new: tl(Math.ceil(it.sale)), set: null /* takım fiyatı gösterilmiyor (Alp, 15 Aralık) */, imgs, kind };
  // Elbiselerde indirim: eski fiyat üstü çizili + indirim oranı rozeti (oran aşağı yuvarlanır, olduğundan büyük görünmez)
  if (it.price > it.sale) { p.old = tl(Math.ceil(it.price)); p.disc = Math.floor(Math.round((1 - it.sale / it.price) * 10000) / 100); }
  if (imgs.length === 1) { p.colors = ctx.colors(it); if (PAIRFIX[it.handle]) p.pairFix = ctx.byHandle(PAIRFIX[it.handle]); else if (NOPAIR.has(it.handle)) p.noPair = true; else { const pr = ctx.pair(it); if (pr.length) p.pairs = pr; } }
  if (imgs.length === 2) { const z = ZOOM.find(([re]) => re.test(it.handle || '')); if (z) p.zoom = z[1]; }
  return p;
}

module.exports = {
  name: 'Barbarian Woman',
  site: 'https://barbarianwoman.com',
  description: 'Barbarian Woman yılbaşı 2026 "Gifting Season" katalogları',
  gender: 'female', ageGroup: 'adult',
  googleCategory: 'Apparel & Accessories > Clothing > Activewear',
  source: { type: 'shopify', site: 'https://barbarianwoman.com', collections: [DRESS_COLLECTION] },
  requireDiscount: false, // yılbaşında indirim yok: normal fiyat gösterilir
  maxImgs: 5, // sağ alt için en iyi görseli seçebilmek adına 5 görsel (sağ üst = 3. görsel)
  template: path.join(__dirname, 'template.html'),
  logo: path.join(__dirname, 'assets', 'logo.png'),
  // Tek feed; Meta'da ürün setleri custom_label_0 ile ayrılır: takim = takım parçaları, elbise = kış elbiseleri
  prepare: (items) => { for (const it of items) { if (isWinterDress(it)) it.custom_label_0 = 'elbise'; else if (isSetPiece(it)) it.custom_label_0 = 'takim'; } return ({ setPrice: buildSetPrices(items), colors: buildColors(items), pair: buildPairs(items), byHandle: (h) => { const x = items.find((i) => i.handle === h && i.images.length); return x ? x.images[0].replace(/width=1080/, 'width=1600') : null; } }); },
  feeds: [
    { key: 'yilbasi', template: 'X1', title: 'Gifting Season · Takım parçaları + kış elbiseleri', select: (it) => isSetPiece(it) || isWinterDress(it) },
    // TikTok 9:16 (aynı tasarım, güvenli alana küçültülmüş kart); yalnız CSV üretir: feeds/yilbasi.tiktok.csv
    { key: 'tt-yilbasi', template: 'X1V', height: 1920, tiktok: true, tiktokCsv: 'yilbasi', title: 'Gifting Season · TikTok 9:16', select: (it) => isSetPiece(it) || isWinterDress(it) },
  ],
  // Yakın plan kırpmalarda netlik için kaynağı 1600px iste (ortak motor 1080 istiyor)
  images: (it) => it.images.map((u) => u.replace(/width=1080/, 'width=1600')),
  toProduct,
};
