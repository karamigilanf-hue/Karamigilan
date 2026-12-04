(() => {
  const root = document.getElementById("daily-news-list");
  const status = document.getElementById("daily-news-status");
  const updated = document.getElementById("daily-news-updated");
  const retry = document.getElementById("daily-news-retry");
  if (!root || !status) return;

  const faDate = (value) => {
    try {
      return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
        year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit"
      }).format(new Date(value));
    } catch {
      return new Date(value).toLocaleString("fa-IR");
    }
  };

  function render(items) {
    root.replaceChildren();
    if (!items.length) {
      status.textContent = "در ۲۴ ساعت گذشته خبر حقوقی یا قضاییِ دارای چکیده در منابع متصل پیدا نشد. لطفاً کمی بعد دوباره بررسی کنید.";
      return;
    }
    items.forEach((item, index) => {
      const article = document.createElement("article");
      article.className = "daily-news-card";

      const top = document.createElement("div");
      top.className = "daily-news-meta";
      const number = document.createElement("span");
      number.textContent = String(index + 1).padStart(2, "0");
      const source = document.createElement("span");
      source.textContent = item.source || "منبع خبری";
      const date = document.createElement("time");
      date.dateTime = item.publishedAt;
      date.textContent = faDate(item.publishedAt);
      top.append(number, source, date);

      const title = document.createElement("h3");
      const anchor = document.createElement("a");
      anchor.href = item.url;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      anchor.textContent = item.title;
      title.append(anchor);

      const summary = document.createElement("p");
      summary.textContent = item.summary;

      const footer = document.createElement("div");
      footer.className = "daily-news-footer";
      const link = document.createElement("a");
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "متن کامل در منبع اصلی ←";
      footer.append(link);

      article.append(top, title, summary, footer);
      root.append(article);
    });
    status.textContent = items.length === 10
      ? "۱۰ خبر تازه حقوقی و قضایی از منابع خبری گردآوری شده است."
      : items.length + " خبر تازه و مرتبط در منابع متصل پیدا شد.";
  }

  async function load() {
    status.textContent = "در حال دریافت تازه‌ترین خبرها از منابع خبری…";
    retry.hidden = true;
    try {
      const response = await fetch("/api/news", { headers: { "Accept": "application/json" } });
      if (!response.ok) throw new Error("news-feed-unavailable");
      const data = await response.json();
      render(Array.isArray(data.items) ? data.items : []);
      if (updated && data.updatedAt) updated.textContent = "آخرین بررسی: " + faDate(data.updatedAt);
    } catch {
      root.replaceChildren();
      status.textContent = "دریافت خبرها در حال حاضر ممکن نیست. اتصال منابع را بررسی کنید و دوباره تلاش کنید.";
      retry.hidden = false;
    }
  }

  retry.addEventListener("click", load);
  load();
})();
