const ALLOWED_ORIGINS = new Set([
  "https://karamigilan.ir",
  "https://www.karamigilan.ir",
]);
const FROM = "فرانک کرمی گیلان <info@karamigilan.ir>";
const TO = "info@karamigilan.ir";
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map();

function json(data, status, origin) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "vary": "Origin",
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-allow-methods"] = "GET, POST, OPTIONS";
    headers["access-control-allow-headers"] = "content-type";
    headers["access-control-max-age"] = "86400";
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function clean(value, max) {
  return typeof value === "string"
    ? value.trim().replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").slice(0, max)
    : "";
}

function validPhone(value) {
  const normalized = value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const digits = normalized.replace(/[\s()+.-]/g, "");
  return /^\d{8,15}$/.test(digits);
}

function rateLimited(ip, now) {
  const key = ip || "unknown";
  const recent = (hits.get(key) || []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [k, times] of hits) {
      if (!times.length || now - times[times.length - 1] >= WINDOW_MS) hits.delete(k);
    }
  }
  return false;
}

const legalNewsTitle = /(دادگاه|دادگستری|قوه قضایی|قضایی|دادستان|دیوان عالی|دیوان عدالت|کانون وکلا|وکیل|وکالت|آزمون وکالت|قانون|لایحه|آیین.?نامه|مقررات|رأی|رای|حکم|پرونده|کیفری|مجازات|حبس|قصاص|مهریه|طلاق|شورای حل اختلاف|ثبت اسناد|ثبت رسمی|قرارداد|دعاوی|حقوقی|اعاده دادرسی|اجرای احکام|محکومیت)/;

const NEWS_SOURCE_NAMES = new Map([
  ["ایسنا", "ISNA"], ["خبرگزاری ایسنا", "ISNA"],
  ["مهر", "Mehr News Agency"], ["خبرگزاری مهر", "Mehr News Agency"],
  ["تسنیم", "Tasnim News Agency"], ["خبرگزاری تسنیم", "Tasnim News Agency"],
  ["باشگاه خبرنگاران جوان", "Young Journalists Club"],
  ["خبرآنلاین", "Khabar Online"], ["عصر ایران", "Asr Iran"], ["تابناک", "Tabnak"],
]);

