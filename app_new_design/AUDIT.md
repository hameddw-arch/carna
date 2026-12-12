# AUDIT — قاعدة البيانات الحية مقابل الكود (2026-12-12)

المصدر: كتالوج Supabase للمشروع `hofuxamyrdbtqzethagl`، قراءة فقط عبر Supabase MCP. لم يُعدَّل شيء في الإنتاج.
البنية الكاملة: [docs/live-schema.sql](docs/live-schema.sql).

> البيانات الحالية (16 إعلاناً، 3 مستخدمين، 6 ورش) تجريبية — الموقع تحت الإنشاء.

## 1. ثغرات حرجة (تُغلق في P0-01 / P0-02)

| # | الجدول | المشكلة | الأثر |
|---|--------|---------|-------|
| 1 | users | anon يملك INSERT/UPDATE، وثلاث سياسات قراءة `true` | أي زائر يقرأ أرقام هواتف كل المستخدمين ويُنشئ صفوفاً |
| 2 | users | سياسة UPDATE للمالك دون تقييد أعمدة | لو مُنح UPDATE لاحقاً: المستخدم يرفع `wallet_balance` أو `is_admin` لنفسه |
| 3 | listings | `listings_update_own` بـ `using (true)` و`listings_insert` بـ `check (true)` | (مخفّف حالياً لعدم وجود GRANT) — أي منح مستقبلي يفتح التعديل للجميع |
| 4 | listing_images / listing_tags | insert `check (true)` | نفس السابق |
| 5 | notifications | `anon all notifications` ALL true/true + GRANT لـ anon | أي زائر يقرأ ويعدّل ويُنشئ إشعارات أي مستخدم |
| 6 | otp_codes | سياسات قراءة/تحديث `true` + GRANT لـ anon (سياسة RESTRICTIVE تمنع anon، لكن authenticated يقرأ كل الرموز) | تسريب رموز التحقق. الجدول غير مستخدم (التطبيق يعتمد Supabase Auth OTP) |
| 7 | wallet_transactions | المستخدم يُدخل صفوفه مباشرة | تزوير معاملات (مخفّف بقيد type) |
| 8 | featured_listings | المالك يُدخل تمييزاً مجانياً لإعلانه | تمييز بلا دفع |
| 9 | services | INSERT/UPDATE لـ authenticated، INSERT لأي مستخدم بأي `verified`/`subscription_tier`/`status` | ورشة "موثّقة/ذهبية" بلا دفع |
| 10 | legal_agreements | insert `check (true)` | إدخال موافقات باسم غيرك |
| 11 | reviews | تحديث المالك دون تقييد الأعمدة | صاحب الورشة يعدّل نص/تقييم المراجعة لا الرد فقط |
| 12 | الكل | TRUNCATE لـ anon و authenticated على كل الجداول | PostgREST لا يعرض TRUNCATE، لكنه خطر كامن: أي دالة SECURITY INVOKER أو اتصال مباشر بهذه الأدوار يستطيع تفريغ الجداول |
| 13 | الدوال | كل الدوال SECURITY DEFINER بلا `search_path` وقابلة للتنفيذ من anon (بما فيها دوال trigger) | search_path hijacking |
| 14 | المحفظة | `approveTransaction` و`purchaseSubscription` تحسبان الرصيد في المتصفح | تلاعب كامل بالرصيد |

## 2. أشياء معطّلة حالياً (لا تعمل في الإنتاج)

- **لا GRANT إطلاقاً** على: chats, messages, reviews, service_images, admin_logs, system_settings, legal_agreements → المراسلة والمراجعات وقراءة الإعدادات وسجل الإدارة كلها تفشل بـ `permission denied`.
- governorates: authenticated بلا SELECT (anon يقرأ).
- `update_service_rating()` تكتب `services.reviews_count` وهو **عمود غير موجود** → أي إضافة مراجعة تفشل. كما أن trigger جدول workshop_reviews يحسب المتوسط من جدول reviews (جدولان للمراجعات).
- `wallet_transactions.type` مقيد بـ ('credit','debit') بينما `WalletPage` يُدخل `'pending'` → طلب الشحن يفشل دائماً.
- listings: الإنشاء/التعديل/الحذف من الواجهة يفشل (لا GRANT لـ authenticated).
- listings: عمودا `views` و`view_count` معاً؛ RPC يزيد `views` والواجهة تكتب `view_count`.

## 3. عدم تطابق الكود مع المخطط

| الكود | يفترض | الواقع |
|-------|-------|--------|
| `src/lib/auth.ts` (AuthUser) | email, email_notifications, sms_notifications, role | غير موجودة |
| `src/lib/queries/admin.ts` fetchAllUsers / toggleUserBan | email, is_banned | غير موجودة |
| `src/pages/AccountSettingsPage.tsx:134` | `role:'disabled'` | لا عمود role |
| `src/lib/queries/analytics.ts` | جداول search_events, page_view_events | غير موجودة |
| `src/lib/queries/users.ts` updateUserProfile(updates:any) | تحديث أي عمود | يجب حصره في name, avatar_url |
| `src/lib/chat.ts:87` | يقرأ phone لمستخدم آخر | أُزيل في P0-01 (يقرأ `public_profiles` بلا هاتف) |
| `src/lib/chat.ts` (كامل) | messages(listing_id, receiver_id, body) | الجدول الحي messages(chat_id, sender_id, content) + جدول chats — **المراسلة لا تعمل** حتى تُعاد كتابتها على مخطط chats/messages (خارج نطاق المرحلة 0) |

## 4. ملاحظات إضافية

- `ad_packages`: أسعار غير متسقة ومكررة (ids 1-6, 10-12) — تُعالج في P1-05 (جدول plans).
- `favorites.user_id` يشير إلى `auth.users` بينما بقية الجداول تشير إلى `public.users`.
- `.env.local` في `.gitignore` ولم يُرفع في تاريخ git (تم التحقق).
- `.github/workflows` في جذر المستودع لا تعمل على المجلد الفرعي `app_new_design` دون `working-directory`.
- يجب على المالك تفعيل **Leaked Password Protection** من لوحة Supabase (Auth → Settings).
