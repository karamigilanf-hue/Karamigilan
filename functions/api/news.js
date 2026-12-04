const SOURCES = [
  { name: "ایسنا", url: "https://www.isna.ir/rss" },
  { name: "خبرگزاری مهر", url: "https://www.mehrnews.com/rss" },
  { name: "خبرگزاری تسنیم", url: "https://www.tasnimnews.com/fa/rss/feed/0/8/0/%D9%85%D9%87%D9%85%D8%AA%D8%B1%DB%8C%D9%86-%D8%A7%D8%AE%D8%A8%D8%A7%D8%B1-%D8%AA%D8%B3%D9%86%DB%8C%D9%85" },
  { name: "باشگاه خبرنگاران جوان", url: "https://www.yjc.ir/fa/rss/allnews" },
  { name: "خبرآنلاین", url: "https://www.khabaronline.ir/rss" },
  { name: "عصر ایران", url: "https://www.asriran.com/fa/rss/allnews" },
  { name: "تابناک", url: "https://www.tabnak.ir/fa/rss/allnews" }
];

const LEGAL_TERMS = [
  "حقوقی", "قضایی", "قوه قضاییه", "دادگستری", "دادگاه", "دادسرا",
  "دادستان", "قاضی", "وکیل", "وکالت", "قانون", "قوانین", "مقررات",
  "لایحه", "مجلس", "دیوان عالی", "دیوان عدالت", "شورای نگهبان",
  "رأی وحدت رویه", "آیین‌نامه", "آیین نامه", "دادرسی", "کیفری",
  "جرم", "جرائم", "مجازات", "محکوم", "متهم", "بازداشت", "زندانی",
  "سازمان بازرسی", "ثبت اسناد", "تعزیرات", "پرونده قضایی", "قانون‌گذاری"
];

function localName(element) {
  return String(element.localName || element.nodeName || "").split(":").pop().toLowerCase();
}

function fieldText(node, names) {
  const wanted = new Set(names.map((name) => name.toLowerCase()));
  const elements = Array.from(node.getElementsByTagName("*"));
  const found = elements.find((element) => wanted.has(localName(element)));
  if (!found) return "";
  return found.textContent || found.getAttribute("href") || "";
}

function cleanText(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[|\]\]>/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(?:p|div|li|h[1-6])\s*>/gi, ". ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/\s+/g, " ")
    .replace(/\s+([،؛.!؟])/g, "$1")
    .trim();
}

function excerpt(value, max = 460) {
  const text = cleanText(value);
  if (text.length <= max) return text;
  const shortened = text.slice(0, max);
  const boundary = Math.max(shortened.lastIndexOf("،"), shortened.lastIndexOf(" "));
  return shortened.slice(0, boundary > max * 0.7 ? boundary : max).replace(/[،؛,:\s]+$/, "") + "…";
}

function parseFeed(xml, source) {
  const document = new DOMParser().parseFromString(xml, "application/xml");
  if (document.getElementsByTagName("parsererror").length) return [];
  let entries = Array.from(document.getElementsByTagName("item"));
  if (!entries.length) entries = Array.from(document.getElementsByTagName("entry"));

  return entries.map((entry) => {
    const title = cleanText(fieldText(entry, ["title"]));
    const linkNode = Array.from(entry.getElementsByTagName("*")).find((element) => localName(element) === "link");
    const link = linkNode ? (linkNode.getAttribute("href") || linkNode.textContent || "").trim() : "";
    const description = fieldText(entry, ["encoded", "description", "summary", "content"]);
    const published = fieldText(entry, ["pubdate", "published", "updated", "date"]);
    const date = Date.parse(published);
    let url = "";
    try {
      const parsed = new URL(link);
      if (parsed.protocol === "https:") url = parsed.href;
    } catch {}
    const summary = excerpt(description);
    return { title, url, summary, publishedAt: Number.isFinite(date) ? new Date(date).toISOString() : null, source: source.name };
  }).filter((item) => item.title && item.url && item.publishedAt && item.summary.length >= 45);
}

function relevant(item) {
  const text = (item.title + " " + item.summary).toLocaleLowerCase("fa");
  return LEGAL_TERMS.some((term) => text.includes(term));
}

function normalizeTitle(value) {
  return value.toLocaleLowerCase("fa").replace(/[\u200c\sـ،؛:,.!?؟"'«»()\[\]{}]/g, "");
}

async function readSource(source) {
  try {
    const response = await fetch(source.url, {
      headers: {
        "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
        "User-Agent": "KaramigilanLegalNews/1.0 (+https://karamigilan.ir/news.html)"
      },
      cf: { cacheTtl: 300, cacheEverything: true }
    });
    if (!response.ok) return [];
    const xml = await response.text();
    return parseFeed(xml, source);
  } catch {
    return [];
  }
}

export async function onRequestGet({ request }) {
  const cache = caches.default;
  const cacheKey = new Request(new URL(request.url).origin + "/api/news");
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const batches = await Promise.all(SOURCES.map(readSource));
  const now = Date.now();
  const cutoff = now - 24 * 60 * 60 * 1000;
  const all = batches.flat().filter((item) => {
    const published = Date.parse(item.publishedAt);
    return published <= now + 10 * 60 * 1000 && published >= cutoff && relevant(item);
  });

  const seen = new Set();
  const items = all
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .filter((item) => {
      const key = normalizeTitle(item.title);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 10);

  const response = new Response(JSON.stringify({
    items,
    updatedAt: new Date().toISOString(),
    windowHours: 24,
    sourceCount: batches.filter((batch) => batch.length).length,
    totalSources: SOURCES.length
  }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=600",
      "X-Content-Type-Options": "nosniff"
    }
  });
  await cache.put(cacheKey, response.clone());
  return response;
}
