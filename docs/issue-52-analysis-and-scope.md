# Issue #52 – تحليل النطاق والتحقق من المشاكل

**Title:** Comprehensive Clean Code Refactoring: Logging, Error Handling, File Structure, and Code Duplication  
**Date:** 2026-01-30

---

## 1. حجم الملفات الكبيرة (Large File Verification)

| File | Lines | Notes |
|------|-------|--------|
| `src/webhook-server.ts` | **2,709** | أكبر ملف. يحتوي 5 دوال مُصدَّرة + دوال مساعدة + كتلة DEPRECATED مُعلَّقة (سطور 2358–2702). |
| `src/api/routes/webhook.routes.ts` | ~415 | يستورد الـ handlers من webhook-server فقط. |
| `src/api/routes/workspace-webhook.routes.ts` | ~680 | نفس الاستيراد من webhook-server. |

**الخلاصة:** أرقام الـ FINAL_SUMMARY متطابقة: `webhook-server.ts` بأكثر من 2,600 سطر ويمكن تقليصه بحذف الكتلة المُهمَلة وتقسيم الـ handlers لاحقاً.

---

## 2. Logger (النظام المركزي للتسجيل)

- **`src/utils/logger.ts`**: موجود ويعتمد على Winston؛ يكتب إلى `combined.log`, `error.log`, `access.log` ويُضيف Console في غير production.
- **الاستخدام الحالي للـ logger:**
  - `src/api/middleware/error-handler.middleware.ts`
  - `src/api/middleware/request-logger.middleware.ts`
  - `src/api/server.ts`
  - `src/api/routes/workspace-webhook.routes.ts` (يستخدم `logger`)
  - `src/services/task.service.ts`
  - `src/temporal/activities/task.activities.ts`
- **`src/webhook-server.ts` (سطور 26–60):**
  - Override لـ `console.log/info/warn/error` يكتب إلى `webhook.log` (via `createWriteStream`) ثم يستدعي `originalConsole`.
  - **التوصية:** دمج هذا السلوك مع الـ logger المركزي (مثلاً transport مخصّص لـ webhook أو نفس الـ logger مع تسمية سياق "webhook") وإزالة الـ override.

**ملاحظة:** `src/api/routes/webhook.routes.ts` لا يستورد الـ logger ويستخدم `console.error` فقط؛ يمكن توحيده مع الـ logger لاحقاً.

---

## 3. Error Handling و ApiError

- **`ApiError`:** معرّف في `src/api/middleware/error-handler.middleware.ts` (سطور 18–35) ويُصدَّر من هناك.
- **لا يوجد:** `src/utils/errors.ts` ولا مجلد `src/errors/`.
- **استخدام ApiError:**
  - `src/api/routes/project.routes.ts` (عدة `throw new ApiError(...)`)
  - `src/api/routes/auth.routes.ts`
  - `src/api/middleware/validation.middleware.ts`
- **الخلاصة:** الـ API layer فقط يستخدم `ApiError`؛ الـ services و temporal activities تستخدم `throw new Error(...)` أو معالجة أخطاء مخصصة. توحيد الأخطاء يتطلب إنشاء `src/utils/errors.ts` (أو `src/errors/`) ونقل/إعادة تصدير `ApiError` وربما إضافة فئات فرعية، ثم استبدال الاستخدامات في الـ services/activities تدريجياً.

---

## 4. Console.* في src/

| Metric | Value |
|--------|--------|
| إجمالي استدعاءات `console.(log|error|warn|info|debug)` | **1,442** |
| عدد الملفات | **73** |
| الملف الأكثر استخداماً | `src/webhook-server.ts` (**168**) |

التحقق مطابق للـ TODOs. استبدالها بالـ logger المركزي سيكون على مراحل (مثلاً بدءاً بـ webhook-server و webhook.routes ثم بقية الخدمات والـ activities).

---

## 5. Catch و Throw

| Pattern | Count | Files |
|---------|--------|--------|
| `catch (` | **444** | 87 |
| `throw ` | **317** | 75 |

