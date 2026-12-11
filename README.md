# KUNI.LOVERS — онлайн дэлгүүр + admin + QPay

Энэ төсөл нь KUNI.LOVERS-ийн цагаан/саарал загварыг хадгалсан, бодит ажилладаг
онлайн дэлгүүр юм. Та өөрөө компьютерээсээ бараа нэмж, захиалга, төлбөр,
ажилтны эрхийг удирдана. Хэрэглэгчид таны нэмсэн барааг шууд харна.

---

## 1. Юу ажилладаг вэ

| Хэсэг | Тайлбар |
| --- | --- |
| Нүүр хуудас | Барааны каталог, ангилал, хайлт, бүтээгдэхүүний цонх |
| Захиалга | Нэр, утас, өнгө, размер, тэмдэглэлтэй захиалга |
| QPay | Invoice үүсгэж QR харуулна, төлбөрийг автоматаар шалгана |
| Банк | IBAN данс (Худалдаа хөгжлийн банк), банкны апп/онлайн нээх товч, захиалгын дугаар хуулах |
| Admin | Бараа нэмэх/засах/устгах, зураг upload, үлдэгдэл, шошго |
| Admin | Захиалгын төлөв (хүлээгдэж → төлсөн → илгээсэн) |
| Admin | Имэйлээр admin урих, owner эрх шилжүүлэх, нууц үг солих |
| Admin | Банк, утас, хаяг, Instagram тохиргоо |

Бараа болон upload хийсэн зургууд нь өгөгдлийн санд хадгалагддаг тул
сервер дахин асч, шинэ deploy хийгдсэн ч алдагдахгүй.

---

## 1.1 Одоогийн байршуулалт (live)

| Зүйл | Утга |
| --- | --- |
| Сайт | https://kunilovers.duckdns.org |
| Admin | https://kunilovers.duckdns.org/admin |
| Сервер | Render (free, Singapore) — `kuni-lovers.onrender.com` |
| Өгөгдөл | Turso (Singapore) |
| Код | https://github.com/soul123445454/kuni-lovers |
| Домэйн | `kunilovers.duckdns.org` (үнэгүй) — дараа нь `kunilovers.mn` руу сольж болно |

Тэмдэглэл:
- Render-ийн GitHub webhook холбогдоогүй тул код push хийсний дараа deploy-г
  Render dashboard эсвэл API-аар **гараар** эхлүүлнэ.
- Free план 15 минут идэвхгүй бол унтардаг тул эхний нээлт 30–50 секунд байж болно.
- `.mn` домэйн авсны дараа `PUBLIC_BASE_URL`-ыг сольж, Render дээр custom domain
  нэмэхэд бусад тохиргоо өөрчлөгдөхгүй.

---

## 2. Локал ажиллуулах

Төслийн `.tools\node` дотор Node.js 24 байна (шаардлагагүй бол өөрийн
суулгасан Node 22+ ашиглаж болно).

```powershell
cd "C:\Users\aamka\OneDrive\Documents\Default Project\kuni-shop"

# 1) Орчны файл
copy .env.example .env
notepad .env          # JWT_SECRET, OWNER_EMAIL, OWNER_PASSWORD-оо солино

# 2) Санг суулгах (аль хэдийн суулгасан)
.tools\node\npm.cmd install

# 3) Ажиллуулах
.tools\node\node.exe server.js
```

Нээх хаяг:

- Дэлгүүр — http://localhost:3000
- Admin — http://localhost:3000/admin

Анх нэвтрэхэд `.env` дээрх `OWNER_EMAIL` / `OWNER_PASSWORD` ашиглана.
`OWNER_PASSWORD` өгөөгүй бол сервер лог дээр түр нууц үг хэвлэнэ.

> Локал туршилтад QPay, SMTP хоосон байж болно. Банкны захиалга ажиллана.

---

## 3. Render.com дээр үүлэнд байрлуулах

Сайт 24/7 ажиллаж, таны компьютер унтарсан ч хэрэглэгчид нээж чадна.

### 3.1 GitHub repo

1. https://github.com дээр бүртгэл үүсгэнэ.
2. Шинэ **private** repo үүсгэнэ (жишээ нь `kuni-lovers`).
3. Энэ хавтсыг тэр repo руу push хийнэ:

```powershell
# Git суулгаагүй бол (нэг удаа)
winget install --id Git.Git -e

cd "C:\Users\aamka\OneDrive\Documents\Default Project\kuni-shop"
git init
git add .
git commit -m "KUNI.LOVERS shop"
git branch -M main
git remote add origin https://github.com/<USERNAME>/kuni-lovers.git
git push -u origin main
```

