# CARNA — خطة العمل التقنية الشاملة

> موقع إعلانات السيارات المبوبة — السوق السوري

---

## تحليل المشروع

### ما المشروع؟

منصة ويب سورية لبيع وشراء السيارات والتواصل مع خدماتها، تعمل كـ PWA لمواجهة ضعف الإنترنت، مع ربط كامل ببوابات الدفع والرسائل النصية المحلية.

### نقاط القوة في الوثيقة

- وعي حقيقي بالسوق المحلي (hosting سوري، دفع سوري، OTP محلي)
- تمييز واضح بين B2C (إعلانات) وB2B (ورشات)
- قرار صائب: المنصة وسيط فقط، لا تتدخل في الأسعار → يخفف المسؤولية القانونية
- PWA: ضروري بشكل استثنائي للسوق السوري

### فجوات يجب معالجتها

- لوحة تحكم الإدارة (Admin Panel) غير مذكورة — **ضرورة لا خيار**
- آلية مراجعة الإعلانات قبل النشر (Content Moderation) غائبة
- استراتيجية SEO غير موجودة — والإعلانات المبوبة تعيش على Google
- نظام التقييمات (Ratings) للبائعين والورشات غير مطروح
- لا ذكر لسياسة منع التكرار والإعلانات الوهمية

---

## القرارات التقنية المقترحة

| القرار | الخيار المختار | السبب |
| --- | --- | --- |
| Frontend | **React + Vite (PWA)** | نظام بيئي أكبر، دعم PWA عبر Vite PWA Plugin |
| Hosting Frontend | **Cloudflare Pages** | مجاني، سريع، مدمج مع Cloudflare — حساب موجود ✅ |
| Backend / API | **Cloudflare Workers** | Serverless، بدون VPS، مدمج مع Cloudflare |
| Database | **Supabase (PostgreSQL)** | حساب موجود ✅، قوي، Auth + Storage + Realtime مدمجة |
| Auth + OTP | **Supabase Auth + SMS** | يدعم phone OTP مع مزودي SMS المحليين |
| Real-time Chat | **Supabase Realtime** | مدمج، بدون Socket.io منفصل |
| File Storage | **Supabase Storage** | تخزين الصور مدمج، CDN تلقائي |
| CDN + DNS + SSL | **Cloudflare (Free)** | حماية DDoS، SSL تلقائي — حساب موجود ✅ |
| Domain | **Namecheap → carna.online** | محجوز ✅، Nameservers على Cloudflare ✅ |
| Email | **Resend** | Transactional API، إيصالات وإشعارات النظام |
| SMS Gateway | **MTN + Syriatel API** | OTP للمستخدمين السوريين، مزودان للضمان |

---

## بنية الشبكة والاستضافة

```text
المستخدم (سوريا)
       ↓
  Cloudflare Edge  ✅ (حساب موجود + carna.online مربوط)
  ├── Pages   → React PWA (Frontend)
  ├── Workers → API / Business Logic (Serverless)
  ├── CDN     → صور وملفات ثابتة
  └── SSL/TLS تلقائي + DDoS Protection
       ↓
  Supabase  ✅ (حساب موجود)
  ├── PostgreSQL  → قاعدة البيانات
  ├── Auth        → تسجيل دخول + OTP بالهاتف
  ├── Realtime    → دردشة فورية بين البائع والمشتري
  └── Storage     → صور الإعلانات
```

> **الدومين:** `carna.online` — محجوز ✅ — Nameservers على Cloudflare ✅
>
> **البريد:** Resend — إيصالات، إشعارات Admin، تأكيد الإعلانات
>
> **لا VPS — لا سيرفر للإدارة — كل شيء Serverless**

---

## حالات استخدام Resend

