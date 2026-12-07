نشر الاستبانة على الإنترنت مجاناً (Render)
=========================================
1) سوّي حساب مجاني على github.com ثم New repository (اسمه مثلاً survey) واختر Public.
2) داخل المستودع: Add file ← Upload files، اسحب كل ملفات هذا المجلد (Dockerfile, package.json, server.js, survey.js, مجلد public) ثم Commit.
3) سوّي حساب مجاني على render.com (سجّل بحساب GitHub).
4) New + ← Web Service ← اختر المستودع ← Language: Docker ← Instance Type: Free.
5) من Environment Variables أضف:  ADMIN_PASSWORD = كلمة سر تختارها.
6) اضغط Deploy. بعد دقائق يعطيك رابطاً مثل https://survey-xxxx.onrender.com
   - هذا رابط المشاركين (حط QR له).
   - صفحة الإدارة: نفس الرابط + /admin  (اسم المستخدم أي شي، وكلمة السر اللي حطيتها).

تنبيهات مهمة بالخطة المجانية:
- السيرفر ينام بعد 15 دقيقة بلا استعمال؛ أول فتح يتأخر حوالي دقيقة. افتح الرابط قبل الورشة بنص ساعة.
- الإجابات ما تنحفظ دائماً: إذا السيرفر انعاد تشغيله أو انعمل Deploy جديد تضيع. لذلك اضغط «تصدير Excel» بنهاية الورشة مباشرة، وعدة مرات خلالها.

بعد انتهاء الورشة: صدّر Excel أولاً، ثم احذف الخدمة من Render (Settings ← Delete Web Service) حتى تُحذف كل البيانات.
