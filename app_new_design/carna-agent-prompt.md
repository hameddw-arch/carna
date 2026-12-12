# مهمة تطوير منصة كارنا (carna.online) — نسخة مطابقة للكود الفعلي

أنت وكيل برمجي تعمل على مستودع **كارنا**: منصة إعلانات سيارات وورشات صيانة للسوق السوري، عربية واتجاهها RTL.
نفّذ المرحلة المطلوبة **دون أن تسألني أي سؤال**. عند أي قرار غير محسوم، اتبع "قواعد اتخاذ القرار" في القسم 1 وسجّل قرارك في `DECISIONS.md`.

### نطاق التشغيل (مهم)
- **كل تشغيل ينفّذ مرحلة واحدة فقط.** المرحلة المطلوبة هي التي أذكرها في رسالتي (مثال: «نفّذ المرحلة 1»). إن لم أذكر مرحلة، فاقرأ `CHANGELOG-carna-v2.md`: ابدأ بأول مرحلة لم تكتمل، أو بالمرحلة 0 إن لم يوجد الملف.
- في نهاية المرحلة: حدّث `CHANGELOG-carna-v2.md`، وادفع الفرع، **ثم توقّف**. لا تبدأ المرحلة التالية في نفس التشغيل.
- **المرحلة 3 (التأجير) لا تُنفَّذ إلا إذا طلبتها صراحة**، حتى لو اكتملت المرحلة 2.

### الموقع تحت الإنشاء
- كل البيانات الحالية تجريبية: الإعلانات، والورشات، والأسعار، وأرقام الهواتف والواتساب، وروابط التواصل الاجتماعي. صاحب المشروع يضع القيم الحقيقية في المرحلة الأخيرة قبل الإطلاق.
- لذلك المطلوب في المهام التي تخص هذه القيم (P1-06، P1-11، P2-05، JSON-LD) هو **بنية تقرأها من `system_settings`** ويُخفى ما لا قيمة له، لا البحث عن القيم الحقيقية. يمكن أن تُترك القيم التجريبية الحالية في الـ seeds.
- لا تحذف البيانات التجريبية من قاعدة البيانات. والتحويل في P1-02 يُطبَّق عليها كما هو، و`docs/price-migration-review.md` للاطلاع فقط وليس شرطاً قبل التطبيق.

---

## 0. حقائق المشروع (تحقق منها ثم ابدأ)

- **المجلد المنشور:** `app_new_design/` وهو جذر العمل. **لا تغيّر اسمه ولا مكانه.** مستودع git جذره المجلد الأب (`CARNA/`). النسخة القديمة `app/` نُقلت إلى `_archive/`.
- **ملاحظة:** `app_new_design/.github/workflows/supabase-backup.yml` لا يعمل، لأن GitHub يقرأ `.github` من جذر المستودع فقط. لا تنقله (قد يحتاج أسراراً غير مضبوطة)، واذكر ذلك في التقرير النهائي.
- **المستودع:** `https://github.com/hameddw-arch/carna.git`. النشر على **Cloudflare Pages** (`wrangler.toml`، `pages_build_output_dir = ./dist`).
- **الواجهة:** React 19 + Vite 8 + TypeScript + Tailwind 4 + react-router-dom 7 + react-helmet-async + vite-plugin-pwa. أيقونات `lucide-react` مثبتة مسبقاً.
- **الخلفية:** Supabase (Postgres + Auth بالهاتف OTP + Realtime). الاستعلامات في `src/lib/queries/*.ts`. الـ migrations في `supabase/migrations/` (01, 06 حتى 13)، والمخطط الأساسي القديم في `supabase/schema_reference.sql`، ودوال الـ Edge في `supabase/functions/` (send-email، send-sms)، والـ seeds في `supabase/seeds/`. التوثيق في `docs/` والهوية في `brand/`. مجلد `../_archive/` أرشيف خارج git: لا تعتمد عليه.
- **رفع الصور:** Cloudflare Worker في `workers/src/index.ts` (R2)، والواجهة تستدعيه من `src/lib/imageUpload.ts` و`src/components/ImageUploader.tsx`.
- **حقن meta من الخادم:** Pages Function في `functions/listing/[id].ts`.
- **sitemap:** `scripts/gen-sitemap.mjs` يعمل بعد البناء.
- **الجداول الموجودة:** `users` (فيها `wallet_balance`, `is_admin`, `verified`, `is_banned`)، `listings` (الأعمدة: `price`, `km`, `fuel`, `transmission`, `color`, `city`, `make`, `model`, `year`, `status`...)، `listing_images`، `listing_tags`، `services` (الورشات، فيها `subscription_tier`, `verified`, `inspection`, `rating`, `views_count`, `whatsapp_clicks`)، `service_images`، `service_categories`، `messages`، `notifications`، `ad_packages`، `featured_listings`، `wallet_transactions`، `otp_codes`، `governorates`، `system_settings`، وجداول المراجعات وسجل الإدارة.
- **الدفع الحالي:** محفظة داخلية. المستخدم يشحن رصيده يدوياً (سيريتل كاش وغيرها) من `WalletPage.tsx`، والمشرف يؤكد العملية، ثم يشتري الاشتراكات من الرصيد.

### قبل أي تعديل
1. `git pull` على الفرع الرئيسي، ثم أنشئ فرع `feature/carna-v2`. **لا تدفع (push) إلى الفرع الرئيسي أبداً**، لأن Cloudflare Pages ينشر منه مباشرة. يُسمح بدفع `feature/carna-v2` (يعطي رابط معاينة على Cloudflare).
2. `npm ci` ثم `npm run build` داخل `app_new_design/`. إن فشل البناء، أصلحه أولاً وسجّل السبب.
3. **مخطط قاعدة البيانات الحقيقي قد يختلف عن ملفات الـ migrations** (قد تكون عُدّلت يدوياً من لوحة Supabase). استخرجه للقراءة فقط: إن كان Supabase CLI مربوطاً (`supabase/.temp/linked-project.json`)، شغّل `supabase db dump --schema public --data-only=false -f docs/live-schema.sql`. إن تعذّر ذلك، اعتمد على ملفات الـ migrations وسجّل ذلك في `DECISIONS.md`.
4. اكتب `AUDIT.md`: المسارات الفعلية، الجداول والأعمدة، والفروق بين ما يستخدمه الكود وما في قاعدة البيانات.

---

## 1. قواعد ملزمة وقواعد اتخاذ القرار

### قواعد ملزمة
- **لا تطبّق أي migration على قاعدة البيانات الإنتاجية.** اكتب كل تعديل في ملف جديد `supabase/migrations/14_...sql` وما بعده، مع قسم تراجع (rollback) في تعليق أسفله. اختبره محلياً عبر `supabase start` إن كان Docker متاحاً. في النهاية، اكتب في `CHANGELOG-carna-v2.md` ترتيب تطبيقها، وصاحب المشروع يطبّقها بنفسه.
- **لا تغيّر الإطار أو المكتبات الأساسية.** أضف مكتبة فقط عند الضرورة واذكرها في `DECISIONS.md`.
- **لا تحذف بيانات.**
- **أي عملية تمسّ المال أو الصلاحيات** (الرصيد، الاشتراك، الترويج، التوثيق، صلاحية المشرف) تُنفَّذ **على الخادم فقط**: دالة Postgres `SECURITY DEFINER` تتحقق من الصلاحية، أو Edge Function. ممنوع أن يحسب كود الواجهة رصيداً أو يحدّثه.
- **الهوية البصرية:** اللون `#FDB700`، خط Tajawal، الشعارات الحالية، الوضع الليلي، ونظام الألوان في Tailwind كما هو.
- **النصوص بالعربية،** وما يرد بين «» في هذا الملف يُستخدم حرفياً.
- **RTL:** استخدم في المكونات الجديدة الخصائص المنطقية (`ms-`/`me-`/`ps-`/`pe-` في Tailwind) بدل left/right.
- **لا شارات ثقة ولا أرقام مزيفة:** لا «موثق» ولا تقييم ولا عدد مستخدمين ولا رقم هاتف إلا من بيانات حقيقية.
- **الجوال أولاً:** اختبر كل صفحة معدّلة على عرض 375px.