| الحالة | المُستلم | المحتوى |
| --- | --- | --- |
| إعلان جديد بانتظار المراجعة | Admin | رابط مباشر للمراجعة |
| إعلان مقبول / مرفوض | صاحب الإعلان | سبب الرفض إن وُجد |
| شحن محفظة ناجح | المستخدم | إيصال بالمبلغ والطريقة |
| باقة مميزة انتهت | المستخدم | تذكير بالتجديد |
| تسجيل حساب جديد | Admin (weekly digest) | ملخص أسبوعي |

---

## هيكل قاعدة البيانات (Database Schema)

### جداول المحور

```sql
users               → id, phone, name, avatar, verified, wallet_balance, created_at
listings            → id, user_id, title, description, price, city, status, views, created_at
listing_images      → id, listing_id, url, order
listing_tags        → id, listing_id, tag (e.g. #كيا, #دمشق, #2015)
services            → id, name, category, city, phone, description, verified, rating
service_categories  → id, name (ميكانيك / كهرباء / دهان / فحص فني ...)
messages            → id, sender_id, receiver_id, listing_id, body, read_at, created_at
notifications       → id, user_id, type, payload, read_at
wallet_transactions → id, user_id, amount, type, method, ref, created_at
ad_packages         → id, name, price, duration_days, features (JSON)
featured_listings   → id, listing_id, package_id, starts_at, ends_at
otp_codes           → id, phone, code, expires_at, used
legal_agreements    → id, user_id, version, agreed_at
```

---

## المراحل التنفيذية

---

### المرحلة 0 — التأسيس (أسبوعان)

**الهدف:** بيئة عمل جاهزة وقرارات معمارية مقفلة

- [x] حجز `carna.online` على Namecheap ✅
- [x] ربط Cloudflare بالدومين + Nameservers ✅
- [x] SSL/TLS تلقائي عبر Cloudflare ✅
- [x] إنشاء مشروع جديد في **Supabase** باسم `carna`
- [x] إنشاء جداول قاعدة البيانات (Schema أدناه)
- [x] تفعيل **Supabase Auth** — Phone OTP
- [x] إنشاء **Cloudflare Pages** project + ربطه بـ Git repo
- [x] إعداد **Resend**: ربط `carna.online` + API key + SPF/DKIM في Cloudflare DNS
- [x] إعداد المستودع (Git repo: `/src` React + Cloudflare Workers)
- [x] تطبيق هوية CARNA على الـ design tokens (`brand.css`)
- [x] إعداد بيئات: `development` / `production`
- [ ] تسجيل API مع مزود SMS (MTN أو Syriatel)

**المخرجات:** repo يعمل، DB مهيأ، environment متكامل

---

### المرحلة 1 — الـ MVP الجوهري (6-8 أسابيع)

**الهدف:** موقع يعمل بالوظائف الأساسية لاختبار السوق

#### 1.1 نظام المصادقة

- [ ] تسجيل بالهاتف + OTP (SMS Gateway API)
- [ ] تسجيل الدخول + JWT refresh tokens
- [ ] شاشة الموافقة الإلزامية على الشروط (مع حفظ `legal_agreements`)
- [ ] معالجة: حساب محظور / OTP منتهي / هاتف مكرر

#### 1.2 الإعلانات المبوبة

- [x] نموذج نشر الإعلان والتعديل (صور + بيانات) — تم ربط رفع الصور بـ **Cloudflare R2** مع `images.carna.online`
- [ ] ضغط الصور تلقائياً قبل الرفع (حفظ bandwidth)
- [x] قائمة الإعلانات وتصميم الكروت
- [x] صفحة الإعلان المفردة (مع معرض الصور والأسعار)
- [ ] نظام الوسوم — النقر على `#دمشق` يفلتر فوراً
- [x] إحصاء المشاهدات (views counter) — تم تطبيقه في CarCard مع عرض العدد محلياً

#### 1.3 لوحة تحكم المستخدم

- [x] إدارة إعلاناتي (تعديل / حذف / إيقاف)
- [x] نظام المفضلة (حفظ محلي ومزامنة مع قاعدة البيانات)
- [ ] صفحة الإشعارات
- [x] إعدادات الحساب الأساسية والملف الشخصي

