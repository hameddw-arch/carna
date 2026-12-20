# مراجعة قائمة القبول — القسم 4 من المواصفة (2026-12-20)

راجعت كل بند في «4. الاختبار والتسليم» بعد إنهاء المراحل 0 حتى 3. الفحوص على الإنتاج قراءة فقط: طلبات GET على `carna.online`، وSELECT على `hofuxamyrdbtqzethagl`.

## الاختبارات

| البند | الحالة | أين |
|---|:---:|---|
| Vitest: `formatPrice` و`formatKm` و`toCarCard` وصيغة الرقم السوري | ✅ | `src/lib/*.test.ts`، 60 اختباراً ناجحاً |
| Vitest: الإيجار التقديري واختيار الحملة | ✅ بتعديل | كلاهما دالة SQL لا كود في الواجهة (`estimate_rental` و`pick_promotion`). اختُبرا باختبارات SQL على staging وباختبارات e2e (`rental-booking` و`ad-slots` و`rental-ads`) |
| اختبارات أمان SQL | ✅ بتعديل | بدل `supabase/tests/security.sql` يوجد `tests/sql/run.mjs` (`npm run test:sql`)، ويعمل محلياً على PGlite بلا Docker: 65 ناجحاً. يغطي منع تعديل الرصيد والصلاحيات وتأكيد الشحن ورفض `purchase_plan` عند نقص الرصيد. التزامن في `purchase_plan` محمي بقفل `FOR UPDATE` على صف المستخدم، ولا يمكن اختباره في جلسة PGlite واحدة |
| اختبار الـ Worker: 401 بدون توكن و403 لمفتاح مستخدم آخر | ✅ | `workers/src/index.test.ts`، 30 ناجحاً |
| Playwright 1: بحث ← `/browse` بالفلاتر ← سيارة ← واتساب | ✅ | `e2e/search-to-whatsapp.spec.ts` |
| Playwright 2: إعلان من 4 خطوات و3 صور مع mock للـ Worker | ✅ | `e2e/post-ad.spec.ts` |
| Playwright 3: شحن ← تأكيد ← «رفع للأعلى» ← الأول | ✅ | `e2e/promote.spec.ts` |
| Playwright 4: مكتب ← موافقة ← سيارة ← طلب حجز | ✅ | `e2e/rentals.spec.ts` ثم `e2e/rental-booking.spec.ts` |
| لقطات 375 و1280، فاتح وداكن | ✅ | `docs/screenshots/`، وأُضيفت صفحات المرحلتين 2 و3: `advertise` و`rent` و`rent-expats` و`rent-office` و`ads-dashboard` و`my-rentals` و`rent-dashboard` |

## قائمة القبول

| البند | الحالة | الدليل |
|---|:---:|---|
| مستخدم عادي لا يعدّل رصيده أو صلاحياته | ✅ | `npm run test:sql` |
| الـ Worker يرفض الرفع والحذف بلا توكن صالح | ✅ | اختبارات الـ Worker |
| لا `undefined` ولا `null` ولا `NaN` | ✅ | فحص نص 13 صفحة عامة على الإنتاج بعرض 375 |
| لا `$` بجانب مبلغ بالليرة، ولا ليرة قديمة | ✅ | الفحص نفسه. كل الأسعار بالليرة الجديدة منذ 2026-12-19 |
| الفلاتر تؤثر في النتائج وتنعكس في الرابط | ✅ | `search-to-whatsapp.spec.ts`، و`/browse?make=…&governorate=…` يعرض «نتائج البحث» |
| مصدر واحد للباقات، ولا أسعار في الكود | ✅ | الأسعار من `plans` و`promotion_prices`، ويضبطها الأدمن. لا مبلغ مكتوب في `src` |
| لا شارات أو أرقام وهمية | ✅ | التوثيق والتقييم من القاعدة فقط. أرقام التواصل مؤقتة ومعروفة (`docs/phase1-followups.md`) |
| `/car/<id>` يرجع HTML بالعنوان ووسوم OG | ✅ | `curl` على الإنتاج: `<title>` و`og:title` و`og:url` و`og:image` صحيحة |
| الـ sitemap مسارات موجودة فقط، و`/listing/<id>` يحوّل بـ 301 | ✅ | الـ 33 رابطاً كلها 200. `/listing/<id>` يرجع 301 إلى `/car/<id>` |
| المسار غير الموجود يعرض 404 | ✅ | صفحة «الصفحة طارت!». الحالة HTTP 200 لأنها SPA |
| lazy loading، والـ chunk الأولي أقل من 200KB gzip | ✅ | كل الصفحات إلا الرئيسية lazy. التحميل الأول 194KB gzip (JS وCSS معاً)، والـ JS وحده 176KB. كان 198.6KB، ثم أُخرج كود التأجير من الحزمة الأولى |
| الـ Service Worker يُسجَّل، ولا أخطاء console | ✅ بعد الإصلاح | الـ SW يُسجَّل. وُجد خطأ 401 في `/rent` و`/rent/expats`، وإصلاحه migration 41 (أدناه) |
| `docs/price-migration-review.md` و`price_needs_review` | ✅ | الملف موجود. في الإنتاج 4 إعلانات من 16 عليها العلامة، ولا إعلان بلا سعر وبلا علامة |
| Lighthouse جوال وPWA قابل للتثبيت | ⏳ لم يُشغَّل | Lighthouse غير مثبت في المشروع، وتثبيته تنزيل يحتاج موافقة. الـ manifest والـ SW موجودان |
| `npm run build` و`npm run lint` والاختبارات | ✅ | كلها تنجح |

## ما وجدته المراجعة وأصلحته
1. **صلاحيات جداول التأجير على الإنتاج (migration 41):** migration 37 اعتمدت على صلاحيات Supabase الافتراضية للجداول الجديدة. هذه موجودة في staging وغير موجودة في الإنتاج. فلم يكن للزائر ولا للمستخدم المسجّل أي صلاحية على جداول التأجير في الإنتاج: `/rent` يعرض «permission denied for table rental_cars»، ولا يستطيع أحد تسجيل مكتب. migration 41 تعطي كل جدول صلاحياته صراحة وبأقل قدر، ثم تقرر RLS (37) الصفوف. طُبّقت على staging، ونجحت بعدها `rentals` و`rental-booking` و`rental-ads`. **يجب تطبيقها على الإنتاج.** فحصت بقية الجداول في الإنتاج، ولا جدول آخر ينقصه شيء إلا الخاصة عمداً (`otp_codes` و`saved_search_hits` و`syp_conversion_backup`).
2. **كود التأجير في الحزمة الأولى:** `AdSlot` تُحمَّل مع الرئيسية، وكانت تستورد بطاقة التأجير. نُقلت أماكن إعلانات التأجير إلى `RentalAdSlots.tsx`، و`fetchRentalNativeAds` إلى `rentals.ts`.
3. **`/workshops` بلا `<h1>`:** أُضيف «دليل الورشات والخدمات».