### قواعد اتخاذ القرار (بدل الأسئلة)
1. إذا وُجد نمط قائم في الكود، اتبعه.
2. القيم المجهولة (سعر الصرف، أرقام الواتساب، روابط التواصل) تُوضع في جدول `system_settings` الموجود وتُدار من تبويب الإعدادات في لوحة الإدارة (`src/pages/admin/SettingsTabContent.tsx`). القيم الخاصة بالبناء فقط تذهب إلى `.env.example`.
3. عند التعارض، اختر الأبسط.
4. إذا تعذّر جزء، نفّذ أقرب بديل، واشرحه في `DECISIONS.md`، وأكمل.
5. اعمل commit لكل مهمة برسالة تبدأ برقمها (مثال: `P0-01: restrict users table updates`).

---

## المرحلة 0: الأمان (أولوية قصوى)

> **تنبيه نشر:** migrations هذه المرحلة تغيّر الصلاحيات التي تعتمد عليها الواجهة الحالية (مثل `transactions.ts` و`incrementListingViews`). إن طُبّقت على قاعدة البيانات قبل نشر الواجهة الجديدة أو بعدها بوقت، تتعطل وظائف قائمة. اكتب في `CHANGELOG-carna-v2.md` خطوات نشر متزامنة: دمج الفرع ونشر Pages، ثم تطبيق كل migrations المرحلة 0 مباشرة، مع أوامر التراجع إن فشل شيء.

### الوضع الفعلي لقاعدة البيانات (فُحص مباشرة في 12 كانون الأول 2026)
الصلاحيات (GRANT) وسياسات RLS على المشروع الحقيقي تختلف عن ملفات الـ migrations:

| الجدول | anon | authenticated | السياسات الحالية | النتيجة |
| --- | --- | --- | --- | --- |
| `users` | INSERT, UPDATE, SELECT | SELECT فقط | insert بـ `true` لـ anon، وقراءة عامة `true` | أي زائر بدون تسجيل يستطيع إدخال صفوف (مثلاً حجز رقم هاتف شخص آخر فيفشل تسجيله لأن `phone` فريد). أرقام كل المستخدمين مقروءة للعموم. المستخدم المسجّل **لا يستطيع** تعديل اسمه أو ملفه |
| `listings` | SELECT | SELECT فقط | insert بـ `true`، وupdate بـ `true` | **نشر الإعلانات وتعديلها من الموقع معطّل** لأن المستخدم المسجّل لا يملك صلاحية INSERT/UPDATE. ولو أُضيفت الصلاحية دون إصلاح السياسات، سيستطيع أي مستخدم تعديل إعلانات غيره |
| `listing_images` | لا شيء | لا شيء | — | رفع صور الإعلان إلى الجدول معطّل |
| `services` | SELECT | INSERT, UPDATE | insert بشرط تسجيل الدخول فقط، ولا توجد سياسة UPDATE | المستخدم يستطيع إنشاء ورشة بـ `verified = true` و`subscription_tier = 'premium'` و`status = 'active'` مجاناً. وحفظ تعديلات لوحة الورشة لا يعمل |
| `featured_listings` | SELECT | INSERT | insert لمالك الإعلان دون أي شرط آخر | المستخدم يستطيع تمييز إعلانه بأي مدة مجاناً |
| `wallet_transactions` | لا شيء | INSERT, SELECT | insert بشرط `user_id = auth.uid()` فقط | المستخدم يستطيع إنشاء عمليات `credit` وهمية. وتأكيد المشرف للشحن (يحدّث `users.wallet_balance` من الواجهة) معطّل لأن authenticated لا يملك UPDATE على `users` |

ومن تقرير Security Advisors في Supabase: 6 دوال `SECURITY DEFINER` قابلة للاستدعاء من anon عبر `/rest/v1/rpc/` (`handle_new_user`, `handle_new_message`, `rls_auto_enable`, `update_service_rating`, `increment_listing_views`, `increment_service_stat`)، و5 دوال بلا `search_path` ثابت، وجدول `service_categories` عليه RLS بلا أي سياسة (فلا يُقرأ)، وحماية كلمات المرور المسرّبة معطّلة.

### P0-01 إعادة بناء الصلاحيات والسياسات
اكتب migration `14_security_baseline.sql` تحقق ما يلي، ثم migration اختبار (P4) يثبت كل بند:
1. **`users`:**
   - اسحب INSERT وUPDATE وTRUNCATE من anon. احذف سياسات `anon can insert user` و`users_insert_own` و`anon can read user` و`users_read_own` المكررة. إنشاء الصف يتم فقط عبر trigger `handle_new_user`.
   - امنح authenticated صلاحية UPDATE على الأعمدة المسموحة فقط: `GRANT UPDATE (name, avatar_url) ON public.users TO authenticated` (أضف أعمدة الإشعارات إن وُجدت)، مع سياسة `auth.uid() = id` في USING وWITH CHECK. هكذا لا يمكن تعديل `wallet_balance` و`is_admin` و`verified` و`is_banned` من الواجهة إطلاقاً.
   - القراءة: أنشئ view `public_profiles` (id, name, avatar_url, rating, rating_count, created_at) بـ `security_invoker = false` ومملوكة لدور يتجاوز RLS، أو دالة، وامنح SELECT عليها لـ anon وauthenticated. جدول `users` نفسه: قراءة الصف للمالك وللمشرف فقط. عدّل الاستعلامات في `src/lib/queries/*.ts` التي تجلب `users(name, phone, rating, rating_count)` لتقرأ من `public_profiles`.
   - رقم الهاتف يُجلب عند الضغط على «اتصال» عبر RPC `get_listing_contact(listing_id)` تحترم عمود `listings.hide_phone`.
   - `AccountSettingsPage.tsx` (تعطيل الحساب يحدّث `verified` و`role`): استبدله بـ RPC `deactivate_my_account()`. ملاحظة: عمود `role` غير موجود في الجدول الحقيقي.
2. **`listings` و`listing_images`:**
   - امنح authenticated صلاحيات INSERT وUPDATE وDELETE.
   - السياسات: INSERT بشرط `user_id = auth.uid()` و`status = 'pending'`. UPDATE وDELETE لمالك الإعلان فقط (`user_id = auth.uid()`). المالك لا يستطيع تغيير `status` إلى `active` بنفسه (trigger يمنع ذلك لغير المشرف)، ولا تعديل `views` أو `view_count`. احذف السياستين ذواتي `true`. و`listing_images`: إدراج وحذف لمالك الإعلان المرتبط فقط.
   - المشرف: سياسة ALL عبر `public.is_admin()`.
   - **ملاحظة:** الإعلانات الجديدة ستدخل `pending`. تأكد أن تبويب الإعلانات في لوحة الإدارة يعرض المعلّق ويسمح بالموافقة، وأن صاحب الإعلان يرى حالته في لوحته. إن لم يكن ذلك موجوداً، أضفه ضمن هذه المهمة.
3. **`services`:** INSERT بشرط `user_id = auth.uid()` و`status = 'pending'` و`verified = false` و`subscription_tier` بقيمته المجانية (trigger يفرض ذلك لغير المشرف). UPDATE للمالك على الأعمدة الوصفية فقط (الاسم، الوصف، الهاتف، الواتساب، العنوان، ساعات العمل، الصور، الخرائط، أنواع الخدمات)، عبر column grants أو trigger. `verified` و`status` و`subscription_tier` و`rating` والعدّادات يغيّرها المشرف أو دوال الخادم فقط.
4. **`featured_listings`:** اسحب INSERT من authenticated. الإدراج يتم فقط عبر `purchase_promotion` (P0-02).
5. **`wallet_transactions`:** اسحب INSERT المباشر من authenticated. طلب الشحن يتم عبر RPC `request_wallet_topup(amount, method, ref)` تنشئ صفاً بنوع `pending` فقط.
6. **`service_categories`:** سياسة قراءة عامة.
7. **الدوال:** لكل دالة `SECURITY DEFINER` أضف `SET search_path = public, pg_temp`. اسحب EXECUTE من anon وauthenticated عن دوال الـ triggers (`handle_new_user`, `handle_new_message`, `update_service_rating`) وعن `rls_auto_enable`. أبقِ `increment_listing_views` و`increment_service_stat` متاحتين للعموم.
8. اسحب TRUNCATE من anon وauthenticated عن كل جداول `public`.
9. في نهاية التقرير، ذكّر صاحب المشروع بتفعيل Leaked Password Protection من لوحة Supabase (Auth ← Password security).