### 3.2 Turso өгөгдлийн сан (үнэгүй)

Render-ийн үнэгүй үйлчилгээний диск тогтмол биш (deploy бүрт reset болно).
Тиймээс өгөгдлийг Turso үүлэн санд хадгална.

1. https://turso.tech → бүртгүүлнэ.
2. **Create database** → нэр `kuni-lovers`, region `sin` (Singapore).
3. Database → **Create token**.
4. Дараах 2 утгыг хуулж авна:
   - `TURSO_DATABASE_URL` → `libsql://kuni-lovers-xxxx.turso.io`
   - `TURSO_AUTH_TOKEN` → урт token

### 3.3 Render

1. https://render.com → **New +** → **Web Service**.
2. GitHub repo-гоо холбоно.
3. Тохиргоо:
   - Runtime: **Node**
   - Build Command: `npm ci`
   - Start Command: `npm start`
   - Plan: **Free**
   - Health Check Path: `/api/health`
4. **Environment** хэсэгт:

| Key | Утга |
| --- | --- |
| `NODE_ENV` | `production` |
| `JWT_SECRET` | урт санамсаргүй string |
| `OWNER_EMAIL` | таны имэйл |
| `OWNER_PASSWORD` | хүчтэй нууц үг |
| `PUBLIC_BASE_URL` | `https://kunilovers.mn` |
| `TURSO_DATABASE_URL` | Turso URL |
| `TURSO_AUTH_TOKEN` | Turso token |
| `QPAY_CLIENT_ID` | QPay-с авсан |
| `QPAY_CLIENT_SECRET` | QPay-с авсан |
| `QPAY_INVOICE_CODE` | QPay-с авсан |
| `SMTP_*` | заавал бус (имэйл урилга) |

5. **Create Web Service** → deploy дуусмагц сайт нээгдэнэ.
6. Нэг удаа `/admin` руу орж owner бүртгэлээр нэвтэрнэ.

> Анхны deploy дээр `[setup] seeded 96 products` гэж лог гарч, Instagram
> @kuni.lovers хуудсан дахь 96 бараа (зураг, үнэ, размертай) автоматаар орно.

### 3.4 Дараагийн deploy

`git push` хийхэд Render автоматаар шинэчилнэ. Өгөгдөл Turso дээр тул
бараа, захиалга хэвээр үлдэнэ.

### 3.5 `kunilovers.mn` домэйн холбох

Домэйн нь тусдаа бүртгэгдсэн байх ёстой (`.mn` домэйныг Монголын
домэйн бүртгэгчээр авна). Дараа нь:

1. Render → service → **Settings → Custom Domains** → `kunilovers.mn`
   болон `www.kunilovers.mn` нэмнэ.
2. Render өгсөн DNS бичлэгүүдийг домэйны удирдлагад оруулна:
   - үндсэн домэйн: **A** бичлэг → Render-ийн IP
   - `www`: **CNAME** → `<service>.onrender.com`
3. DNS тархаж дуусмагц Render автоматаар **HTTPS сертификат** үүсгэнэ.
4. Render → Environment → `PUBLIC_BASE_URL=https://kunilovers.mn` эсэхийг
   шалгана (QPay callback, урилгын линк үүнээс хамаарна).
5. Сайт `https://kunilovers.mn`, admin `https://kunilovers.mn/admin`
   хаягаар нээгдэнэ.

> Домэйн худалдаж аваагүй бол эхлээд Render-ийн үнэгүй
> `https://<service>.onrender.com` хаягаар ажиллуулаад, дараа нь домэйн
> холбож болно. `PUBLIC_BASE_URL`-ээ тухайн үедээ сольж тавина.

### 3.6 Google-д харагдуулах (SEO)

Сайт дээр бэлэн болсон:

- `/sitemap.xml` — нүүр + бүх барааны `/p/<id>` линк
- `/robots.txt` — admin, API-г индексжүүлэхгүй
- Бараа бүр өөрийн `Product` JSON-LD, og:title/зураг, canonical-тай
- Admin хуудсанд `noindex, nofollow` — зөвхөн шууд линкээр нээгдэнэ

Алхмууд:

1. Сайт `https://kunilovers.mn` дээр ажиллаж байх ёстой.
2. https://search.google.com/search-console → **Add property** →
   **URL prefix** → `https://kunilovers.mn` нэмнэ.