#### 1.4 لوحة الإدارة (Admin Panel) — أولوية عالية

- [x] لوحة القيادة بنظام التبويبات (Tabs)
- [x] إحصاءات أولية (إعلانات، مستخدمون، إيرادات)
- [x] مراجعة الإعلانات وإدارتها (إيقاف / تفعيل / حذف)
- [x] الموافقة على طلبات شحن المحفظة
- [ ] إدارة الورشات والموافقات عليها

**المخرجات:** موقع قابل للإطلاق التجريبي (Beta)

---

### المرحلة 2 — الخدمات والدفع (5-6 أسابيع)

**الهدف:** تحقيق الإيرادات وتوسيع قاعدة المستخدمين B2B

#### 2.1 دليل الخدمات

- [x] تصميم واجهة قائمة الورشات
- [x] لوحة تحكم خاصة بصاحب الورشة (Workshop Admin) - (تم تصميم الواجهة وربطها برفع الصور والتخصصات والردود)
- [x] صفحة ورشة مفردة (الاتصال، الموقع، الخدمات)
- [x] نظام التقييم والمراجعات (Stars + Comment)
- [x] فئة خاصة: **مراكز الفحص الفني قبل الشراء** (مميزة بصرياً)

#### 2.2 إعدادات المستخدم المتقدمة

- [x] تغيير كلمة المرور وتحديث البيانات الشخصية
- [x] تفضيلات الإشعارات (إيميل / رسائل نصية)
- [x] ربط حسابات التواصل الاجتماعي (Mock)

#### 2.3 نظام المحفظة والباقات

- [x] محفظة المستخدم (الرصيد، سجل العمليات)
- [x] شراء باقات التمييز (Premium) لرفع الورشة / الإعلان
- [x] تكامل دفع محلي مبسط (سيريتل كاش / إي كليك) كواجهة فقط (Mock)
- [x] سجل المعاملات المالية
- [x] ترقية الإعلان إلى مميز من رصيد المحفظة

**المخرجات:** مسار إيرادات فعال

---

### المرحلة 3 — التواصل وتحسين التجربة (3-4 أسابيع)

**الهدف:** بقاء المستخدم داخل المنصة وتقليل الاحتكاك

#### 3.1 نظام المراسلة الداخلية

- [x] In-App Chat بين البائع والمشتري — تم إنشاء MessagesPage.tsx مع Supabase Realtime
- [x] ربط المحادثة بالإعلان
- [ ] إشعار فوري عند رسالة جديدة (Browser Push Notification)
- [ ] حذف رقم الهاتف من عرض الإعلان (اختياري للبائع)

#### 3.2 PWA وتجربة ضعف الإنترنت

- [x] Service Worker — مُسجل عبر `vite-plugin-pwa` مع Workbox caching (NetworkFirst / CacheFirst)
- [ ] Offline page بدلاً من شاشة الخطأ
- [x] Install prompt ("أضف للشاشة الرئيسية") — موجود عبر manifest.webmanifest
- [x] Lazy loading للصور — تم إضافة `loading="lazy"` و `decoding="async"` إلى جميع الصور

#### 3.3 SEO

- [ ] Server-Side Rendering أو Static Generation لصفحات الإعلانات
- [ ] Sitemap.xml ديناميكي
- [ ] Schema.org markup (Product, Vehicle)
- [x] Open Graph tags — تم إنشاء `src/components/SEO.tsx` مع دعم الميتا تاج وmeta descriptions لجميع الصفحات

---

### المرحلة 4: التحسينات والتسليم (المرحلة الحالية)

#### 4.1 المحتوى والـ SEO

- [x] تصميم صفحات: من نحن (About)، اتصل بنا (Contact).
- [x] سياسة الخصوصية وشروط الاستخدام.
- [x] تحسين الميتا تاج (Meta tags) وتوصيف الصفحات لمحركات البحث وتجهيز PWA.

#### 4.2 تقني