### P0-02 نقل عمليات المحفظة إلى الخادم
**المشكلة:** `src/lib/queries/transactions.ts` يقرأ الرصيد ويحسبه ويكتبه من المتصفح (`approveTransaction` و`purchaseSubscription`). على المشروع الحقيقي هذا لا يعمل أصلاً، لأن authenticated لا يملك UPDATE على `users`. لذلك تأكيد الشحن وشراء الباقات معطّلان حالياً.
**المطلوب:**
1. دوال Postgres بصلاحية `SECURITY DEFINER`، تعمل داخل transaction وتقفل صف المستخدم بـ `FOR UPDATE`:
   - `approve_wallet_topup(tx_id uuid)`: للمشرف فقط. تحوّل العملية من `pending` إلى `credit` وتضيف المبلغ مرة واحدة فقط.
   - `reject_wallet_topup(tx_id uuid, reason text)`: للمشرف فقط.
   - `purchase_plan(plan_id, target_type, target_id)`: للمستخدم. تتحقق من الملكية والرصيد والسعر **من قاعدة البيانات وليس من الواجهة**، ثم تخصم، وتسجّل `debit`، وتفعّل الاشتراك.
   - `purchase_promotion(...)`: للمرحلة 2.
2. عدّل `transactions.ts` لتستدعي هذه الدوال عبر `supabase.rpc`.
3. أضف قيد `CHECK (wallet_balance >= 0)`.

### P0-03 حماية Worker رفع الصور
**المشكلة:** `POST /upload` و`DELETE /delete?key=` في `workers/src/index.ts` لا يتحققان من هوية المستدعي. ترويسة CORS لا تحمي من الطلبات المباشرة.
**المطلوب:**
1. الواجهة ترسل `Authorization: Bearer <supabase access token>` من `supabase.auth.getSession()`.
2. الـ Worker يتحقق من التوكن عبر `GET {SUPABASE_URL}/auth/v1/user` (المتغيرات `SUPABASE_URL` و`SUPABASE_ANON_KEY` في إعدادات الـ Worker)، ويرفض بـ 401 إذا فشل التحقق.
3. مفتاح الملف يتضمن معرّف المستخدم: `listings/<user_id>/<yyyy>/<mm>/<uuid>.<ext>`. الحذف مسموح فقط لمفتاح يبدأ بمعرّف المستدعي، أو للمشرف.
4. حدّ معدل الرفع: 60 صورة في الساعة لكل مستخدم (عبر KV أو Durable Object إن توفر، وإلا عبر Cache API مع تسجيل القرار).
5. الامتداد يُحدَّد من `file.type` لا من اسم الملف، وأزل `image/gif`.

### P0-04 عدّاد المشاهدات
`incrementListingViews` في `listings.ts` يقرأ `view_count` ثم يكتبه من المتصفح، والمتصفح لا يملك صلاحية UPDATE على `listings`، لذلك يبقى العدد 0. قاعدة البيانات فيها أصلاً دالة `increment_listing_views(lid uuid)` (SECURITY DEFINER) تزيد العمود `views`. في الجدول عمودان: `views` و`view_count`.
**المطلوب:** اعتمد `views` فقط. انقل قيم `view_count` إليه (`views = greatest(views, view_count)`)، ثم أوقف استخدام `view_count` في الكود (أبقِ العمود دون حذف). اجعل الواجهة تستدعي `supabase.rpc('increment_listing_views', { lid })` مرة واحدة لكل زائر خلال 24 ساعة (localStorage داخل try/catch)، واعرض `views` في البطاقة والتفاصيل.

### P0-05 أسرار وروابط في الكود
- `functions/listing/[id].ts` و`scripts/gen-sitemap.mjs` يحتويان رابط Supabase والمفتاح العام مكتوبين مباشرة. المفتاح publishable وليس سرياً، لكن انقله إلى متغيرات البيئة (`env.SUPABASE_URL`، `env.SUPABASE_ANON_KEY`) مع الإبقاء على القيمة الحالية كـ fallback.
- تأكد أن `.env.local` مذكور في `.gitignore` وأنه غير موجود في تاريخ git. إن وُجد، سجّل ذلك في التقرير النهائي تحت «يجب تدوير المفاتيح» ولا تعدّل التاريخ.

---

## المرحلة 1: الإصلاحات والإطلاق

### P1-01 طبقة بيانات واحدة للسيارات
**المشكلة:** تحويل بيانات السيارة مكرر في ثلاثة أماكن (`HomePage.tsx` مرتين و`BrowseCarsPage.tsx`) وفيه أخطاء:
- `price: \`$${car.price?.toLocaleString()}\`` يضع علامة $ أمام سعر بالليرة.
- `mileage: \`${car.mileage} كم\`` بينما العمود اسمه `km`، وهذا سبب «undefined كم».
- قيم افتراضية مخترعة: `body_type || 'سيدان'` و`fuel_type || 'بنزين'` و`transmission || 'أوتوماتيك'` و`condition || 'مستعمل'`، مع أن الأعمدة الحقيقية `fuel` و`transmission`.

**المطلوب:**
1. أنشئ `src/lib/listingMapper.ts` بدالة `toCarCard(row)` تُستخدم في كل الصفحات (الرئيسية، التصفح، المفضلة، المقارنة، لوحة المستخدم). احذف التحويلات المكررة.
2. حدّث `src/types/index.ts` ليطابق أعمدة قاعدة البيانات الفعلية (`km`, `fuel`, `transmission`...). احذف `[key: string]: any` من `Car` حيث أمكن.
3. القيم المفقودة لا تُخترع: يُخفى الحقل، أو يظهر «—» عند الضرورة.
4. أنشئ `src/lib/format.ts` فيه `formatPrice` و`formatKm` و`formatNumber`. استخدم الأرقام الغربية (`en-US`) بفواصل الآلاف في كل الموقع، لأن `CarCard` يستخدم حالياً `ar-SA` وبقية الصفحات لا.

### P1-02 العملة
السياق: منذ 1 كانون الثاني 2026 الليرة السورية الجديدة = 100 ليرة قديمة. أسعار الإعلانات الحالية مُدخلة بالليرة القديمة (مثل 68,000,000)، وفي جدول `ad_packages` أيضاً (500000 و900000)، وفي `system_settings.premium_ad_price` (50000)، والحد الأدنى للشحن في `WalletPage.tsx` (1000).
**المطلوب:**
1. migration: أضف `price_currency text not null default 'USD' check (price_currency in ('USD','SYP'))` إلى `listings`، و`price_legacy_old_syp bigint`، و`price_needs_review boolean not null default false`. وغيّر `price` إلى `bigint`.
   - **تحذير:** الأسعار الحالية غير متسقة، فلا تقسم كل الصفوف على 100 دون تمييز. مثلاً «هوندا سيفيك 2019» بسعر 68,000,000 تبدو بالليرة القديمة، بينما «هيونداي توسان 2020» بسعر 8,100,000 و«هوندا سيفيك 2023» بسعر 11,000,000 لا تتسق معها. ويبدو أن معظم الإعلانات الحالية (نحو 16) بيانات تجريبية.
   - للصفوف الموجودة: انسخ السعر إلى `price_legacy_old_syp`، واجعل `price_currency = 'SYP'`، واقسم `price` على 100. ثم اجعل `price_needs_review = true` لكل صف يبعد سعره الناتج عن وسيط نفس الماركة (أو وسيط كل الإعلانات إن قلّت المقارنات عن 3) بأقل من 30% أو أكثر من 300%.
   - اكتب `docs/price-migration-review.md`: جدول بكل إعلان (المعرّف، العنوان، السعر الأصلي، السعر بعد التحويل، هل يحتاج مراجعة). صاحب المشروع يراجعه **قبل** تطبيق الـ migration.
   - في لوحة الإدارة، تبويب الإعلانات: فلتر «أسعار تحتاج مراجعة» مع إمكانية تعديل السعر والعملة وإلغاء العلامة.
