# منصة سحابية لإدارة الورش والمؤسسات

تطبيق ويب عربي (RTL) متكامل لإدارة دورة العمل في الورش والمؤسسات الصغيرة والمتوسطة: من استقبال الطلب وتوثيقه بالصور، إلى التسعير والاعتماد، ثم التنفيذ الميداني وتسجيل الخامات والمراحل، وانتهاءً بطلب الإغلاق واعتماده والدفعات والتقارير.

- **الواجهة:** Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS
- **الخلفية:** Supabase (Auth + Postgres + Storage + Row Level Security)
- **التصميم:** واجهة عربية RTL بطابع أسود داكن مع تفاصيل كريمية، وخط IBM Plex Sans Arabic محزوم محلياً (بدون طلبات لخدمات خطوط خارجية)
- **بدون أي بيانات ثابتة:** اسم المؤسسة وشعارها وبيانات التواصل وأنواع الأعمال كلها ديناميكية من قاعدة البيانات، ولا يوجد أي اسم ورشة أو شعار مضمّن في الكود

---

## 1) الأدوار والصلاحيات

الأدوار الأربعة ثابتة كتصنيف للمستخدمين (`sales` / `technician` / `supervisor` / `admin`) ولكل دور صفحة رئيسية، لكن **الصلاحيات ديناميكية بالكامل** تُخزَّن في قاعدة البيانات (جدولا `permissions` و`role_permissions`) ويمكن للإدارة منحها أو سحبها لأي دور — بما فيه دور الإدارة — من صفحة `/admin/permissions`. تُطبَّق التغييرات فوراً على الواجهة وواجهات الـ API دون تسجيل خروج، وتُسجَّل في سجل التدقيق.

| الدور | الصفحة الرئيسية | الصلاحيات الافتراضية (قابلة للتعديل) |
| --- | --- | --- |
| **مندوب** `sales` | `/sales` | إنشاء الطلبات (`jobs.create`)، عرض طلباته (`jobs.view_own`)، رفع صور الموقع (`photos.site`)، عرض المالية (`finance.view`)، عرض سجل التدقيق (`audit.view`) |
| **فني** `technician` | `/technician` | عرض الطلبات المُسندة إليه (`jobs.view_own`)، إدارة المراحل (`stages.manage`)، تسجيل الخامات (`materials.manage`)، رفع صور «قبل/بعد» (`photos.upload`)، طلب الإغلاق (`jobs.request_closure`)، عرض سجل التدقيق (`audit.view`) |
| **مشرف** `supervisor` | `/supervisor` | عرض جميع الطلبات (`jobs.view_all`)، اعتماد المقاسات والإسناد (`jobs.setup`)، اعتماد/رفض الإغلاق (`jobs.approve_closure`)، إدارة المراحل (`stages.manage`)، رفع صور التنفيذ (`photos.upload`)، عرض المالية (`finance.view`)، عرض سجل التدقيق (`audit.view`) |
| **إدارة** `admin` | `/admin` | جميع الصلاحيات الـ 21 افتراضياً (قابلة للسحب ما عدا `permissions.manage` التي تبقى مفعّلة دائماً) |

**كتالوج الصلاحيات (21 صلاحية):** الطلبات (إنشاء، عرض طلباتي، عرض الكل، تعديل البيانات، التسعير، الرفض، الإعداد والإسناد، طلب الإغلاق، اعتماد الإغلاق)، العمل الميداني (المراحل، الخامات، رفع صور قبل/بعد، رفع صور الموقع)، المالية (عرض المالية، تسجيل الدفعات)، الإدارة (أنواع الأعمال، الإعدادات، المستخدمون والأدوار، الصلاحيات، التقارير والهدر، سجل التدقيق).

الحماية مطبَّقة على ثلاث طبقات:

1. `middleware.ts` لتحديث جلسة Supabase وتوجيه `/` و`/login` إلى الصفحة الرئيسية للدور؛ لا يقيّد المسارات حسب الدور.
2. `requireProfile()` / `requirePermission()` / `requirePermissions()` في كل صفحة و Server Action، مع `hasPermission()` و`canEditFieldwork()` من `lib/permissions.ts` لإظهار العناصر وإخفائها وفق الصلاحيات الفعلية.
3. **RLS + Triggers + Grants** داخل PostgreSQL تعتمد كلها على `has_permission()` و`can_edit_fieldwork()` و`can_view_job()` المبنية على `role_permissions`، وهي الطبقة النهائية غير القابلة للتجاوز حتى عبر استدعاء الـ API مباشرة. مشغّل `protect_admin_permissions_manage` يمنع تعطيل أو حذف أو نقل الصف `(admin, permissions.manage)` حتى عبر `service_role`.

> **ملاحظة أمنية:** أنشئ حساب الإدارة الأول من لوحة Supabase (Authentication → Users → Add user) أو من `seed.sql`، ثم غيّر كلمة المرور. المستخدمون الجدد الذين يُنشَؤون من لوحة Supabase يُضافون تلقائياً بدور `sales` عبر المشغّل `handle_new_user`، ويستطيع المدير تغيير أدوارهم من `/admin/users`. يُنصح بتعطيل التسجيل الذاتي (Public Signup) من إعدادات Authentication في Supabase.

---

## 2) المتطلبات