async function translatePersianToEnglish(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const endpoint = new URL("https://translate.googleapis.com/translate_a/single");
  endpoint.searchParams.set("client", "gtx");
  endpoint.searchParams.set("sl", "fa");
  endpoint.searchParams.set("tl", "en");
  endpoint.searchParams.set("dt", "t");
  endpoint.searchParams.set("q", text.slice(0, 4500));
  const response = await fetch(endpoint, { signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw new Error("NEWS_TRANSLATION_HTTP_" + response.status);
  const payload = await response.json();
  const translated = Array.isArray(payload?.[0])
    ? payload[0].map((part) => Array.isArray(part) ? part[0] || "" : "").join("").trim()
    : "";
  if (!translated || /[\u0600-\u06FF]/.test(translated)) throw new Error("NEWS_TRANSLATION_INCOMPLETE");
  return translated;
}

async function buildEnglishNews(items) {
  const candidates = items
    .filter((item) => item && typeof item.title === "string" && typeof item.summary === "string" && legalNewsTitle.test(item.title))
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 20);
  const translated = [];
  for (let index = 0; index < candidates.length && translated.length < 10; index += 3) {
    const batch = candidates.slice(index, index + 3);
    const results = await Promise.all(batch.map(async (item) => {
      try {
        const [title, summary] = await Promise.all([
          translatePersianToEnglish(item.title),
          translatePersianToEnglish(item.summary),
        ]);
        const source = NEWS_SOURCE_NAMES.get(String(item.source || "").trim()) || await translatePersianToEnglish(item.source || "منبع خبری");
        const category = item.category ? await translatePersianToEnglish(item.category) : "Legal News";
        return { ...item, title, summary, source, category };
      } catch (error) {
        console.error("Legal news translation skipped", JSON.stringify({
          source: String(item.source || "").slice(0, 80),
          message: error && error.message ? String(error.message).slice(0, 160) : "Translation failed",
        }));
        return null;
      }
    }));
    translated.push(...results.filter(Boolean));
  }
  return translated.slice(0, 10);
}

function buildMessage(data) {
  const lines = [
    "درخواست جدید از وب‌سایت فرانک کرمی گیلان",
    "",
    "نوع درخواست: " + data.kind,
    "نام: " + data.name,
    "تلفن: " + data.phone,
    "دفتر موردنظر: " + data.office,
  ];
  if (data.date) lines.push("تاریخ ترجیحی: " + data.date);
  if (data.time) lines.push("زمان ترجیحی: " + data.time);
  lines.push("", "شرح درخواست:", data.summary || "—", "", "این پیام صرفاً درخواست هماهنگی است و به‌معنای تأیید یا رزرو قطعی وقت نیست.");
  return lines.join("\n");
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      if (!ALLOWED_ORIGINS.has(origin)) return json({ ok: false }, 403);
      return new Response(null, { status: 204, headers: {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "content-type",
        "access-control-max-age": "86400",
        "vary": "Origin",
      }});
    }
    if (!ALLOWED_ORIGINS.has(origin)) return json({ ok: false, message: "Origin not allowed" }, 403);

    if (url.pathname === "/news") {
      if (request.method !== "GET") return json({ ok: false, message: "Method not allowed" }, 405, origin);
      try {
        const upstream = await fetch("https://mokhtari.ir/api/media/news", {
          headers: { "accept": "application/json" },
          signal: AbortSignal.timeout(10000),
        });
        if (!upstream.ok) throw new Error("NEWS_UPSTREAM_HTTP_" + upstream.status);
        const payload = await upstream.json();
        if (!payload || payload.ok !== true || !Array.isArray(payload.news)) throw new Error("NEWS_UPSTREAM_INVALID");
        const trustedHosts = new Set([
          "www.isna.ir", "www.mehrnews.com", "www.tasnimnews.com",
          "www.yjc.ir", "www.khabaronline.ir", "www.asriran.com", "www.tabnak.ir",
        ]);
        const news = payload.news.filter((item) => {
          if (!item || typeof item.title !== "string" || typeof item.summary !== "string" || typeof item.url !== "string") return false;
          try {
            const parsed = new URL(item.url);
            return parsed.protocol === "https:" && trustedHosts.has(parsed.hostname)
              && Number.isFinite(Date.parse(item.publishedAt));
          } catch { return false; }
        }).slice(0, 100);
        // Keep the original Persian feed unchanged for the Persian page.
        // The English page receives a separately translated list from the same verified sources.
        let newsEn = [];
        try {
          newsEn = await buildEnglishNews(news);
        } catch (translationError) {
          console.error("English legal news translation unavailable", JSON.stringify({
            message: translationError && translationError.message ? String(translationError.message).slice(0, 180) : "Translation failed",
          }));
        }
        return new Response(JSON.stringify({ ok: true, news, newsEn }), {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "public, max-age=180, s-maxage=300",
            "access-control-allow-origin": origin,
            "vary": "Origin",
            "x-content-type-options": "nosniff",
          },
        });
      } catch (error) {
        console.error("Legal news proxy failed", JSON.stringify({
          name: error && error.name ? String(error.name) : "Error",
          message: error && error.message ? String(error.message).slice(0, 200) : "Unknown error",
        }));
        return json({ ok: false, message: "دریافت خبرها در حال حاضر ممکن نیست." }, 503, origin);
      }
    }

    if (url.pathname !== "/send") return json({ ok: false, message: "Not found" }, 404, origin);
    if (request.method !== "POST") return json({ ok: false, message: "Method not allowed" }, 405, origin);
    if (!env.RESEND_API_KEY) return json({ ok: false, message: "Email service is not configured" }, 503, origin);

    const contentType = request.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("application/json")) return json({ ok: false, message: "Invalid content type" }, 415, origin);
    const length = Number(request.headers.get("content-length") || 0);
    if (length > 12000) return json({ ok: false, message: "Request too large" }, 413, origin);

    const ip = request.headers.get("CF-Connecting-IP") || "";
    const now = Date.now();
    if (rateLimited(ip, now)) return json({ ok: false, message: "Too many requests. Please try again later." }, 429, origin);

    let input;
    try {
      const raw = await request.text();
      if (raw.length > 12000) return json({ ok: false, message: "Request too large" }, 413, origin);
      input = JSON.parse(raw);
    } catch {
      return json({ ok: false, message: "Invalid request" }, 400, origin);
    }

    if (!input || typeof input !== "object" || Array.isArray(input)) return json({ ok: false, message: "Invalid request" }, 400, origin);
    if (clean(input.website, 200)) return json({ ok: true }, 200, origin);
    const started = Number(input.formStartedAt);
    if (!Number.isFinite(started) || now - started < 2500 || now - started > 2 * 60 * 60 * 1000) {
      return json({ ok: false, message: "Please refresh the form and try again." }, 400, origin);
    }

    const kind = input.kind === "appointment" ? "درخواست تعیین وقت مشاوره" : input.kind === "contact" ? "درخواست تماس" : "";
    const data = {
      kind,
      name: clean(input.name, 100),
      phone: clean(input.phone, 30),
      office: clean(input.office, 120),
      summary: clean(input.summary, 3000),
      date: clean(input.date, 40),
      time: clean(input.time, 40),
    };
    if (!data.kind || data.name.length < 2 || !validPhone(data.phone) || !data.office || data.summary.length < 5) {
      return json({ ok: false, message: "لطفاً اطلاعات ضروری را بررسی کنید." }, 422, origin);
    }
    if (data.kind === "درخواست تعیین وقت مشاوره" && (!data.date || !data.time)) {
      return json({ ok: false, message: "تاریخ و زمان پیشنهادی را مشخص کنید." }, 422, origin);
    }

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "authorization": "Bearer " + env.RESEND_API_KEY,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: FROM,
          to: [TO],
          subject: data.kind + " - " + data.name,
          text: buildMessage(data),
        }),
      });
      if (!response.ok) {
        const providerBody = (await response.text()).slice(0, 1500);
        // Keep provider diagnostics in Worker logs; never expose API/provider details to visitors.
        console.error("Resend email rejected request", JSON.stringify({
          status: response.status,
          requestId: response.headers.get("x-resend-id") || response.headers.get("x-request-id") || null,
          body: providerBody,
        }));
        return json({ ok: false, message: "سرویس ایمیل درخواست را نپذیرفت. لطفاً کمی بعد دوباره تلاش کنید." }, 502, origin);
      }
      const providerResult = await response.json().catch(() => ({}));
      console.log("Resend email accepted", JSON.stringify({
        emailId: providerResult.id || null,
        kind: data.kind,
      }));
      return json({ ok: true, message: "درخواست شما ارسال شد. برای هماهنگی با شما تماس گرفته می‌شود." }, 200, origin);
    } catch (error) {
      console.error("Resend email request failed", JSON.stringify({
        name: error && error.name ? String(error.name) : "Error",
        message: error && error.message ? String(error.message).slice(0, 300) : "Unknown fetch error",
      }));
      return json({ ok: false, message: "ارتباط با سرویس ایمیل برقرار نشد." }, 502, origin);
    }
  },
};