2. اعتمد **الدولار** عملة لكل أسعار المنصة الداخلية (الباقات، الترويج، المحفظة). أضف `currency` إلى `wallet_transactions` بقيمة افتراضية `USD`. للعمليات الحالية: قسّم على 100 وضع `SYP`، ولا تحوّلها إلى دولار.
3. أضف إلى `system_settings` المفتاح `new_syp_per_usd` بقيمة `null` وحقلاً لتعديله في تبويب الإعدادات.
4. `formatPrice(amount, currency)`:
   - USD: «$6,800»
   - SYP: «680,000 ل.س»
   - إذا كان `new_syp_per_usd` مضبوطاً، يظهر تحته سطر رمادي «≈ <المبلغ بالعملة الأخرى>».
5. `PostAdPage.tsx` و`EditAdPage.tsx`: حقل السعر + اختيار العملة («دولار» / «ليرة سورية جديدة»)، مع ملاحظة «بالليرة الجديدة بعد حذف الصفرين». احذف التسمية «السعر (ل.س)».
6. `functions/listing/[id].ts` و`productSchema` في `src/lib/schemas.ts`: `priceCurrency` يأخذ قيمته من العمود، لا القيمة الثابتة 'SYP'.
7. **معيار القبول:** لا يظهر رمز $ بجانب مبلغ بالليرة، ولا مبلغ بالليرة القديمة، في أي صفحة.

### P1-03 الفلاتر لا تعمل فعلياً
**المشكلة:** `HomePage.tsx` و`BrowseCarsPage.tsx` يرسلان إلى `fetchListings` المفاتيح `condition` و`body_type` و`year` و`priceMin` و`priceMax`، بينما الدالة تقبل `yearFrom/yearTo/priceFrom/priceTo` وتتجاهل الباقي. لذلك معظم الفلاتر لا تفعل شيئاً. وفلتر `tag` يستخدم `filter('listing_tags.tag', ...)` على جدول مرتبط، وهذا لا يستبعد الإعلانات غير المطابقة.
**المطلوب:**
1. أعد كتابة `fetchListings(filters)` بواجهة TypeScript صارمة: `q` (بحث نصي)، `city`، `make`، `model`، `yearFrom`، `yearTo`، `priceFrom`، `priceTo`، `currency`، `kmMax`، `fuel`، `transmission`، `bodyType`، `condition`، `customsStatus` (بعد P1-09)، `sellerType`، `tag` (عبر `listing_tags!inner`)، `sort` (`newest` | `price_asc` | `price_desc`)، `page`، `pageSize` (24 افتراضياً). وتُرجع `{ rows, total }` باستخدام `count: 'exact'`.
2. الأعمدة غير الموجودة في الجدول (`body_type` و`condition` على الأرجح؛ تحقق من AUDIT) أضفها بـ migration مع قيود `check`.
3. أنشئ مكوّن `src/components/CarFilters.tsx` واحداً، يُستخدم في الرئيسية و`/browse`. الفلاتر تُحفظ في رابط الصفحة عبر `useSearchParams`.
4. الحقول:
   - الحالة: الكل/جديد/مستعمل
   - المحافظة: من جدول `governorates`
   - الماركة: **كل** الماركات (احذف `.slice(0, 8)` من `fetchDistinctMakes`) مرتبة حسب العدد
   - الموديل: يعتمد على الماركة المختارة
   - السنة من/إلى (1980 حتى السنة الحالية + 1)
   - السعر من/إلى مع العملة
   - المسافة حتى (50k/100k/150k/200k/300k)
   - الوقود: بنزين/ديزل/كهرباء/هجين/غاز
   - ناقل الحركة
   - الفئة
   - وضع الجمارك
5. البحث في أعلى الرئيسية (الماركة، الموديل، المحافظة، السعر) ينقل إلى `/browse?...`. احذف خيارات القوائم المكتوبة يدوياً («تويوتا، مرسيدس...»).
6. وحّد التسمية: «المحافظة» بدل «المدينة». وأصلح «دفع رباعى» إلى «دفع رباعي» في `BrowseCarsPage.tsx`.
7. صور أنواع الهيكل في `BrowseCarsPage.tsx` مأخوذة من `lh3.googleusercontent.com/aida-public/...` (روابط مؤقتة من أداة توليد تصاميم، وإحداها فيها نص «FILTER»). استبدلها بأيقونات SVG محلية في `public/body-types/`.
8. البحث النصي: خانة في الترويسة وفي `/browse`، placeholder «ابحث عن ماركة، موديل أو مدينة…». البحث على الخادم باستخدام `ilike` على `title` و`make` و`model` و`city`، أو عمود `tsvector` مع فهرس GIN إن كان الأداء يتطلب.

### P1-04 حالات التحميل والصفحات الفارغة
1. `SkeletonCard` و`SkeletonWorkshopCard`: 6 بطاقات أثناء التحميل. رسالة «لا توجد سيارات مطابقة» تظهر فقط بعد انتهاء الطلب.
2. `/browse` تعرض حالياً أول 12 سيارة فقط دون ترقيم حقيقي (فُحص على الموقع المنشور في 12 كانون الأول 2026). اجعلها تعرض النتائج مع ترقيم حقيقي من `total`، وزر «مشاهدة المزيد» يحمّل الصفحة التالية ويختفي عند انتهاء النتائج.
3. `WorkshopsDirectoryPage.tsx`: لا يظهر «(0 ورشة)» ولا أزرار الترقيم 1/2/3 الثابتة أثناء التحميل. الترقيم يُحسب من العدد الفعلي. فلتر «ميكانيك» لا يكون محدداً افتراضياً.
4. عند فشل الطلب: «تعذّر التحميل، تحقق من اتصالك» + زر «إعادة المحاولة».
5. استبدل `console.error` الصامت في `.catch` بحالة خطأ ظاهرة للمستخدم.

### P1-05 توحيد الباقات
**المشكلة:** الباقات مكتوبة يدوياً بثلاث نسخ متناقضة: `HomePage.tsx` ($0/$49/$99)، و`WorkshopsDirectoryPage.tsx` (0/10,000/25,000 ل.س)، و`SubscriptionPlansPage.tsx` (25,000 ل.س وغيرها)، إضافة إلى `SubscriptionManagementPage.tsx` ($49 و$149 مشطوب و$99 بقيم ثابتة). وفي قاعدة البيانات جدول `ad_packages` غير مستخدم.
**المطلوب:**
1. migration: جدول `plans` (id, audience: `workshop` | `dealer` | `rental_office`, code, name_ar, price_usd numeric(10,2), duration_days, features jsonb [{text, included}], limits jsonb {max_listings, max_images, featured_slots}, is_highlighted, sort_order, is_active). القيم الأولية:

| audience | code | name_ar | price_usd | المزايا |
| --- | --- | --- | --- | --- |
| workshop | ws_free | مجانية | 0 | ✓ صفحة ورشة، ✓ صورة واحدة، ✗ أولوية في البحث، ✗ إحصائيات |
| workshop | ws_featured | مميزة | 10 | ✓ ظهور أعلى، ✓ 10 صور، ✓ إحصائيات الزيارات والواتساب، ✓ شارة «مميزة» |
| workshop | ws_gold | ذهبية | 25 | ✓ كل ما سبق، ✓ أولوية في «اطلب فحص السيارة»، ✓ ظهور في الرئيسية |
| dealer | dl_basic | معرض أساسي | 15 | ✓ حتى 15 سيارة، ✓ صفحة معرض، ✓ إحصائيات |
| dealer | dl_pro | معرض احترافي | 40 | ✓ سيارات غير محدودة، ✓ 3 تثبيتات شهرياً |
| rental_office | ro_free | مكتب مجاني | 0 | ✓ حتى 3 سيارات |
| rental_office | ro_basic | مكتب أساسي | 15 | ✓ حتى 15 سيارة، ✓ إحصائيات |
| rental_office | ro_pro | مكتب احترافي | 35 | ✓ غير محدود، ✓ ظهور موسمي مميز |