- **Node.js 20.9 أو أحدث** (تم التطوير والبناء على Node 22)
- **npm** (أو pnpm / yarn)
- حساب **[Supabase](https://supabase.com)** ومشروع جديد (الخطة المجانية تكفي)
- **[Supabase CLI](https://supabase.com/docs/guides/cli)** لرفع ملفات الترحيل (أو يمكنك تنفيذ ملفات SQL يدوياً من SQL Editor)
- Docker **اختياري** فقط إذا أردت تشغيل Supabase محلياً عبر `supabase start`

---

## 3) الإعداد والتشغيل المحلي

### 3.1 تثبيت الحزم

```bash
npm install
```

### 3.2 متغيرات البيئة

انسخ ملف `.env.example` إلى `.env.local` ثم املأ القيم:

```bash
# Windows (PowerShell)
Copy-Item .env.example .env.local
# macOS / Linux
cp .env.example .env.local
```

| المتغير | إلزامي؟ | الوصف |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | نعم | عنوان المشروع: Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | نعم | المفتاح العام (anon / publishable key) — آمن للمتصفح مع RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | اختياري | مفتاح سري **للسيرفر فقط**؛ يُستخدم لإنشاء المستخدمين من `/admin/users`. بدونه يبقى تعديل أدوار المستخدمين الحاليين متاحاً، ويتعطّل إنشاء مستخدم جديد. **لا تضع قبله `NEXT_PUBLIC_` ولا ترفعه إلى Git.** |
| `NEXT_PUBLIC_SITE_URL` | اختياري | رابط الموقع المنشور (مثل `https://your-domain.com`) — متغير محجوز لاستخدامات مستقبلية ولا يلزم للتشغيل الحالي |

> بدون `NEXT_PUBLIC_SUPABASE_URL` و`NEXT_PUBLIC_SUPABASE_ANON_KEY` لا يفشل البناء؛ تعمل الصفحات وتظهر في `/login` شاشة إرشادات الإعداد بالعربية.

### 3.3 ربط مشروع Supabase ورفع قاعدة البيانات

من جذر المشروع (يتطلب Supabase CLI مسجلاً الدخول عبر `supabase login`):

```bash
# 1) ربط المجلد بمشروعك السحابي (استبدل <PROJECT_REF> بمعرّف المشروع من Project Settings → General)
supabase link --project-ref <PROJECT_REF>

# 2) رفع ملفات الترحيل إلى قاعدة البيانات السحابية (--remote لتوجيه الأمر للمشروع المرتبط)
supabase db push --remote
```

> في Supabase CLI الحديثة (3.x) يكون الهدف الافتراضي لـ `db push` هو القاعدة المحلية، لذا يلزم تمرير `--remote` (أو `SUPABASE_YES=1` مع `--yes` لتجاوز التأكيد في البيئات غير التفاعلية). يمكن تمرير التوكن وكلمة المرور عبر متغيري البيئة `SUPABASE_ACCESS_TOKEN` و`SUPABASE_DB_PASSWORD`.

سيطلب الأمر كلمة مرور قاعدة البيانات (Database Password) التي حددتها عند إنشاء المشروع. سيطبّق `supabase db push --remote` ملفات الترحيل بالترتيب:

| الملف | المحتوى |
| --- | --- |
| `supabase/migrations/20261226000001_schema.sql` | الجداول التسعة، الفهارس، تسلسل `job_code`، مشغلات `updated_at` والتدقيق |
| `supabase/migrations/20261226000002_rls.sql` | تفعيل RLS وسياسات الأدوار، دالة `request_job_closure`، مشغّل حماية حقول المشرف، حاويتا التخزين `job-photos` و`org-assets` وسياساتهما، والصلاحيات |
| `supabase/migrations/20261226000003_fix_audit_child_cascade_delete.sql` | إصلاح مشغّل التدقيق عند حذف طلب له سجلات تابعة (يمنع فشل المفتاح الأجنبي `audit_logs_job_id_fkey`) |
| `supabase/migrations/20261226000004_permissions_and_payments_schema.sql` | كتالوج الصلاحيات `permissions` وجدول `role_permissions` (21 صلاحية مع بياناتها الافتراضية) مع مشغّل حماية `(admin, permissions.manage)`، وأعمدة `payments.method` و`payments.receipt_path` وقيودها، وحاوية التخزين الخاصة `payment-receipts` (5 م.ب، JPG/PNG/WEBP) |
| `supabase/migrations/20261226000005_permission_functions_and_rls.sql` | دوال الصلاحيات (`has_permission`، `can_view_job`، `can_edit_fieldwork`، `can_upload_job_photo`)، وتحديث دوال حماية سير العمل والمشغّلات (`guard_job_insert`، `guard_job_update`، `request_job_closure`، `payments_guard`)، وإعادة إنشاء جميع سياسات RLS بما فيها سياسات `payment-receipts` |
| `supabase/migrations/20261226000006_fix_permission_helpers_and_protection.sql` | جعل `can_view_job` دالة `VOLATILE`، وتوسيع حماية الصف المحمي `(admin, permissions.manage)` لتشمل تغيير `role` أو `permission_key` |
| `supabase/migrations/20261226000007_fix_jobs_select_policy.sql` | تقييم سياسة قراءة `jobs` مباشرة على أعمدة الصف (`created_by` / `assigned_technician_id` + `has_permission`) لتوافق `INSERT ... RETURNING` عند إنشاء الطلب |

لأي تعديل مستقبلي على قاعدة البيانات أضف ملف ترحيل جديداً بترقيم أحدث ثم `supabase db push --remote`؛ لا تعدّل ترحيلاً طُبّق مسبقاً.

### 3.4 إنشاء المستخدمين التجريبيين الأربعة (اختياري للتجربة)

يحتوي `supabase/seed.sql` على **أربعة مستخدمين فقط** (مندوب، فني، مشرف، إدارة)، ولا ينشئ أي إعدادات مؤسسة أو أنواع أعمال — تبقى تلك فارغة لتُدخل من الواجهة.

- **الخيار أ (موصى به للسحابة — عبر SQL Editor):** افتح Supabase Dashboard → SQL Editor → New query، والصق محتوى `supabase/seed.sql` كاملاً ثم Run.
- **الخيار ب (عبر CLI أثناء الرفع):**
  ```bash
  supabase db push --remote --include-seed --yes
  ```
  (يشغّل `seed.sql` بعد الترحيلات؛ استخدمه فقط عند الحاجة للحسابات التجريبية.)
- **الخيار ج (محلياً):** `supabase db reset` يُعيد بناء قاعدة البيانات المحلية ويشغّل الترحيلات ثم `seed.sql` تلقائياً.

بيانات الدخول الموحدة (كلمة المرور لكل الحسابات الأربعة: `Workshop@12345`):

| الدور | البريد الإلكتروني | كلمة المرور |
| --- | --- | --- |
| مندوب | `sales@example.com` | `Workshop@12345` |
| فني | `technician@example.com` | `Workshop@12345` |
| مشرف | `supervisor@example.com` | `Workshop@12345` |
| إدارة | `admin@example.com` | `Workshop@12345` |

> ⚠️ هذه حسابات تجريبية فقط. **غيّر كلمات المرور فوراً** أو احذف الحسابات التجريبية قبل الإنتاج وأنشئ حساباتك الحقيقية من `/admin/users` أو من لوحة Supabase.

### 3.5 تشغيل المشروع

```bash
npm run dev
```

ثم افتح [http://localhost:3000](http://localhost:3000) — ستُحوَّل إلى `/login`.

### 3.6 أوامر مفيدة

| الأمر | الوظيفة |
| --- | --- |
| `npm run dev` | تشغيل خادم التطوير |
| `npm run build` | بناء نسخة الإنتاج (يفشل عند وجود أخطاء TypeScript أو ESLint) |
| `npm run start` | تشغيل نسخة الإنتاج بعد البناء |
| `npm run lint` | فحص ESLint |
| `npm run typecheck` | فحص TypeScript بدون إخراج |

---

## 4) تشغيل Supabase محلياً (اختياري — يتطلب Docker)

```bash
supabase start          # تشغيل حاويات Supabase المحلية
supabase db reset       # تطبيق الترحيلات + seed.sql على القاعدة المحلية
supabase status         # عرض عناوين API والمفاتيح المحلية
```

ثم ضع قيم `API URL` و`anon key` الظاهرة في `supabase status` داخل `.env.local`، وشغّل `npm run dev`. لإيقاف الحاويات: `supabase stop`.

---

## 5) خط سير العمل داخل التطبيق

1. **الإدارة — التهيئة:** من `/admin/settings` أدخل اسم المؤسسة، الهاتف، العنوان، الرقم الضريبي، وارفع الشعار (يُخزَّن في `org-assets`). من `/admin/work-types` أضف أنواع الأعمال التي تعمل بها المؤسسة. ومن `/admin/permissions` اضبط مصفوفة الصلاحيات × الأدوار (21 صلاحية × 4 أدوار): ضع علامة أمام كل صلاحية تريد منحها للدور ثم اضغط «حفظ الصلاحيات».
2. **المندوب:** ينشئ طلباً جديداً من `/jobs/new` (أو نموذج «طلب جديد» في `/sales`) ببيانات العميل، نوع العمل، المقاسات الأولية، الميزانية، تاريخ التسليم، الملاحظات، وصور الموقع حتى 8 صور (عند امتلاك صلاحية `photos.site`).
3. **الإدارة — التسعير:** يظهر الطلب في «طابور التسعير» (`/admin` أو `/admin/finance` أو `/admin/jobs`)؛ اعتماد عرض السعر يحوّل الحالة من `new` إلى `approved`، أو يمكن رفض العرض.
4. **المشرف:** يعتمد المقاسات النهائية ويسند الطلب إلى فني؛ عندها ينتقل الطلب إلى `in_workshop`.
5. **الفني:** من `/jobs/[id]` يدير المراحل، يسجّل صرف الخامات (الكمية التقديرية والكمية الفعلية وتكلفة الوحدة)، ويرفع صور «قبل» و«بعد». لا يستطيع طلب الإغلاق قبل وجود صور من النوعين.
6. **الفني — طلب الإغلاق:** زر «طلب الإغلاق» ينقل الطلب إلى `ready_install` عبر دالة قاعدة البيانات `request_job_closure`.
7. **المشرف:** يعتمد الإغلاق (`completed`) أو يرفضه مع ذكر السبب (`in_workshop` مع تسجيل السبب في سجل التدقيق).
8. **الإدارة — المالية:** تسجيل الدفعات (عربون/جزئي/نهائي) من `/admin/finance` أو `/admin/jobs` أو `/jobs/[id]` بصلاحية `finance.record_payment`، مع منع تجاوز المتبقي على السعر المعتمد.
9. **التقارير:** `/admin/reports` تقرير هدر قابل للطباعة (تجميع الخامات، الهدر، التوفير، والملخصات المالية والتشغيلية) مع فلترة بالفترة الزمنية.

### الدفعات وطرق السداد والإيصالات

- عند تسجيل دفعة (`RecordPaymentPanel` في `/jobs/[id]`) تُختار **طريقة الدفع**: كاش (`cash`) أو بطاقة/شبكة (`card`) أو تحويل بنكي (`transfer`).
- **صورة إثبات الإيصال إلزامية** لطريقتَي بطاقة/شبكة والتحويل البنكي، واختيارية للكاش؛ يمكن اختيارها من الجهاز أو **تصويرها مباشرة من الجوال** (`capture="environment"`).
- تُرفع صورة الإيصال إلى الحاوية الخاصة `payment-receipts` (JPG/PNG/WEBP، بحد أقصى 5 م.ب للصورة) ويُخزَّن مسارها في `payments.receipt_path`؛ تُعرض في بطاقة الطلب برابط موقّع مؤقتاً لمن يملك صلاحية `finance.view`.
- قيود قاعدة البيانات (`payments_method_check`، `payments_receipt_required_check`، `payments_receipt_path_check`) ومشغّل `payments_guard` يفرضون صحة الطريقة ووجود الإيصال للشبكة/التحويل وعدم تجاوز السعر المعتمد على مستوى القاعدة مباشرة، ويُسجَّل في التدقيق `method` و`has_receipt` لكل دفعة.

### بطاقة الطلب الرقمية والطباعة والمشاركة

- صفحة الطلب `/jobs/[id]` تعرض بطاقة رقمية كاملة: الحالة، العميل، النوع، المقاسات، التسعير، الدفعات، المراحل، الخامات، الصور الموقّعة مؤقتاً، وسجل التدقيق.
- **طباعة / PDF:** زرّا «عرض السعر PDF» و«أمر الشغل PDF» يفتحان مستند A4 منسقاً للطباعة (بشعار المؤسسة وبياناتها) في نافذة مستقلة مع فتح نافذة الطباعة تلقائياً، فيمكن حفظه PDF أو طباعته. أما تقرير الهدر في `/admin/reports` فيُطبع مباشرة من الصفحة عبر نمط `.report-print`.
- **مشاركة واتساب:** زر المشاركة يفتح واتساب (`wa.me`) على رقم جوال العميل برسالة جاهزة تحتوي ملخص الطلب: الرقم، الحالة، المقاسات، السعر المعتمد، المدفوع، المتبقي وتاريخ التسليم.

---

## 6) نموذج البيانات

| الجدول | الغرض |
| --- | --- |
| `organization_settings` | سجل واحد (`id = 1`) لاسم المؤسسة والشعار وبيانات التواصل والرقم الضريبي — يبقى فارغاً حتى تُدخله الإدارة |
| `work_types` | أنواع الأعمال (اسم + تفعيل/تعطيل) — ديناميكية بالكامل |
| `profiles` | ملفات المستخدمين مرتبطة بـ `auth.users` مع الدور (`sales` / `technician` / `supervisor` / `admin`) |
| `jobs` | الطلبات: البيانات الأساسية، المقاسات الأولية/النهائية، الميزانية، السعر المعتمد، الحالة، الفني المُسند، تاريخ التسليم |
| `job_stages` | مراحل التنفيذ لكل طلب (`pending` / `in_progress` / `done`) |
| `materials_usage` | صرف الخامات: الكمية التقديرية، الكمية الفعلية، الوحدة، تكلفة الوحدة |
| `job_photos` | صور الطلب (`site` / `before` / `after`) مع مسار التخزين |
| `payments` | الدفعات (`deposit` / `partial` / `final`) مع طريقة الدفع (`method`: `cash` / `card` / `transfer`) ومسار إيصال الدفع (`receipt_path`) |
| `permissions` | كتالوج الصلاحيات (21 صلاحية) مع التصنيف والترتيب والوصف |
| `role_permissions` | صلاحيات كل دور (`role` + `permission_key` + `allowed`) — مصدر الحقيقة لجميع الصلاحيات في الواجهة وRLS |
| `audit_logs` | سجل تدقيق غير قابل للتعديل من المستخدمين: يُكتب تلقائياً عبر مشغلات على الطلب والجداول التابعة له، وتُسجَّل إجراءات الإدارة العامة (بما فيها `role_permissions_updated`) بـ `job_id = null` |

### حالات الطلب

`new` (جديد) → `pricing` (قيد التسعير) → `approved` (معتمد) → `in_workshop` (قيد التنفيذ) → `ready_install` (جاهز للتسليم/بانتظار اعتماد الإغلاق) → `completed` (مكتمل)، مع حالة `rejected` (مرفوض).

### قواعد العمل المفروضة في قاعدة البيانات (Triggers & RPC)

- **`guard_job_insert` و`guard_job_update`:** يتحققان من الصلاحيات بدلاً من الأدوار الثابتة: الإنشاء يتطلب `jobs.create` مع `created_by = auth.uid()` وحالة `new` وسعر فارغ؛ التعديل يتطلب `jobs.edit`، وتغيير السعر يتطلب `jobs.price`، وتعيين الحالة/المقاسات النهائية/الفني يتطلب `jobs.setup`، ورفض السعر يتطلب `jobs.reject`، واعتماد/رفض الإغلاق يتطلب `jobs.approve_closure`. الانتقال إلى `in_workshop` يتطلب مقاسات نهائية وفنياً مُسنداً. الانتقال إلى `ready_install` أو `completed` يتطلب وجود صورة «قبل» وصورة «بعد» على الأقل.
- **`request_job_closure(p_job_id)`:** دالة RPC لطلب الإغلاق تتطلب صلاحية `jobs.request_closure` وأن يكون المستخدم الفني المُسند (أو يملك `jobs.view_all`)؛ تتحقق من وجود صورتي «قبل» و«بعد» ومن أن الحالة `in_workshop`، ثم تنقل الطلب إلى `ready_install`. الفني لا يملك صلاحية `UPDATE` مباشرة على جدول `jobs`.
- **صلاحيات الصور:** رفع صور `site` يتطلب `photos.site` (مع ربطها بالطلب/المنشئ)، ورفع صور `before`/`after` يتطلب `photos.upload` ضمن سياق `can_edit_fieldwork` (الطلب المُسند للفني وبحالة `in_workshop` أو `ready_install`)، وحذف صور الطلب من التخزين مرتبط بالصلاحيات نفسها.
- **التخزين:** الحاوية `job-photos` **خاصة** (روابط موقّعة مؤقتة للعرض)، والحاوية `org-assets` **عامة** لقراءة الشعار، والحاوية `payment-receipts` **خاصة** (5 م.ب للصورة، JPG/PNG/WEBP؛ قراءتها تتطلب `finance.view` وكتابتها تتطلب `finance.record_payment`).
- **الصلاحيات الديناميكية:** جداول `permissions` و`role_permissions` تُقرأ لكل المستخدمين المصادقين، ولا يمكن تعديلها إلا لمن يملك `permissions.manage` (سياسات RLS + Server Action)، والصف `(admin, permissions.manage)` محمي بمشغّل يمنع تعطيله أو حذفه أو نقله حتى عبر `service_role`.
- **الدفعات:** الكتابة (إدراج/تعديل/حذف) على `payments` تتطلب `finance.record_payment`، والقراءة تتطلب `finance.view` مع رؤية الطلب، و`payments_guard` يتحقق من السعر المعتمد/الطلب غير المرفوض/عدم التجاوز وطريقة الدفع ومسار الإيصال.

### منهجية حساب الهدر والتوفير

- `cost` في جدول `materials_usage` تعني **تكلفة الوحدة**.
- **الهدر** = `(actual_qty − estimated_qty) × cost` عندما تكون الكمية الفعلية أكبر من التقديرية.
- **التوفير** = `(estimated_qty − actual_qty) × cost` عندما تكون الكمية الفعلية أقل من التقديرية.
- تقرير الهدر في `/admin/reports` يُجمَّع حسب اسم الخامة والوحدة، ويمكن فلترته بفترة تاريخ تسجيل الخامة (`from` / `to`).
- **العملة:** تُعرض المبالغ بالريال السعودي (`ر.س`)؛ لتغييرها عدّل الثابت `CURRENCY_LABEL` في `lib/constants.ts`.

---

## 7) هيكل المشروع

```text
.
├─ app/
│  ├─ layout.tsx, globals.css, page.tsx
│  ├─ login/page.tsx                 # تسجيل الدخول + شاشة الإرشاد عند غياب المتغيرات
│  └─ (dashboard)/
│     ├─ layout.tsx                  # AppShell (شريط جانبي يمين + Drawer للجوال)
│     ├─ loading.tsx, dashboard/page.tsx
│     ├─ sales/page.tsx              # لوحة المندوب
│     ├─ technician/page.tsx         # لوحة الفني
│     ├─ supervisor/page.tsx         # لوحة المشرف
│     ├─ jobs/new/page.tsx           # صفحة طلب جديد (تتطلب jobs.create)
│     ├─ jobs/[id]/page.tsx          # بطاقة الطلب الرقمية الكاملة (دفعات/إيصالات/صلاحيات)
│     └─ admin/
│        ├─ page.tsx                 # النظرة العامة (مؤشرات + طابور التسعير + المستحقات)
│        ├─ jobs/page.tsx            # جميع الطلبات + إجراءات الإدارة والمشرف
│        ├─ finance/page.tsx         # التسعير + المستحقات + سجل الدفعات
│        ├─ permissions/page.tsx     # مصفوفة الصلاحيات × الأدوار (21 × 4)
│        ├─ reports/page.tsx         # تقرير الهدر القابل للطباعة
│        ├─ work-types/page.tsx      # إدارة أنواع الأعمال
│        ├─ users/page.tsx           # إدارة المستخدمين والأدوار
│        └─ settings/page.tsx        # إعدادات المؤسسة والشعار
├─ components/
│  ├─ admin/                         # مكوّنات الإدارة (جداول، نوافذ، نماذج، PermissionsManager)
│  ├─ auth/, shell/, sales/, supervisor/
│  ├─ jobs/                          # مكوّنات الطلب (مراحل، خامات، صور، إغلاق، تسعير، RecordPaymentPanel، طباعة)
│  └─ ui/                            # عناصر الواجهة المشتركة
├─ lib/
│  ├─ actions/                       # جميع Server Actions (auth, jobs, admin)
│  ├─ supabase/                      # عملاء المتصفح/السيرفر/الإدارة + الإعدادات
│  ├─ permissions.ts                 # كتالوج الصلاحيات ورسائل المنع وhasPermission/canEditFieldwork
│  ├─ finance.ts, format.ts, queries.ts, roles.ts, upload.ts (بحد أقصى 5 م.ب لإيصال الدفع), org.ts, auth.ts, errors.ts, types.ts, constants.ts
├─ supabase/
│  ├─ migrations/20261226000001_schema.sql
│  ├─ migrations/20261226000002_rls.sql
│  ├─ migrations/20261226000003_fix_audit_child_cascade_delete.sql
│  ├─ migrations/20261226000004_permissions_and_payments_schema.sql
│  ├─ migrations/20261226000005_permission_functions_and_rls.sql
│  ├─ migrations/20261226000006_fix_permission_helpers_and_protection.sql
│  ├─ migrations/20261226000007_fix_jobs_select_policy.sql
│  ├─ seed.sql                       # المستخدمون التجريبيون الأربعة فقط
│  └─ config.toml
├─ middleware.ts
├─ next.config.ts                    # bodySizeLimit = 32mb لرفع الصور عبر Server Actions
├─ tailwind.config.ts
├─ .env.example
└─ README.md
```

> جميع الطفرات (إنشاء/تعديل/رفع/حذف) تتم عبر Server Actions في `lib/actions/*` ثم تخضع لـ RLS؛ لا يوجد اتصال مباشر بقاعدة البيانات من المتصفح.

---

## 8) النشر

### Vercel (الموصى به)

1. ارفع المشروع إلى مستودع Git خاص.
2. في Vercel: **Add New → Project** ثم اختر المستودع.
3. أضف متغيرات البيئة: `NEXT_PUBLIC_SUPABASE_URL`، `NEXT_PUBLIC_SUPABASE_ANON_KEY`، واختيارياً `SUPABASE_SERVICE_ROLE_KEY` و`NEXT_PUBLIC_SITE_URL`.
4. اضبط `NEXT_PUBLIC_SITE_URL` على نطاق الإنتاج.
5. في Supabase → Authentication → URL Configuration أضف نطاق الإنتاج إلى **Site URL** و**Redirect URLs**.
6. انشر — أمر البناء الافتراضي `npm run build` (سيفشل تلقائياً عند أي خطأ TypeScript أو ESLint).

### أي منصة أخرى (Docker / VPS / Node)

```bash
npm ci
npm run build
npm run start   # المنفذ الافتراضي 3000، ويمكن تغييره عبر PORT
```

---

## 9) استكشاف الأخطاء

| المشكلة | الحل |
| --- | --- |
| `/login` تعرض شاشة «اربط المشروع بـ Supabase» | تأكد من وجود `.env.local` ومن صحة `NEXT_PUBLIC_SUPABASE_URL` و`NEXT_PUBLIC_SUPABASE_ANON_KEY`، ثم أعد تشغيل الخادم |
| زر إنشاء مستخدم معطّل / رسالة حماية | أضف `SUPABASE_SERVICE_ROLE_KEY` إلى `.env.local` وأعد التشغيل (اختياري، ولا يلزم لتعديل الأدوار) |
| فشل `supabase db push` | سجّل الدخول `supabase login`، وتأكد من `--project-ref`، ومن كلمة مرور القاعدة، وأن المشروع فارغ أو أن إصدارات الترحيل غير مطبقة مسبقاً. إن ظهر خطأ `ECONNREFUSED 127.0.0.1:54322` فالسبب نسيان `--remote` (الهدف الافتراضي في CLI 3.x هو القاعدة المحلية) |
| فشل تسجيل الدخول بالحسابات التجريبية | نفّذ `supabase/seed.sql` عبر SQL Editor بعد الترحيلات، وتأكد من تأكيد البريد (Seed يضبط `email_confirmed_at`) |
| رفع صورة يفشل | الحد لكل صورة طلب 10 م.ب، ولإيصال الدفع 5 م.ب، وللشعار 3 م.ب، والصيغ المسموحة JPG/PNG/WEBP فقط |
| رفض حفظ دفعة بطاقة/شبكة أو تحويل بدون إيصال | أرفق صورة إثبات الإيصال (أو التقطها بالجوال) — الإيصال إلزامي لغير الكاش واختياري للكاش |
| عدم ظهور صفحة/زر متوقع لمستخدم | الصلاحيات ديناميكية؛ راجع `/admin/permissions` وامنح الدور الصلاحية المطلوبة ثم احفظ (تُطبَّق فوراً) |
| تعذّر إلغاء صلاحية «إدارة الصلاحيات» عن دور الإدارة | مقصود: الصف `(admin, permissions.manage)` محمي على مستوى قاعدة البيانات لمنع إغلاق النظام على نفسه |
| «تعذر تحديث المرحلة / الخامة» للفني | التعديل الميداني متاح فقط للطلب المُسند للفني وبحالة `in_workshop` أو `ready_install` |
| «يجب رفع صورة قبل وبعد» | ارفع صورة واحدة على الأقل من نوع «قبل» وأخرى من نوع «بعد» قبل طلب الإغلاق |
| روابط الصور لا تظهر بعد فترة | روابط `job-photos` موقّعة لمدة ساعتين؛ أعد تحميل الصفحة لتجديدها |

---

## 10) ملاحظات أمان مهمة قبل الإنتاج

- غيّر كلمات مرور الحسابات التجريبية أو احذفها، واستخدم كلمات مرور قوية.
- عطّل التسجيل الذاتي (Public Signup) في Supabase → Authentication → Sign In / Providers.
- لا تشارك `SUPABASE_SERVICE_ROLE_KEY` ولا ترفعه إلى Git؛ `.env.local` مستثنى في `.gitignore`.
- راجع سياسات RLS بعد أي إضافة جداول جديدة، وأبقِ جميع الجداول الجديدة تحت RLS إلزامياً.
- يُنصح بتفعيل نسخ الاحتياط اليومي (Point-in-time / Daily backups) من إعدادات مشروع Supabase.
- الحاوية `org-assets` عامة بطبيعتها (لعرض الشعار بدون مصادقة)؛ لا ترفع إليها أي ملفات حساسة.
- الحاوية `payment-receipts` خاصة وتحتوي إيصالات العملاء؛ لا تجعلها عامة، والوصول إليها عبر روابط موقّعة مؤقتة فقط.
- صلاحية `permissions.manage` محمية على مستوى قاعدة البيانات (لا يمكن تعطيلها أو حذفها أو نقلها عن دور الإدارة)؛ راجع صلاحيات الأدوار دورياً من `/admin/permissions`.