3. **HTML tag** аргыг сонгоод `content="..."` доторх токеныг хуулна.
4. Render → Environment → `GOOGLE_SITE_VERIFICATION=<токен>` нэмээд
   redeploy хийнэ.
5. Search Console дээр **Verify** дарна.
6. **Sitemaps** → `sitemap.xml` гэж оруулаад **Submit**.
7. **URL Inspection** → `https://kunilovers.mn/` → **Request indexing**.

Индексжихэд 1–7 хоног, шинэ бараа хэдхэн өдөрт нэмэгдэнэ. Хэрэв домэйн
ажиллахгүй байхад Google-д бүртгэх боломжгүй тул эхлээд Render + домэйн
тохируулна.

---

## 4. QPay тохируулах

1. https://developer.qpay.mn → merchant бүртгэл.
2. Merchant тохиргооноос:
   - `client_id`
   - `client_secret`
   - `invoice_code`
3. Эдгээрийг Render → Environment дээр харгалзан тавина.
4. `PUBLIC_BASE_URL` нь `https://`-ээр эхэлсэн байх ёстой (callback ажиллах).
5. Дахин deploy → Admin → Тохиргоо → **QPay: Тохируулсан** гэж харагдана.

Төлбөрийн урсгал:

1. Хэрэглэгч “QPay” сонгоно.
2. Сервер invoice үүсгэж QR + банкны апп линк буцаана.
3. Хэрэглэгч төлнө.
4. Сайт 4 секунд тутам шалгаж, төлбөр ормогц “Төлсөн” болно.
5. QPay callback мөн ажиллана (сервер тал).

QPay-гүй байсан ч банкны шилжүүлгээр захиалга авч болно.

---

## 5. Имэйл урилга (заавал бус)

Gmail ашиглах жишээ:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=tanii@gmail.com
SMTP_PASS=<Gmail App Password>
SMTP_FROM=KUNI.LOVERS <tanii@gmail.com>
```

SMTP байхгүй бол Admin → Хэрэглэгч → урилга үүсгэхэд линк гарч ирнэ.
Тэр линкийг хуулж ажилтанд өөрөө илгээнэ. Линк 7 хоног хүчинтэй.

---

## 6. Admin ашиглах

### Бараа нэмэх
Admin → **Бараа** → **+ Шинэ бараа**

- Нэр, үнэ заавал.
- Ангилал: Хувцас / Гутал / Гоёл.
- Зураг: “Зураг нэмэх” товчоор компьютерээсээ олон зураг сонгоно
  (4.5MB хүртэл). Эхний зураг каталогт гарна.
- Размер: `Цагаан: 36, 37, 38` мөрүүдээр, эсвэл `S, M, L`.
- “Дууссан” сонговол захиалгын товч хаагдана.
- Хадгалмагц хэрэглэгчид шууд харагдана.

### Захиалга
Admin → **Захиалга** → төлөв сонгоно: Хүлээгдэж / Төлсөн / Илгээсэн / Цуцалсан.
QPay төлбөр ормогц автоматаар “Төлсөн” болно.

### Эрх шилжүүлэх
Admin → **Хэрэглэгч** → имэйлээр урилга → тухайн хүн нууц үгээ үүсгэнэ.
Дараа нь **Бүртгэл** → Owner эрхийг шилжүүлнэ. Шилжүүлсний дараа
хоёр тал дахин нэвтэрнэ.

---

## 7. Бүтэц

```
kuni-shop/
  server.js            Express API + static
  lib/db.js            libsql (local file эсвэл Turso) + schema
  lib/auth.js          JWT cookie, bcrypt, invite
  lib/qpay.js          QPay v2 invoice/check
  lib/mailer.js        SMTP урилга
  public/index.html    Дэлгүүр
  public/admin.html    Admin panel
  public/images/       Бэлэн бүтээгдэхүүний зургууд
  seed-products.json   Анхны 9 бараа
  .env.example         Орчны хувьсагчид
  render.yaml          Render blueprint
```

---

## 8. Анхаарах

- `JWT_SECRET`, `OWNER_PASSWORD`-ыг заавал солино.
- Turso ашиглаагүй бол Render дээр өгөгдөл deploy бүрт шинээр эхэлнэ.
- Зургийг өгөгдлийн санд хадгалдаг тул 4.5MB-аас том зураг оруулахгүй.
- QPay-ийн бодит төлбөрийг зөвхөн QPay merchant эрхтэй дансаар туршина.
- Барааны үнэ, размер, үлдэгдлийг Instagram посттойгоо тогтмол тулгана.