2. `services.subscription_tier` الحالي (`premium` و`حصري` وغيرهما): أنشئ جدول `subscriptions` (user_id, plan_id, target_type, target_id, starts_at, ends_at, status). حوّل القيم الحالية إليه: `premium` → ws_featured، `حصري` → ws_gold، والباقي → ws_free. أبقِ العمود القديم للقراءة حتى يكتمل الانتقال.
3. مكوّن `PlansTable` يقرأ من `plans` حسب `audience` ويُستخدم في الرئيسية والورشات و`/plans` و`/subscription`. احذف كل الأسعار المكتوبة يدوياً.
4. الشراء عبر `purchase_plan` من P0-02 بالرصيد. إذا لم يكفِ الرصيد، ينتقل المستخدم إلى `/wallet` مع المبلغ الناقص.
5. `SubscriptionManagementPage.tsx` يعرض اشتراكات المستخدم الحقيقية وسجل الخصم من `wallet_transactions`، لا جدولاً ثابتاً.

### P1-06 إزالة الوعود والبيانات المزيفة
1. `CarDetailPage.tsx` السطر ~227: شارة «مفحوصة ومضمونة» تظهر دائماً. احذف «ومضمونة»، واجعل الشارة «مفحوصة» مشروطة بعمود جديد `inspected_at` (يملؤه المشرف أو الورشة بعد فحص حقيقي).
2. «بائع غير معروف» تصبح «مالك خاص».
3. الصفحة الرئيسية: قسم «أبرز ورشات الصيانة» يعرض ورشات ثابتة بتقييمات 4.8 و4.9 و4.5 وشارة توثيق. اجعله يقرأ من `services` الحقيقية. التقييم يُعرض فقط عند وجود 3 مراجعات فعلية على الأقل، وإلا «جديدة على كارنا». شارة التوثيق تعتمد على `services.verified`، لا على `subscription_tier === 'premium'` (الاشتراك المدفوع ليس توثيقاً). عدّل ذلك في `WorkshopDetailsPage.tsx` و`WorkshopsDirectoryPage.tsx`. ودليل الورشات يعرض حالياً تقييماً مثل «4.9 (0 تقييم)»، أي تقييم بلا مراجعات. القاعدة نفسها (3 مراجعات على الأقل) تُطبَّق في كل مكان يظهر فيه تقييم ورشة: البطاقات، والقائمة المميزة، وصفحة التفاصيل، وJSON-LD.
4. استبدل النصوص:
   - «انضم إلى أكبر منصة سيارات في المنطقة...» ← «انضم إلى كارنا ووصّل خدماتك لآلاف المهتمين بالسيارات في سوريا»
   - «سوق آمن وموثوق: جميع السيارات المستعجلة تخضع للفحص المبدئي» ← «اطلب فحص أي سيارة في ورشة معتمدة قبل الشراء»، وزر «اعرف المزيد» يذهب إلى صفحة جديدة `/inspection`.
   - `AboutCARNAPage.tsx`: «+10,000 سيارة مدرجة» وأي إحصائية مشابهة تُحسب من قاعدة البيانات أو تُحذف.
5. `src/lib/schemas.ts`: احذف من `localBusinessSchema` كلاً من `aggregateRating` (4.5 و«1000+» مخترعة، وغوغل يعاقب على ذلك)، و`priceRange: '₪₪₪'` (رمز الشيكل)، والهاتف `+963-xxx-xxx-xxx`. الهاتف وروابط التواصل تأتي من `system_settings`، وما لا قيمة له لا يُكتب. ويشمل ذلك JSON-LD الخاص بـ `Organization` المحقون في الصفحة: الهاتف `+963-xxx-xxx-xxx`، و`sameAs` المكتوبة يدوياً (`facebook.com/carna.online` و`instagram.com/carna.online` و`twitter.com/carnaonline`) قد لا تكون حسابات حقيقية، فتُقرأ من `system_settings` وتُحذف إن كانت فارغة. و`foundingDate` لا يُكتب إلا إن كان صحيحاً.
6. **أرقام وهمية تُرسل المستخدم إلى أرقام عشوائية:**
   - `Contact.tsx`: `wa.me/963000000000`
   - `SubscriptionPlansPage.tsx`: `tel:0119999`
   - `WorkshopDetailsPage.tsx`: fallback `'912345678'` عند غياب رقم الورشة
   - `WalletPage.tsx`: رقم سيريتل كاش `0991000000`

   كلها تُقرأ من `system_settings` (`admin_whatsapp`، `support_phone`، `payment_methods` بصيغة JSON فيها الاسم والتعليمات والرقم). إذا لم يوجد رقم، يُخفى الزر. الورشة بدون رقم لا يظهر لها زر واتساب.
7. `Login.tsx`: روابط «شروط الاستخدام» و«سياسة الخصوصية» تشير إلى `#`. اجعلها `/terms` و`/privacy` (تفتح في تبويب جديد).

### P1-07 تجربة الجوال
1. أقل من 768px: الفلاتر تُخفى، ويظهر زر ثابت أسفل الشاشة «فلترة وترتيب (عدد الفلاتر المفعّلة)» يفتح bottom sheet، مع زري «عرض النتائج (العدد)» و«مسح الكل».
2. البطاقات بعمودين على الجوال، في نسخة مضغوطة.
3. `index.html`: احذف `maximum-scale=1.0, user-scalable=no`، وغيّر `<html lang="en">` إلى `<html lang="ar" dir="rtl">`.
4. أهداف الضغط لا تقل عن 44×44px.

### P1-08 زر إضافة الإعلان
**الوضع الحالي:** صفحة `/post-ad` موجودة، لكن زر «+ أضف إعلانك» يظهر في `Header.tsx` للمسجلين فقط.
**المطلوب:**
1. أظهر الزر للجميع بنص «+ بيع سيارتك». لغير المسجّل يذهب إلى `/login` مع `state.from = '/post-ad'`، ثم يعود إليها بعد الدخول (تحقق أن `Login.tsx` يحترم `state.from`).
2. على الجوال: زر عائم دائري أصفر بعلامة + أسفل الشاشة، لا يتداخل مع زر الفلترة ولا مع `InstallPrompt`.
3. `PostAdPage.tsx`:
   - قسّم النموذج إلى 4 خطوات بشريط تقدم: «السيارة» ثم «الحالة» ثم «الصور» ثم «السعر والتواصل».
   - حد أدنى 3 صور عبر `ImageUploader` الموجود.
   - مسودة تلقائية في localStorage (داخل try/catch).
   - تنبيه سعر غير مانع: إذا ابتعد السعر عن متوسط نفس الماركة والموديل (±2 سنة) بأقل من 40% أو أكثر من 250%، مع وجود 5 إعلانات مقارنة على الأقل، يظهر «السعر يبدو بعيداً عن أسعار السوق لهذا الموديل، تأكد منه». احسب المتوسط عبر RPC.
   - طبّق التغييرات نفسها على `EditAdPage.tsx`.

### P1-09 حقول السوق السوري
migration تضيف إلى `listings` (كلها nullable):
- `customs_status`: `cleared` «مجمركة» | `not_cleared` «غير مجمركة» | `temporary` «إدخال مؤقت»
- `plate_type`: «خاصة» | «عامة» | «بدون لوحة»
- `plate_governorate`
- `paint_status`: `original` «أصلية بالكامل» | `partial` «مدهونة جزئياً» | `full` «مدهونة بالكامل»
- `painted_parts text[]`
- `owners_count smallint`
- `accident_history`: «لا يوجد» | «بسيط» | «كبير»
- `is_negotiable boolean default false`
- `accepts_swap boolean default false`

اعرضها في قسم «المواصفات الأساسية» في `CarDetailPage.tsx`، وأخفِ أي حقل فارغ، ومنها «المحرك / نوع السيارة: غير محدد». على البطاقة شارتان صغيرتان: «قابل للتفاوض» و«مقايضة».

