# DECISIONS — carna-v2

## 2026-12-12 — مصدر المخطط والاختبار المحلي
- Supabase CLI و Docker غير مثبتين على جهاز التطوير، فلا `supabase db dump` ولا `supabase start`.
- **القرار:** استخراج المخطط الحي (قراءة فقط) من الكتالوج عبر Supabase MCP إلى `docs/live-schema.sql`، واختبار الـ migrations واختبارات الأمان محلياً على **PGlite** (`@electric-sql/pglite`، devDependency) مع محاكاة `auth.uid()` والأدوار anon/authenticated.
- لا تُنفَّذ أي DDL على الإنتاج، ولا حتى داخل transaction مُلغاة. التطبيق على الإنتاج يدوي من المالك وفق خطوات CHANGELOG.

## 2026-12-12 — جدول otp_codes
- التطبيق يستخدم Supabase Auth OTP (`signInWithOtp`/`verifyOtp`) ولا يقرأ `otp_codes`.
- **القرار:** سحب كل الصلاحيات عن anon/authenticated وحذف سياساته. لا يُحذف الجدول ولا بياناته (قاعدة «لا تحذف بيانات»).

## 2026-12-12 — البيانات الوهمية
- الموقع تحت الإنشاء؛ الأرقام والهواتف وروابط التواصل وهمية وتُستبدل في المرحلة الأخيرة. لا تُحذف بيانات الاختبار، وتُبنى القيم القابلة للتغيير (هاتف، sameAs...) لتُقرأ من `system_settings`.

## 2026-12-12 — وحدة المحفظة والباقات (P0-02)
- الباقات في المواصفة (P1-05) مسعّرة بالدولار `price_usd`، والحد الأدنى للشحن بالدولار (افتراضي 5$)، بينما كان `wallet_balance` و`wallet_transactions.amount` أعداداً صحيحة بالليرة القديمة.
- **القرار:** وحدة المحفظة = **الدولار** بنوع `numeric(12,2)`. تم التحقق (قراءة فقط) أن كل الأرصدة 0 ولا توجد أي عملية في `wallet_transactions`، فلا قيمة يُعاد تفسيرها. الـ migration يرفض التطبيق إن وُجدت أرصدة أو عمليات.
- `plans` و`subscriptions` أُنشئا في migration 15 بمخطط P1-05 لأن `purchase_plan` يجب أن يقرأ السعر من قاعدة البيانات. الترحيل: `premium`→ws_featured، `حصري`→ws_gold (خدمتان حالياً)، بدون تاريخ انتهاء (قديم). العمود `subscription_tier` يبقى للقراءة ويُحدَّث من `purchase_plan`.
- `purchase_plan` يدعم `workshop` فقط الآن؛ `dealer` و`rental_office` في المرحلة 3. `purchase_promotion` في المرحلة 2.
- الحد الأدنى للشحن في `system_settings.wallet_min_topup_usd` (5، قيمة مبدئية). حد أعلى 10000$ لكل طلب و5 طلبات معلّقة كحد أقصى لكل مستخدم.

## 2026-12-12 — حدّ معدل رفع الصور في الـ Worker (P0-03)
- لا يوجد KV ولا Durable Object مربوط بـ Worker `carna-api`، وإضافتهما تتطلب إنشاء موارد في حساب Cloudflare.
- **القرار:** الحد (60 صورة/ساعة/مستخدم) عبر Cache API. هذا حد تقريبي لأن الكاش لكل مركز بيانات، لكنه يكفي مع التحقق من الهوية. عند ربط KV يُستبدل بسهولة (`checkRateLimit`).
- الـ Worker يتحقق من التوكن عبر `/auth/v1/user`، ثم يقرأ صف المستخدم نفسه (RLS) لمعرفة `is_admin` ورفض المحظور أو المعطَّل. المتغير `SUPABASE_ANON_KEY` يُضبط في لوحة Cloudflare (وليس في `wrangler.toml`).
- المفاتيح: `listings|services/<user_id>/<yyyy>/<mm>/<uuid>.<ext>`. الصور القديمة المرفوعة بالمسار السابق لا يحذفها إلا المشرف.
