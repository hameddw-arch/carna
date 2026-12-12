# CHANGELOG — carna-v2

## المرحلة 0: الأمان (فرع `feature/carna-v2`)

| المهمة | المحتوى |
| --- | --- |
| P0-00 | تدقيق المخطط الحي مقابل الكود: `AUDIT.md`، `docs/live-schema.sql`، `DECISIONS.md` |
| P0-01 | `14_security_baseline.sql`: صلاحيات وسياسات RLS لكل الجداول، `public_profiles`، `get_listing_contact`، حراس listings/services، إغلاق otp_codes وwallet وfeatured، إصلاح trigger التقييم، search_path للدوال |
| P0-02 | `15_wallet_rpcs.sql`: المحفظة بالدولار، `request/approve/reject_wallet_topup`، `purchase_plan`، جداول `plans` و`subscriptions` |
| P0-03 | Worker الصور: تحقق من التوكن، مفاتيح باسم المستخدم، حد 60/ساعة، منع GIF |
| P0-04 | `16_listing_views.sql`: عدّاد المشاهدات على `views` عبر RPC |
| P0-05 | إعدادات Supabase من متغيرات البيئة، `.env.example` |

## خطوات النشر (يجب أن تتم معاً)

الواجهة الجديدة تعتمد على الـ migrations، والواجهة القديمة تتعطل جزئياً بعدها (مثلاً `users(phone)` في الاستعلامات). لذلك تُنشر كلها في نافذة واحدة:

1. **نسخة احتياطية:** من لوحة Supabase → Database → Backups (أو `pg_dump`).
2. **تجربة أولاً على فرع Supabase** (Branching) أو مشروع تجريبي، ثم الإنتاج.
3. في SQL Editor، بالترتيب، كل ملف في تشغيل منفصل:
   - `supabase/migrations/14_security_baseline.sql`
   - `supabase/migrations/15_wallet_rpcs.sql` (يرفض التطبيق إن وُجد رصيد أو عملية في المحفظة)
   - `supabase/migrations/16_listing_views.sql`
4. **Worker `carna-api`:** في لوحة Cloudflare أضف المتغيرات `SUPABASE_URL` و`SUPABASE_ANON_KEY` (ويمكن `ALLOWED_ORIGINS`)، ثم `npm run deploy` من `workers/`.
5. **Cloudflare Pages:** أضف `SUPABASE_URL` و`SUPABASE_ANON_KEY` (اختياري، توجد قيم احتياطية)، ثم ادمج الفرع أو انشره.
6. **Supabase Auth:** فعّل Leaked Password Protection من Authentication → Settings.
7. **فحص سريع بعد النشر:**
   - زائر: يرى الإعلانات النشطة فقط، ولا يرى أرقام الهواتف في الاستجابة.
   - مستخدم: ينشر إعلاناً (يصبح pending)، يطلب شحناً، يرفع صورة.
   - مشرف: يوافق على إعلان، يؤكد الشحن أو يرفضه، يحظر مستخدماً.
   - `advisors` في Supabase: لا تحذيرات security جديدة.

## التراجع

- **الواجهة:** أعد نشر آخر نسخة من `main` في Cloudflare Pages.
- **Worker:** `wrangler rollback` أو أعد نشر النسخة السابقة.
- **قاعدة البيانات:** كل migration فيه قسم `ROLLBACK` في آخره (في تعليقات). الترتيب العكسي: 16 ثم 15 ثم 14. الأعمدة والجداول المضافة لا تُحذف (لا حذف بيانات). الأسلم عند مشكلة كبيرة: الاستعادة من النسخة الاحتياطية في الخطوة 1.

## ما لم يُختبر

- الـ migrations لم تُطبَّق على أي قاعدة (لا CLI ولا Docker، ولا DDL على الإنتاج). اختبار PGlite المحلي ينتظر الموافقة على تثبيت `@electric-sql/pglite`. لذلك الخطوة 2 (فرع Supabase) ضرورية.
- الـ Worker تم فحص أنواعه فقط (`tsc`)، ولم يُشغَّل بـ `wrangler dev`.

## معروف ومؤجل

- **الرسائل معطلة:** `src/lib/chat.ts` يستخدم `messages(listing_id, receiver_id, body)` بينما المخطط `messages(chat_id, sender_id, content)` + `chats`. خارج نطاق المرحلة 0.
- `.github/workflows` في جذر المستودع لا تعمل على المجلد الفرعي `app_new_design`.
- `purchase_plan` يدعم الورشات فقط؛ المعارض ومكاتب التأجير في المرحلة 3.