### P1-10 صفحة السيارة
1. الزر الأساسي «تواصل عبر واتساب» بلون `#25D366`، برسالة جاهزة: «مرحباً، أنا مهتم بسيارتك (<العنوان>) المعروضة على كارنا: https://carna.online/car/<id>».
2. بجانبه زر «اتصال» بإطار فقط. تحتهما زرّان نصيّان: «اطلب فحص السيارة في ورشة» و«مراسلة».
3. على الجوال: شريط ثابت أسفل الشاشة فيه زرّا واتساب والاتصال.
4. الرقم يُجلب عند الضغط عبر `get_listing_contact` (P0-01)، ولا يكون موجوداً في HTML الصفحة.
5. JSON-LD في `CarDetailPage.tsx` يستخدم `listing.mileage` (غير موجود). غيّره إلى `km`.

### P1-11 الأيقونات والخطوط والفوتر
1. استبدل خط Material Symbols (يُحمَّل من Google Fonts في `index.html`) بأيقونات `lucide-react` الموجودة أصلاً في المشروع. ابحث عن كل `material-symbols-outlined` في الكود واستبدلها، ثم احذف رابط الخط. الهدف: لا تظهر أسماء الأيقونات ككلمات على الإنترنت البطيء، ويخف حجم التحميل.
2. `Footer.tsx`:
   - «© 2024» تُحسب تلقائياً.
   - أضف تسميات للأيقونات أو احذف ما لا وظيفة له.
   - أضف روابط فيسبوك وتلغرام وواتساب من `system_settings`.
3. `WorkshopsDirectoryPage.tsx`: «سجل ورشتك اليوم مجاناً» `href="#"` تصبح رابطاً إلى `/workshop-registration`.
4. روابط `href="#"` في `AdminDashboardPage.tsx` و`WorkshopDashboardPage.tsx` و`SubscriptionPlansPage.tsx`: اربط كلاً منها بمساره الصحيح، أو احذفه.
5. «AD SPACE» في `HomePage.tsx` و`WorkshopsDirectoryPage.tsx` تُستبدل بمكوّن `AdSlot` (P2-02). وحتى ذلك الحين: «أعلن هنا» مع رابط إلى `/advertise`.

### P1-12 محركات البحث: إصلاح المسارات المكسورة
**المشكلة:** الموقع يستخدم `/car/:id` و`/workshop/:id` و`/plans` و`/workshops`، لكن:
- Pages Function موجودة على `functions/listing/[id].ts`، أي أنها لا تعمل أبداً على صفحات السيارات الحقيقية، و`canonical` و`og:url` فيها يشيران إلى `/listing/<id>`، وهو مسار غير موجود.
- `gen-sitemap.mjs` يولّد روابط `/listing/<id>` و`/services/<id>` و`/services` و`/packages`، وكلها غير موجودة في الراوتر.

**المطلوب:**
1. انقل الـ Function إلى `functions/car/[id].ts` وصحّح `url` و`canonical` إلى `/car/<id>`. أنشئ مثلها `functions/workshop/[id].ts` لجدول `services` (JSON-LD من نوع `AutoRepair`).
2. أضف `public/_redirects` فيه: `/listing/:id /car/:id 301` و`/services/:id /workshop/:id 301` و`/packages /plans 301` و`/services /workshops 301`.
3. صحّح `gen-sitemap.mjs`: المسارات الثابتة `/`، `/browse`، `/workshops`، `/plans`، `/about`، `/contact`، `/terms`، `/privacy`، ثم `/car/<id>` و`/workshop/<id>` (وصفحات التأجير لاحقاً). الـ fetch يقرأ `status=eq.active` بحسب قيم `services.status` الفعلية.
4. `robots.txt`: امنع `/login` و`/post-ad` و`/edit-ad/` و`/dashboard` و`/wallet` و`/messages` و`/admin` و`/workshop-admin`.
5. `App.tsx` لا يحتوي مساراً للصفحات غير الموجودة، مع أن `NotFound.tsx` موجود. أضف `<Route path="*" element={<NotFound />} />`. وفي `CarDetailPage.tsx` و`WorkshopDetailsPage.tsx`، اعرض `NotFound` عند عدم وجود السجل.
6. في الـ Functions: إذا لم يوجد الإعلان، أرجع الـ shell بحالة HTTP 404.
7. صفحات `AboutCARNAPage.tsx` و`AboutPage.tsx` غير مستخدمة (المستخدم `AboutCARNAPageNew`). انقلها إلى `src/pages/_unused/` أو احذفها إن لم يستوردها أي ملف. وكذلك `src/data/mock.ts` إن لم يكن مستخدماً.

### P1-13 الـ PWA (موجود، يحتاج إكمال)
1. `vite.config.ts`: أضف أيقونات PNG بمقاسات 192 و512 و512 maskable في `public/icons/`، مولّدة من `public/logo.svg` على خلفية بيضاء (عبر `@vite-pwa/assets-generator` أو سكربت بـ `sharp`). أبقِ أيقونة SVG أيضاً. و`apple-touch-icon` في `index.html` يصبح PNG بمقاس 180.
2. `name`: «كارنا - سيارات وورشات سوريا»، `short_name`: «كارنا».
3. `runtimeCaching`: قاعدة الصور الحالية خاصة بـ `images.unsplash.com`. أضف قاعدة لنطاق صور R2 (قيمة `R2_PUBLIC_URL`): StaleWhileRevalidate، بحد 200 صورة و7 أيام.
4. تأكد أن `offline.html` يُعرض عند انقطاع الاتصال في التنقل، وأنه بالعربية.
   - **تسجيل الـ Service Worker يفشل حالياً على الموقع المنشور:** يظهر في console الخطأ «An unknown error occurred when fetching the script». اعرف السبب (مسار `sw.js`، أو ترويسات Cloudflare، أو `registerType`، أو قاعدة SPA fallback التي ترجع `index.html` بدل ملف الـ SW) وأصلحه. تحقق بعد النشر على رابط المعاينة أن `navigator.serviceWorker.controller` غير فارغ بعد إعادة التحميل.
5. `InstallPrompt.tsx`: يظهر من الزيارة الثانية فقط، ولا يعود قبل 30 يوماً بعد إغلاقه.

### P1-14 الصور
1. الـ Worker: حوّل الصور عند الرفع إلى WebP بأحجام 1200 و600 و300 إن كان ذلك ممكناً في Workers (Cloudflare Images أو مكتبة WASM). إن لم يكن، استخدم Cloudflare Image Resizing عبر روابط `/cdn-cgi/image/width=600,format=auto/...`، وعدّل `getOptimizedImageUrl` لتبني هذا الشكل بدل إضافة query params لا يفهمها R2.
2. `CarCard` وصفحة التفاصيل يستخدمان `srcset` و`width/height`.
3. صورة الـ Hero: نسختان، للجوال أقل من 120KB وللكمبيوتر أقل من 250KB، داخل `<picture>`.

### P1-15 تنظيف
1. أصلح كل أخطاء console في الصفحات العامة. الموجود حالياً على الموقع المنشور: طلبان يرجعان 404 في الرئيسية، وطلب الشعار `assets/carna logo-….svg` يُلغى (`ERR_ABORTED`). أعد تسمية ملف الشعار المصدر إلى اسم بلا مسافات (مثل `carna-logo.svg`) وحدّث كل استيراداته. وتأكد أن `https://carna.online/carna-logo.svg` (المذكور في JSON-LD الخاص بـ Organization) موجود فعلاً في `public/`، أو صحّح الرابط.
2. `index.html` يحتوي وسمين `<title>`. أبقِ واحداً فقط، واترك `react-helmet-async` يتحكم بالعنوان.
3. فعّل `strict` في `tsconfig.app.json` إن لم يكن مفعلاً، وأصلح الأخطاء الناتجة في الملفات التي لمستها على الأقل.
4. `npm run lint` يجب أن ينجح دون أخطاء.

### P1-16 تقسيم الكود (Code splitting)
**المشكلة:** كل الصفحات مستوردة مباشرة في `App.tsx`، فالموقع كله ملف JavaScript واحد حجمه نحو 616KB (`assets/index-*.js`). هذا يبطئ أول تحميل على الجوال والإنترنت البطيء، ويمنع تحقيق Lighthouse Performance ≥ 70.
**المطلوب:**
1. حوّل كل الصفحات في `App.tsx` إلى `React.lazy(() => import(...))` داخل `<Suspense>` واحد، مع fallback خفيف (هيكل الصفحة أو `SkeletonCard`). أبقِ `HomePage` فقط مستورداً مباشرة.
2. صفحات الإدارة ولوحات الورشة والمستخدم تكون في chunks منفصلة لا يحمّلها الزائر العادي.
3. في `vite.config.ts`: افصل `@supabase/supabase-js` و`react`/`react-dom`/`react-router-dom` في `manualChunks`.
4. **معيار القبول:** حجم الـ chunk الأولي (بعد gzip) أقل من 200KB، ومسجّل في `CHANGELOG-carna-v2.md` قبل وبعد.

