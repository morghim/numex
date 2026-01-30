# Issue #52 – تحليل النطاق والتحقق من المشاكل

**Title:** Comprehensive Clean Code Refactoring: Logging, Error Handling, File Structure, and Code Duplication  
**Date:** 2026-01-30

---

## 1. حجم الملفات الكبيرة (Large File Verification)

| File | Lines | Notes |
|------|-------|--------|
| `src/webhook-server.ts` | **2,328** | أكبر ملف. كتلة DEPRECATED مُزالة. يحتوي 5 دوال مُصدَّرة + دوال مساعدة. |
| `src/temporal/workflows/agent-coordination.workflow.ts` | 1,024 | |
| `src/cli/commands/agent.commands.ts` | 877 | |
| `src/services/cursor-agent.service.ts` | 843 | |
| `src/cli/commands/task.commands.ts` | 794 | |
| `src/temporal/activities/github.activities.ts` | 762 | |
| `src/api/routes/workspace-webhook.routes.ts` | 677 | |
| `src/api/routes/webhook.routes.ts` | ~419 | يستورد الـ handlers من webhook-server فقط. |

**الخلاصة:** `webhook-server.ts` لا يزال الأكبر (2,328 سطر). يمكن تقليصه لاحقاً بتقسيم الـ handlers حسب نوع الحدث.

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
- **`src/webhook-server.ts`:**
  - يستخدم `webhookLogger` من `src/utils/logger.js` و `patchConsoleForWebhook()` عند التشغيل؛ كل مخرجات الـ console تذهب إلى `webhook.log`. لا يوجد override يدوي لـ console في الملف.

**ملاحظة:** `src/api/routes/webhook.routes.ts` لا يستورد الـ logger ويستخدم `console.error` فقط؛ يمكن توحيده مع الـ logger لاحقاً.

---

## 3. Error Handling و ApiError

- **`ApiError`:** معرّف في `src/utils/errors.ts` ويُصدَّر أيضاً من `src/api/middleware/error-handler.middleware.ts`.
- **موجود:** `src/utils/errors.ts` (ApiError، toApiError، isApiError، ApiErrorResponse).
- **استخدام ApiError:**
  - `src/api/routes/project.routes.ts` (عدة `throw new ApiError(...)`)
  - `src/api/routes/auth.routes.ts`
  - `src/api/middleware/validation.middleware.ts`
- **الخلاصة:** الـ API layer فقط يستخدم `ApiError`؛ الـ services و temporal activities تستخدم `throw new Error(...)` أو معالجة أخطاء مخصصة. توحيد الأخطاء يتطلب إنشاء `src/utils/errors.ts` (أو `src/errors/`) ونقل/إعادة تصدير `ApiError` وربما إضافة فئات فرعية، ثم استبدال الاستخدامات في الـ services/activities تدريجياً.

---

## 4. Console.* في src/

| Metric | Value |
|--------|--------|
| استدعاءات `console.*` المتبقية (حرفية) | **22** في **3 ملفات** |
| المواقع | `src/cli/utils/output.ts` (13)، `src/utils/logger.ts` (patch فقط)، `src/services/pr-reviewer.ts` (تعليق) |

معظم الكود يستخدم بالفعل `logger` أو `webhookLogger`. المتبقي في `output.ts` مخصّص لمخرجات الـ CLI للمستخدم (جداول، JSON، رسائل نجاح) ويمكن تركه أو تحويله لاحقاً.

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

- **الكتلة المُهمَلة (DEPRECATED):** تم حذفها. الملف الحالي 2,328 سطراً ولا يحتوي على كتلة DEPRECATED.

---

## 7. خريطة الاعتماد (مختصرة)

- **Logger:** يُستورد من 6 ملفات؛ webhook-server و webhook.routes لا يستخدمانه بعد.
- **ApiError:** معرّف في error-handler؛ مستخدم في project.routes، auth.routes، validation.middleware فقط.
- **Webhook handlers:** كل الاستخدامات تأتي من webhook.routes و workspace-webhook.routes؛ لا اعتماد على الكود المُعلَّق داخل webhook-server.

---

## 8. الخطوات المقترحة (للمهمة)

1. **Logger + webhook-server:** منجز — webhook-server يستخدم webhookLogger و patchConsoleForWebhook.
2. **Errors:** منجز — `src/utils/errors.ts` موجود؛ طبقة الـ API مُوحَّدة (انظر CATCH_THROW_NORMALIZATION.md).
3. **Console في src/:** المتبقي في `src/cli/utils/output.ts` فقط (CLI stdout)؛ اختياري تركه أو تحويله.
4. **Catch/throw:** توحيد تدريجي في الخدمات والـ activities (خارج نطاق الـ API المُوحَّد).
5. **webhook-server.ts:** كتلة DEPRECATED مُحذوفة. اختياري: تقسيم الملف إلى handlers حسب نوع الحدث.

---

## 9. كيفية الاختبار بعد التعديلات

- تشغيل البناء: `npm run build`
- تشغيل الاختبارات: `npm test`
- التحقق من أن مسارات الـ webhook تعمل (يدوياً أو عبر integration tests):  
  `src/api/__tests__/integration/webhook.integration.test.ts` واختبارات webhook.routes إن وُجدت.