- [ ] اختبار الأحمال (Load Testing) على Hetzner
- [x] التحقق من إعدادات Cloudflare (Cache rules، Page rules) تم النشر على Pages
- [x] إعداد النسخ الاحتياطي اليومي للـ DB (تم الإعداد عبر GitHub Actions)
- [ ] Uptime monitoring
- [x] تأمين HTTPS (Cloudflare يتكفل به تلقائياً)

#### 4.3 إطلاق

- [ ] Beta testing مع مجموعة محدودة (50-100 مستخدم)
- [ ] مراجعة قانونية نهائية للصفحات الإلزامية

---

## الحالة الحالية (تحديث 2026-06-03)

### الإنجازات الأخيرة

- ✅ **Cloudflare R2 Integration**: تم ربط تخزين الصور بـ Cloudflare R2 عبر `images.carna.online`
- ✅ **Image Lazy Loading**: `loading="lazy"` و `decoding="async"` على جميع الصور (CarCard, ImageUploader)
- ✅ **PWA Manifest**: أضيف رابط manifest.webmanifest إلى index.html
- ✅ **Service Worker**: مُسجل عبر `virtual:pwa-register` في main.tsx مع update notification
- ✅ **Code Splitting**: 14 lazy imports في App.tsx عبر React.lazy()
- ✅ **Security**: تفعيل RLS على جدول otp_codes منع الوصول غير المرخص
- ✅ **TypeScript**: بناء نظيف بدون أخطاء (strict mode)
- ✅ **Chat System**: MessagesPage.tsx جاهزة مع Supabase Realtime

### الحالة الإنتاجية

- **الموقع**: يعمل على `carna.online` بنجاح
- **الاستضافة**: Cloudflare Pages (frontend) + Supabase (backend)
- **الصور**: Cloudflare R2 مع domain custom (images.carna.online)
- **الإعدادات**: HTTPS، SSL، DDoS protection من Cloudflare

### المتبقي

- [ ] اختبار الأحمال والأداء (Load Testing)
- [ ] Offline page واجهة للأخطاء
- [ ] Sitemap.xml ديناميكي + Schema.org markup
- [ ] Uptime monitoring و alerting
- [ ] تسجيل MTN/Syriatel API للـ SMS الفعلي
- [ ] Beta testing مع مجموعة محدودة

---

## مخطط الأولويات

```text
أسابيع:  1-2        3-6          7-10        11-14       15-16
         ───────    ──────────   ──────────   ─────────   ──────
         تأسيس  →  MVP أساسي → خدمات/دفع → تواصل/PWA → إطلاق
```

---

## مخاطر تحتاج قرارات مسبقة

| المخاطرة | الاحتمالية | الحل |
| --- | --- | --- |
| SMS Gateway لا يوفر API موثوق | متوسطة | التعاقد مع مزودين اثنين (MTN + Syriatel) + fallback صوتي |
| بوابة الدفع ترفض التكامل | متوسطة | البدء بالدفع اليدوي (حوالة) ثم الربط تدريجياً |
| Hetzner بطيء نسبياً من سوريا | منخفضة | Cloudflare يكسر هذا للمحتوى الثابت (80% من الطلبات) |
| إعلانات وهمية/محتوى مخالف | عالية | مراجعة يدوية إلزامية في المرحلة الأولى قبل التوسع |
| تأخر القرارات القانونية (M4.0) | متوسطة | المرحلة 4 لا تبدأ حتى تُحسم جميع بنود 4.0 |

---

## ملخص المخرجات النهائية

| المرحلة | ما ينتج عنها |
| --- | --- |
| 0 | بيئة تطوير + DB Schema + قرارات تقنية |
| 1 | موقع Beta يعمل (auth + إعلانات + admin) |
| 2 | مسار إيرادات (باقات + دفع + ورشات) |
| 3 | تجربة مستخدم متكاملة (chat + PWA + SEO) |
| 4 | إطلاق رسمي مستقر (بعد حسم القرارات القانونية) |