---

## المرحلة 2: نظام الإعلانات والدخل

ابنِ على **المحفظة الموجودة** (`wallet_transactions` و`WalletPage.tsx` وتأكيد المشرف) بدل نظام دفع جديد.

### P2-01 البيانات
- أعد استخدام `ad_packages` و`featured_listings`، أو استبدلهما بجدول `promotions` إن كان ذلك أنظف (سجّل القرار): `id`, `user_id`, `type` (`bump` | `urgent` | `pinned` | `native` | `home_banner` | `targeted_banner` | `inspection_priority` | `seasonal_featured`), `listing_id`, `service_id`, `rental_office_id`, `creative_url`, `headline_ar`, `link_url`, `targeting jsonb` (governorates[], makes[], pages[]), `starts_at`, `ends_at`, `status` (`active` | `paused` | `ended` | `rejected` | `pending_review`), `price_usd`.
- `promotion_prices` (type, duration_days, price_usd) أو داخل `system_settings`. القيم الأولية: bump = 1$ مرة واحدة، urgent = 2$ لـ 7 أيام، pinned = 3$ لـ 7 أيام، home_banner = 100$ لـ 30 يوماً، targeted_banner = 30$ لـ 30 يوماً.
- `ad_events` (promotion_id, event: impression | click | call | whatsapp, page, governorate, created_at)، مع تجميع يومي في `ad_stats_daily` عبر دالة مجدولة (pg_cron إن توفر، وإلا view مجمّعة).
- أضف `bumped_at timestamptz` إلى `listings`، وغيّر الترتيب الافتراضي إلى `coalesce(bumped_at, created_at) desc`.

### P2-02 أماكن الإعلانات
مكوّن `src/components/AdSlot.tsx` يأخذ `placement`، ويجلب الإعلان عبر RPC `pick_promotion(placement, governorate, make)`:

| placement | المكان |
| --- | --- |
| `results_native` | داخل النتائج في الموضعين 3 و10: بطاقة عادية + شارة «ممول» |
| `home_banner` | مكان «AD SPACE» في الرئيسية |
| `car_detail_targeted` | تحت المواصفات في صفحة السيارة، يطابق الماركة أو المحافظة |
| `workshops_top` | أعلى صفحة الورشات |
| `inspection_flow` | الورشات صاحبة `inspection_priority` في محافظة السيارة أولاً |

- عند عدم وجود حملة مؤهلة: إعلان داخلي «أعلن هنا» يقود إلى `/advertise`.
- اختيار عشوائي متساوٍ بين الحملات المؤهلة.
- كلمة «ممول» ظاهرة دائماً على الإعلان المدفوع.
- `impression` عند ظهور 50% من الإعلان (IntersectionObserver)، مرة واحدة لكل صفحة.

### P2-03 الترويج من «إعلاناتي»
في `UserDashboard.tsx`، لكل إعلان زر «روّج إعلانك»: «رفع للأعلى» أو «شارة مستعجل» أو «تثبيت مميز». الشراء عبر `purchase_promotion` (P0-02). الشارة «مستعجل» الحالية تعتمد على tag «عاجل» في `listing_tags`، فاجعلها تعتمد على ترويج `urgent` نشط، وحوّل الإعلانات الحالية التي تحمل هذا الـ tag.

### P2-04 لوحة المعلن
صفحة `/dashboard/ads`: لكل حملة الحالة والمدة المتبقية والمشاهدات والنقرات والاتصالات والواتساب، ونسبة النقر، ورسم يومي لآخر 30 يوماً، وزر «تجديد».

### P2-05 المحفظة
1. `WalletPage.tsx`: طرق الدفع وتعليماتها وأرقامها تأتي من `system_settings.payment_methods` (لا رقم ثابت في الكود). الحد الأدنى للشحن من الإعدادات بالدولار (افتراضي 5$)، مع سطر «≈» بالليرة الجديدة إذا كان سعر الصرف مضبوطاً.
2. رفع صورة الإيصال اختياري (عبر Worker الرفع بـ `type=receipts`، والمسار خاص لا يُعرض علناً).
3. المشرف يؤكد أو يرفض من لوحة الإدارة عبر `approve_wallet_topup` و`reject_wallet_topup`، ويصل للمستخدم إشعار في جدول `notifications`.
4. العمليات المعلقة أكثر من 7 أيام تظهر للمشرف بلون تحذيري.

### P2-06 لوحة الإدارة
أضف إلى `AdminDashboardPage.tsx`:
- تبويب «الإعلانات المدفوعة»: مراجعة الحملات ذات المحتوى (البانرات) ورفضها.
- تبويب «الأسعار»: الباقات (`plans`) وأسعار الترويج.
- في الإعدادات: `new_syp_per_usd`، `payment_methods`، `admin_whatsapp`، `support_phone`، روابط التواصل.
- منح أو سحب التوثيق للورشات والمعارض والمكاتب، مع ملاحظة.
- إحصائيات: الإعلانات الجديدة يومياً، والإيراد المؤكد شهرياً بالدولار.

**تحقق:** أن `AdminRoute.tsx` يُستخدم لكل مسارات `/admin` (حالياً `App.tsx` يستخدم `ProtectedRoute` فقط لـ `/admin`)، وأن كل عمليات المشرف محمية أيضاً على مستوى قاعدة البيانات عبر `is_admin()`.

### P2-07 صفحة «أعلن معنا»
`/advertise`: شرح أنواع الإعلانات وأسعارها من قاعدة البيانات، ونموذج تواصل يُحفظ في جدول `ad_inquiries` ويظهر للمشرف، وزر واتساب إلى `admin_whatsapp`.

### P2-08 البحث المحفوظ
زر «أعلمني بالسيارات الجديدة» في `/browse` يحفظ الفلاتر في جدول `saved_searches`. عند نشر إعلان مطابق، يُنشأ إشعار في `notifications`، ويُرسل Web Push عبر `PushNotifier` و`src/lib/push.ts` الموجودين إن كانت المفاتيح مضبوطة. حد أقصى 3 إشعارات يومياً.

---

## المرحلة 3: قسم تأجير السيارات عبر المكاتب

### P3-01 البيانات
- `rental_offices`: `id`, `owner_user_id`, `name`, `slug` (فريد), `governorate`, `address`, `lat`, `lng`, `phone`, `whatsapp`, `working_hours jsonb`, `license_number`, `license_image_url`, `logo_url`, `description`, `verified boolean default false`, `status` (`pending` | `approved` | `suspended`), `created_at`.
- `rental_cars`: `id`, `office_id`, `make`, `model`, `year`, `body_type`, `transmission`, `fuel`, `seats`, `color`, `price_day`, `price_week`, `price_month`, `currency default 'USD'`, `with_driver_available`, `driver_price_day`, `without_driver_available`, `deposit_amount`, `daily_km_limit`, `extra_km_price`, `insurance_type` («شامل» | «ضد الغير» | «بدون»), `min_driver_age default 21`, `required_documents`, `is_active`. مع جدول صور `rental_car_images` بنفس نمط `listing_images`.
- `rental_office_services`: `office_id`, `service` (`airport_damascus` | `airport_aleppo` | `one_way_intercity` | `weddings` | `vans_trips`), `price_note`.
- `rental_requests`: `id`, `rental_car_id`, `customer_user_id` (nullable), `customer_name`, `customer_phone`, `is_expat`, `pickup_date`, `return_date`, `pickup_location`, `with_driver`, `notes`, `estimated_total`, `status` (`sent` | `confirmed` | `cancelled` | `completed`), `created_at`.
- `rental_reviews`: `office_id`, `request_id` (فريد), `rating` 1-5, `comment`. التقييم مسموح فقط على طلب `completed` لنفس الزبون.
- سياسات RLS: القراءة العامة للمكاتب المعتمدة وسياراتها النشطة. مالك المكتب يعدّل مكتبه وسياراته ويقرأ طلباته فقط.

