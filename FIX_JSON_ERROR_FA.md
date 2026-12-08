# رفع خطای Unexpected end of JSON input

این خطا یعنی فرانت‌اند پاسخ خالی یا غیر JSON دریافت کرده است.

## اجرای درست در Windows

1. ZIP را کامل Extract کنید.
2. پوشه اصلی را در VS Code باز کنید؛ همان پوشه‌ای که `server.js` و `package.json` دارد.
3. از منوی Terminal گزینه New Terminal را باز کنید.
4. اجرا کنید:

```bash
npm start
```

5. پنجره ترمینال را باز نگه دارید.
6. مرورگر را روی `http://localhost:3000` باز کنید.

## تست سلامت بک‌اند

این آدرس را باز کنید:

`http://localhost:3000/api/health`

باید یک JSON شامل `"ok":true` نمایش داده شود.

## اگر پورت 3000 اشغال بود

در PowerShell:

```powershell
$env:PORT=3001
npm start
```

سپس وارد `http://localhost:3001` شوید.

در CMD:

```cmd
set PORT=3001 && npm start
```

## نکته

از باز کردن مستقیم فایل `index.html` یا اجرای آن با افزونه Live Server خودداری کنید؛ چون Live Server به‌تنهایی API بک‌اند این پروژه را اجرا نمی‌کند.

اگر خطا باقی ماند، متن خطاهای ترمینال و پاسخ Network مرورگر برای درخواست `/api/analyze` را بررسی کنید.
