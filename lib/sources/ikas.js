// ikas'ın Meta için ürettiği feed'leri (XML veya CSV) okur ve tek tip ürün kayıtlarına çevirir.
// Powder Shop motorundan alındı; marka taşındığında kullanılacak.
const { XMLParser } = require('fast-xml-parser');
const { parse } = require('csv-parse/sync');


const { fetchText } = require('../net');
let MERCHANT = '';

const money = (s) => {
  if (s === undefined || s === null) return 0;
  const n = parseFloat(String(s).replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

// Her ikas görselini 1080px webp'ye çevir (ikas görsel kimliği aynı kalır).
function normImage(u) {
  if (!u || !String(u).trim()) return null;
  if (/\/videos\/|\.(mp4|mov|webm)(\?|$)/i.test(String(u))) return null; // ikas bazen video da koyuyor
  const m = String(u).trim().match(/cdn\.myikas\.com\/images\/[^/]+\/([0-9a-f-]{36})\//i);
  return m ? `https://cdn.myikas.com/images/${MERCHANT}/${m[1]}/image_1080.webp` : String(u).trim();
}

function uniqImages(list) {
  const out = [];
  for (const u of list) {
    const n = normImage(u);
    if (n && !out.includes(n)) out.push(n);
  }
  return out;
}

const arr = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

function fromXml(text) {
  const parser = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true, parseTagValue: false, trimValues: true });
  const doc = parser.parse(text);
  return arr(doc.rss.channel.item).map((it) => ({
    id: String(it.id),
    group: it.item_group_id ? String(it.item_group_id) : '',
    title: String(it.title || ''),
    description: String(it.description || ''),
    link: String(it.link || ''),
    brand: String(it.brand || ''),
    availability: String(it.availability || ''),
    condition: String(it.condition || 'new'),
    price: money(it.price),
    sale: money(it.sale_price),
    gtin: it.gtin ? String(it.gtin) : '',
    google_product_category: it.google_product_category ? String(it.google_product_category) : '',
    product_type: it.product_type ? String(it.product_type) : '',
    images: uniqImages([it.image_link, ...arr(it.additional_image_link)]),
  }));
}

function fromCsv(text) {
  const rows = parse(text, { columns: true, skip_empty_lines: true, relax_quotes: true, relax_column_count: true });
  return rows.map((r) => ({
    id: r.id,
    group: r.item_group_id || '',
    title: r.title || '',
    description: r.description || '',
    link: r.link || '',
    brand: r.brand || '',
    availability: r.availability || '',
    condition: r.condition || 'new',
    price: money(r.price),
    sale: money(r.sale_price),
    gtin: r.gtin || '',
    google_product_category: r.google_product_category || '',
    product_type: r.product_type || '',
    images: uniqImages([r.image_link, ...String(r.additional_image_link || '').split(',')]),
    // Varyant özellikleri ("Tekstil Rengi:Siyah,Beden:M" → { 'Tekstil Rengi': 'Siyah', Beden: 'M' }); yalnızca eklenen alan
    options: parseAttrs(r.additional_variant_attribute),
  }));
}

function parseAttrs(s) {
  const out = {};
  for (const part of String(s || '').split(',')) {
    const i = part.indexOf(':');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

// İsteğe bağlı: ikas'ın kategori listesini taşıyan XML feed'i (product_type = virgülle ayrılmış tüm kategoriler).
// CSV feed'inde product_type yalnızca ilk kategori olduğu için, kategoriye göre seçim yapan markalar
// src.categoryFeed verir; her kayda ürününün (item_group_id) tüm kategorileri `categories` olarak eklenir.
async function attachCategories(items, url) {
  const parser = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true, parseTagValue: false, trimValues: true });
  const doc = parser.parse(await fetchText(url));
  const byGroup = new Map();
  for (const it of arr(doc.rss.channel.item)) {
    const g = String(it.item_group_id || it.id);
    const cats = String(it.product_type || '').split(',').map((c) => c.trim()).filter(Boolean);
    byGroup.set(g, [...new Set([...(byGroup.get(g) || []), ...cats])]);
  }
  for (const it of items) it.categories = byGroup.get(it.group) || [];
  return items;
}

async function load(src) {
  MERCHANT = src.merchant || '';
  const text = await fetchText(src.url);
  const items = src.type === 'ikas-csv' ? fromCsv(text) : fromXml(text);
  return src.categoryFeed ? attachCategories(items, src.categoryFeed) : items;
}

module.exports = { load, fromXml, fromCsv };