(الفرق مع "~227 throw" في الـ TODO قد يكون بسبب احتساب/استثناء ملفات الاختبار أو نمط مختلف للـ regex.)  
معظم الـ catch لا تستخدم `ApiError`؛ توحيد معالجة الأخطاء سيتطلب مراجعة كل كتلة وتحديد ما إذا كان يجب إعادة رمي `ApiError` أو تسجيل ثم إعادة الرمي.

---

## 6. webhook-server.ts – البنية والكتلة المُهمَلة

- **الدوال المُصدَّرة (المستخدمة من المسارات):**
  1. `startAgentWorkflowForIssue`
  2. `handleMentionCommandFromIssueComment`
  3. `handleIssueComment`
  4. `handlePullRequest`
  5. `handlePRReview`

- **من يستورد من webhook-server:**
  - `src/api/routes/webhook.routes.ts` – الـ 5 دوال أعلاه.
  - `src/api/routes/workspace-webhook.routes.ts` – نفس الـ 5.
  - Tests: `webhook.routes.test.ts`, `webhook.integration.test.ts`, `system.integration.test.ts` (يستوردون الدوال أو يقلدونها).

- **الكتلة المُهمَلة (DEPRECATED):**
  - السطور **2356–2702** داخل تعليق كتلة `/* DEPRECATED ... DEPRECATED */`.
  - المحتوى: معالجات Express قديمة لـ `app.post('/github/event')` و `app.post('/event/github')` (منطق مكرر).
  - **التحقق:** المسارات الفعلية تعتمد على `webhook.routes.ts` و `workspace-webhook.routes.ts` فقط؛ لا يوجد استيراد أو استدعاء للـ `app` من هذا الملف في الكود النشط.
  - **التوصية:** حذف الكتلة 2358–2702 (من `/* DEPRECATED` حتى `DEPRECATED */`) آمن بعد التأكد من أن جميع الاختبارات والـ integration تعتمد على الـ routes الجديدة. ذلك يقلّل الملف بنحو 345 سطراً.

---

## 7. خريطة الاعتماد (مختصرة)

- **Logger:** يُستورد من 6 ملفات؛ webhook-server و webhook.routes لا يستخدمانه بعد.
- **ApiError:** معرّف في error-handler؛ مستخدم في project.routes، auth.routes، validation.middleware فقط.
- **Webhook handlers:** كل الاستخدامات تأتي من webhook.routes و workspace-webhook.routes؛ لا اعتماد على الكود المُعلَّق داخل webhook-server.

---

## 8. الخطوات المقترحة (للمهمة)

1. **Logger + webhook-server:** دمج الـ console override في webhook-server مع الـ logger المركزي، ثم استبدال استدعاءات `console.*` في webhook-server (واختيارياً webhook.routes) بالـ logger.
2. **Errors:** إنشاء `src/utils/errors.ts` (أو `src/errors/index.ts`) ونقل/إعادة تصدير `ApiError` من error-handler، مع الإبقاء على التوافق (re-export) حتى لا تنكسر الاستيرادات الحالية.
3. **Console في src/:** خطة تدريجية لاستبدال الـ console في بقية الملفات (حسب الأولوية: webhook، services، temporal، cli).
4. **Catch/throw:** توحيد النمط باستخدام ApiError (أو فئات فرعية) في الـ API وربما في طبقة الخدمات، مع الحفاظ على مراجعات صغيرة وقابلة للمراجعة.
5. **webhook-server.ts:** حذف كتلة DEPRECATED (2358–2702) ثم لاحقاً تقسيم الملف إلى وحدات أصغر (handlers حسب نوع الحدث، utils في مجلد منفصل).

---

## 9. كيفية الاختبار بعد التعديلات

- تشغيل البناء: `npm run build`
- تشغيل الاختبارات: `npm test`
- التحقق من أن مسارات الـ webhook تعمل (يدوياً أو عبر integration tests):  
  `src/api/__tests__/integration/webhook.integration.test.ts` واختبارات webhook.routes إن وُجدت.
