const SOURCES = [
  { name: "ایسنا", url: "https://www.isna.ir/rss" },
  { name: "خبرگزاری مهر", url: "https://www.mehrnews.com/rss" },
  { name: "خبرگزاری تسنیم", url: "https://www.tasnimnews.com/fa/rss/feed/0/8/0/%D9%85%D9%87%D9%85%D8%AA%D8%B1%DB%8C%D9%86-%D8%A7%D8%AE%D8%A8%D8%A7%D8%B1-%D8%AA%D8%B3%D9%86%DB%8C%D9%85" },
  { name: "باشگاه خبرنگاران جوان", url: "https://www.yjc.ir/fa/rss/allnews" },
  { name: "خبرآنلاین", url: "https://www.khabaronline.ir/rss" },
  { name: "عصر ایران", url: "https://www.asriran.com/fa/rss/allnews" },
  { name: "تابناک", url: "https://www.tabnak.ir/fa/rss/allnews" },
  { name: "خبرگزاری میزان", url: "https://www.mizanonline.ir/fa/rss/allnews" }
];

const LEGAL_TITLE_TERMS = [
  "حقوقی", "قضایی", "قوه قضاییه", "دادگستری", "دادگاه", "دادسرا",
  "دادستان", "قاضی", "وکیل", "وکالت", "قانون", "قوانین", "مقررات",
  "لایحه", "دیوان عالی", "دیوان عدالت", "شورای نگهبان",
  "رأی وحدت رویه", "آیین‌نامه", "آیین نامه", "دادرسی", "کیفری",
  "جرم", "جرائم", "مجازات", "محکوم", "متهم", "بازداشت", "زندانی",
  "سازمان بازرسی", "ثبت اسناد", "تعزیرات", "پرونده قضایی", "قانون‌گذاری",
  "دستگیری", "دستگیر", "شکایت", "حکم", "ضمانت", "کمیسیون قضایی", "تخلفات"
];

function decodeEntities(value) {
  return String(value || "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

function cleanText(value) {
  return decodeEntities(String(value || "").replace(/<!\[CDATA\[|\]\]>/g, " "))
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(?:p|div|li|h[1-6])\s*>/gi, ". ")
    .replace(/<[^>]+>/g, " ")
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

function readTag(xml, names) {
  const alternatives = names.join("|");
  const pattern = new RegExp("<(?:[\\w.-]+:)?(?:" + alternatives + ")\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?(?:" + alternatives + ")\\s*>", "i");
  const match = xml.match(pattern);
  return match ? match[1] : "";
}

function readLink(xml) {
  const match = xml.match(/<(?:[\w.-]+:)?link\b([^>]*)>([\s\S]*?)<\/(?:[\w.-]+:)?link\s*>/i)
    || xml.match(/<(?:[\w.-]+:)?link\b([^>]*)\/?\s*>/i);
  if (!match) return "";
  const href = match[1].match(/\bhref\s*=\s*["']([^"']+)["']/i);
  return href ? decodeEntities(href[1].trim()) : decodeEntities((match[2] || "").trim());
}

export function parseFeed(xml, source) {
  const entries = String(xml || "").match(/<(?:[\w.-]+:)?(?:item|entry)\b[^>]*>[\s\S]*?<\/(?:[\w.-]+:)?(?:item|entry)\s*>/gi) || [];
  return entries.map((entry) => {
    const title = cleanText(readTag(entry, ["title"]));
    const link = readLink(entry);
    const description = readTag(entry, ["encoded", "description", "summary", "content"]);
    const published = cleanText(readTag(entry, ["pubDate", "published", "updated", "date"]));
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
  const title = item.title.toLocaleLowerCase("fa");
  return LEGAL_TITLE_TERMS.some((term) => title.includes(term));
}

function normalizeTitle(value) {
  return value.toLocaleLowerCase("fa").replace(/[\u200c\sـ،؛:,.!?؟"'«»()\[\]{}]/g, "");
}

function storyTokens(item) {
  const stop = new Set(["در", "به", "از", "و", "را", "که", "این", "یک", "با", "برای", "بر", "تا", "شد", "شده", "کرد", "کرده", "شدند"]);
  return new Set(item.title
    .toLocaleLowerCase("fa")
    .replace(/[،؛:,.!?؟"'«»()\[\]{}]/g, " ")
    .split(/\s+/)
    .map((token) => token === "دستگیری" ? "دستگیر" : token.replace(/(?:های|ها|ان|ات|گان)$/u, ""))
    .filter((token) => token.length > 1 && !stop.has(token)));
}

export function isDuplicateStory(item, accepted) {
  const current = storyTokens(item);
  for (const previous of accepted) {
    const other = storyTokens(previous);
    let overlap = 0;
    for (const token of current) if (other.has(token)) overlap++;
    if (overlap >= 4 && overlap / Math.min(current.size, other.size) >= 0.55) return true;
  }
  return false;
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
  const cacheKey = new Request(new URL(request.url).origin + "/api/news?v=8");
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
  const unique = [];
  const items = all
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .filter((item) => {
      const key = normalizeTitle(item.title);
      if (seen.has(key) || isDuplicateStory(item, unique)) return false;
      seen.add(key);
      unique.push(item);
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
