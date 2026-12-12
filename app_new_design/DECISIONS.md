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
