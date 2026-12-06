# 🧳 הטיולים שלי (גרסה 2.0)

אפליקציית טיולים מתקינה (PWA) בעברית ובממשק RTL מלא, הבנויה מקבצים סטטיים בלבד (Native ES Modules) ללא שלב בנייה וללא שרת.

## מה האפליקציה עושה
- ניהול טיולים המחולקים לחלקי טיול (Stops) עם בחירת חלק פעיל אוטומטית או ידנית.
- שעון כפול מתקתק (עיר הבית — ברירת מחדל ירושלים — ושעון היעד הפעיל) ותחזית מזג אוויר מ-Open-Meteo.
- גילוי אטרקציות, אוכל כשר ובתי חב"ד סביב החלק הפעיל או סביב מיקום המכשיר, עם פרטי Wikipedia וניווט במפות.
- לינה עם קישורי Booking.com, Airbnb ו-Google Hotels ומקומות מהמפה.
- יומן טיול עם תמונות ומצגת סיום, מסמכי טיול בקטגוריות, ייצוא עמוד שיתוף לצפייה בלבד, היסטוריית טיולים וסנכרון ענן אופציונלי מול Supabase.

## העלאה ל-GitHub Pages
1. העלה את כל קבצי התיקייה לשורש מאגר Public ב-GitHub (ענף `main`).
2. ב-GitHub היכנס ל-**Settings > Pages**, בחר **Deploy from a branch**, ענף `main` ותיקיית `/ (root)`.
3. האתר יהיה זמין תוך כדקה בכתובת `https://<username>.github.io/<repo>/`.

## הגדרת סנכרון ענן (אופציונלי)
פתח את `js/cloud.js` והחלף את `SUPABASE_CONFIG.url` ו-`SUPABASE_CONFIG.publishableKey` בערכים של פרויקט Supabase שלך (טבלה `app_state` עם עמודות `owner_token`, `data`, `updated_at`).

## שירותים חיצוניים ופרטיות
- Open-Meteo (גאוקודינג ומזג אוויר), Photon & Overpass API (OpenStreetMap), Wikipedia API, וקישורי Google Maps / Booking / Airbnb / Google Hotels.
- **פרטיות:** אין שרת מרכזי ואין מעקב; כל הנתונים נשמרים מקומית ב-IndexedDB וב-localStorage על המכשיר, ומסונכרנים לענן רק תחת קוד הסנכרון האישי של המשתמש.