### P3-02 الصفحات (lazy-loaded بنفس نمط P1-16)
1. في الترويسة بين «الورشات» و«حول كارنا»: «تأجير السيارات» → `/rent`.
2. `/rent`: عنوان «استأجر سيارتك من مكاتب موثوقة في سوريا»، بحث (المحافظة، تاريخ الاستلام، تاريخ التسليم، مع/بدون سائق)، النتائج (السعر اليومي بارز مع «/يوم»)، والفلاتر (الفئة، ناقل الحركة، المقاعد، السعر، الخدمات).
3. `/rent/car/:id`: الصور، الأسعار الثلاثة، التأمين، الكيلومترات، الوثائق المطلوبة، المكتب، ونموذج «طلب حجز».
4. `/rent/office/:slug`: صفحة المكتب، الأسطول، الخدمات، التقييمات، ورابط خرائط غوغل من الإحداثيات (بدون مفتاح API).
5. `/rent/expats`: «زيارتك لسوريا تبدأ بسيارة جاهزة»: المكاتب التي تقدم التوصيل من المطار، وشرح الحجز المسبق، والأسعار بالدولار.
6. `/rent/register`: تسجيل المكتب (يتطلب تسجيل الدخول) مع صورة الترخيص، ويدخل بحالة `pending`.
7. `/rent/dashboard`: لوحة المكتب: السيارات (إضافة، تعديل، إيقاف)، الخدمات، الطلبات وتغيير حالتها، والإحصائيات. حدود عدد السيارات من باقة المكتب (P1-05).
8. تبويب «مكاتب التأجير» في لوحة الإدارة للموافقة والتوثيق والإيقاف.

### P3-03 مسار الحجز (بدون دفع)
1. الحجز يتطلب تسجيل الدخول بالهاتف (Supabase Auth OTP الموجود)، لضمان رقم حقيقي.
2. الحساب التقديري على الخادم (RPC `estimate_rental`): يختار الأوفر بين اليومي والأسبوعي والشهري، ويضيف السائق إن طُلب. يظهر للزبون مع ملاحظة «السعر النهائي يؤكده المكتب».
3. يُحفظ الطلب، ثم يُفتح واتساب المكتب برسالة: «طلب حجز من كارنا #<id>: <السيارة>، من <تاريخ> إلى <تاريخ>، <مع/بدون> سائق، الاستلام: <المكان>. الاسم: <الاسم>، الهاتف: <الهاتف>». ويصل للمكتب إشعار في `notifications`.
4. تحت النموذج: «الدفع والتأمين يتم مباشرة مع المكتب. لا تحوّل أي مبلغ قبل تأكيد المكتب.»
5. عند تحويل الطلب إلى `completed`، يظهر للزبون في لوحته زر «قيّم المكتب».
6. كارنا لا تستلم ولا تحوّل أي مبلغ بين الزبون والمكتب.

### P3-04 التكامل
- placements جديدة: `rent_results_native` و`rent_home_banner`، ونوع `seasonal_featured` للمكاتب في `/rent` و`/rent/expats`.
- Pages Functions: `functions/rent/car/[id].ts` و`functions/rent/office/[slug].ts`، مع JSON-LD من نوع `AutoRental`، وإضافتها إلى sitemap.

---

## 4. الاختبار والتسليم

### الاختبارات
- أضف Vitest إن لم يكن موجوداً. اختبارات وحدة لـ: `formatPrice`، `formatKm`، `toCarCard`، حساب الإيجار التقديري، اختيار الحملة الإعلانية، صيغة الرقم السوري.
- **اختبارات أمان SQL** (ملف `supabase/tests/security.sql` يُشغّل محلياً): مستخدم عادي لا يستطيع تعديل `wallet_balance` أو `is_admin` في صفّه؛ لا يستطيع تأكيد عملية شحن؛ `purchase_plan` ترفض عند عدم كفاية الرصيد ولا تخصم مرتين عند الاستدعاء المتزامن.
- **اختبار الـ Worker:** رفع بدون توكن يُرفض بـ 401، وحذف مفتاح يخص مستخدماً آخر يُرفض بـ 403.
- **Playwright** (أضفه كـ devDependency) لأربعة مسارات:
  1. بحث من الرئيسية ← `/browse` بالفلاتر في الرابط ← فتح سيارة ← رابط واتساب صحيح.
  2. إضافة إعلان من 4 خطوات مع 3 صور (استخدم mock للـ Worker في الاختبار).
  3. شحن المحفظة ← تأكيد المشرف ← شراء «رفع للأعلى» ← الإعلان في أعلى النتائج.
  4. تسجيل مكتب ← موافقة المشرف ← إضافة سيارة ← طلب حجز.
- لقطات شاشة على 375px و1280px، في الوضعين الفاتح والليلي، لكل صفحة معدّلة، في `docs/screenshots/`.

### قائمة القبول
- [ ] مستخدم عادي لا يستطيع تعديل رصيده أو صلاحياته (اختبار SQL ناجح).
- [ ] الـ Worker يرفض الرفع والحذف بدون توكن صالح.
- [ ] لا `undefined` ولا `null` ولا `NaN` في أي صفحة.
- [ ] لا رمز $ بجانب مبلغ بالليرة، ولا مبالغ بالليرة القديمة.
- [ ] كل الفلاتر تؤثر فعلاً في النتائج، وتنعكس في الرابط.
- [ ] مصدر واحد للباقات، ولا أسعار مكتوبة في الكود.
- [ ] لا شارة توثيق أو فحص أو تقييم بدون بيانات حقيقية، ولا أرقام هواتف وهمية.
- [ ] `/car/<id>` يُرجع HTML فيه العنوان ووسوم OG الصحيحة (اختبر بـ `curl` على رابط المعاينة).
- [ ] sitemap لا يحتوي إلا مسارات موجودة، و`/listing/<id>` يحوّل بـ 301.
- [ ] المسار غير الموجود يعرض صفحة 404.
- [ ] الصفحات محمّلة بـ lazy loading، والـ chunk الأولي أقل من 200KB بعد gzip.
- [ ] الـ Service Worker يُسجَّل دون أخطاء، ولا أخطاء console في الصفحات العامة.
- [ ] `docs/price-migration-review.md` موجود، وكل إعلان مشبوه السعر عليه `price_needs_review = true`.
- [ ] Lighthouse على الجوال: Performance ≥ 70، Accessibility ≥ 90، SEO ≥ 90، والـ PWA قابل للتثبيت على أندرويد.
- [ ] `npm run build` و`npm run lint` والاختبارات كلها تنجح.

### التقرير النهائي `CHANGELOG-carna-v2.md`
1. جدول المهام (P0-01 حتى P3-04): منفذة / جزئياً / لم تُنفذ، مع السبب.
2. **ترتيب تطبيق الـ migrations على Supabase** وأوامرها، مع تحذير واضح بأن P0-01 وP0-02 يجب أن تُطبّق معاً مع نشر الواجهة الجديدة.
3. متغيرات البيئة الجديدة: للـ Worker (`SUPABASE_URL`, `SUPABASE_ANON_KEY`)، ولـ Pages Functions، وللواجهة.
4. الإعدادات التي يملؤها صاحب الموقع من لوحة الإدارة قبل الإطلاق: `new_syp_per_usd`، `payment_methods`، `admin_whatsapp`، `support_phone`، روابط التواصل.
5. «يجب تدوير المفاتيح» إن وُجدت أسرار في تاريخ git.
6. القرارات المتخذة (من `DECISIONS.md`).

الترتيب: **المرحلة 0، ثم 1، ثم 2، ثم 3** (الأخيرة بطلب صريح فقط)، **مرحلة واحدة في كل تشغيل** كما في «نطاق التشغيل». لا تبدأ مرحلة قبل أن تنجح قائمة القبول الخاصة بالمرحلة التي قبلها. في نهاية كل مرحلة ادفع الفرع `feature/carna-v2`، واذكر رابط المعاينة من Cloudflare إن ظهر، ثم توقّف.
