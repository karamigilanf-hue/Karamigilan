# سرویس مستقل ارسال ایمیل سایت

این Worker مستقل از Worker فعلیِ ارائه‌دهنده صفحات سایت است و فقط درخواست‌های ایمیل را در مسیر `https://mail.karamigilan.ir/send` می‌پذیرد. کد فعلی سایت و مسیرهای صفحات را تغییر نمی‌دهد.

## رفتار و ملاحظات امنیتی

- فقط مبدأهای `https://karamigilan.ir` و `https://www.karamigilan.ir` مجازند.
- فقط POST با JSON پذیرفته می‌شود؛ اندازه بدنه محدود است.
- فیلد تله (honeypot)، حداقل زمان تکمیل فرم، اعتبارسنجی داده‌ها و محدودیت اولیه درخواست در هر نمونه Worker اعمال می‌شود.
- پیام‌ها به‌صورت متن ساده از طریق Resend ارسال می‌شوند؛ ورودی کاربر در HTML قرار نمی‌گیرد.
- پاسخ عمومی، کلید یا جزئیات داخلی Resend را افشا نمی‌کند.
- مقصد ایمیل `info@karamigilan.ir` و فرستنده `info@karamigilan.ir` است.
- درخواست وقت، رزرو قطعی نیست.

**محدودیت مهم:** محدودیت درخواست داخل حافظه هر نمونه Worker است و جایگزین Rate Limiting توزیع‌شده Cloudflare نیست. پیش از استفاده عمومی باید یک Cloudflare Rate Limiting Rule برای `mail.karamigilan.ir/send` فعال شود. همچنین Turnstile می‌تواند در مرحله بعد اضافه شود.

## استقرار مستقل

از پوشه `email-worker`:

```bash
npx wrangler login
npx wrangler secret put RESEND_API_KEY
npx wrangler deploy
```

در دستور دوم، مقدار API Key را مستقیماً در ورودی امن Wrangler وارد کنید؛ آن را در فایل، GitHub یا چت قرار ندهید. تنظیم دامنه سفارشی `mail.karamigilan.ir` توسط Wrangler/Cloudflare انجام می‌شود و ممکن است نیازمند تأیید DNS در داشبورد باشد.

## قرارداد درخواست

```json
{
  "kind": "contact",
  "name": "نام مراجعه‌کننده",
  "phone": "09120000000",
  "office": "تهران",
  "summary": "شرح درخواست",
  "website": "",
  "formStartedAt": 1796300000000
}
```

برای وقت مشاوره، `kind` برابر `appointment` و فیلدهای `date` و `time` نیز الزامی‌اند.

فرم‌های تماس و درخواست وقت به endpoint این Worker متصل شده‌اند. برای فعال‌شدن ارسال واقعی، خود Worker باید با Secret مربوط به Resend مستقر و دامنه سفارشی `mail.karamigilan.ir` به آن متصل باشد؛ تا پیش از آن، فرم‌ها پیام خطا نمایش می‌دهند و درخواست را به‌اشتباه موفق اعلام نمی‌کنند.
