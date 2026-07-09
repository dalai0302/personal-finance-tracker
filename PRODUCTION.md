# Төгрөг — Production-д бэлтгэх төлөвлөгөө

## Шаардлагатай (Critical)

- [ ] **JSON DB → РЕАЛ БААЗ РҮҮ ШИЛЖИХ** — `readDB/writeDB` нь concurrent write-ийг тэсвэрлэхгүй, race condition үүсгэнэ. **SQLite** (хялбар шилжилт) эсвэл **PostgreSQL** (scalable) руу шилжүүлэх.
- [ ] **Auth rate limiting** — `/api/auth/login`, `/api/auth/register` нь brute-force халдлагад нээлттэй. `express-rate-limit` ашиглах.
- [ ] **HTTPS enforcement** — Бүх холбоо SSL/TLS-ээр шифрлэгдэх ёстой.
- [ ] **XSS / security headers** — `helmet` middleware, CSP headers.
- [ ] **Input validation** — Zod эсвэл Joi ашиглан сервер талд бүх оролтыг баталгаажуулах.
- [ ] **Email verification** — Хэрэглэгч бүртгүүлэхдээ и-мэйлээ баталгаажуулах.
- [ ] **Session token expiry** — Токен хугацаа дуусах механизм, refresh token.
- [ ] **Password policy** — bcrypt аль хэдийн хийгдсэн. Нууц үгийн төвөгтэй байдлын шаардлага нэмэх.

## Өндөр ач холбогдолтой (High)

- [ ] **Давтагдах гүйлгээ** (Reccuring transactions) — Цалин, түрээс, сарын зардлууд автоматаар үүсэх.
- [ ] **Дансны үлдэгдэл хянах** — Multiple account management with opening balance.
- [ ] **Цэвэр хөрөнгийн график** — Net worth tracking over time.
- [ ] **Гүйлгээний засвар** (PATCH/PUT) — Одоо зөвхөн устгаад дахин нэмэх боломжтой.
- [ ] **Data export** — CSV / Excel / PDF формат руу экспортлох.
- [ ] **Pagination** — Гүйлгээний тоо ихсэх тусам бүх датаг нэг дор татах боломжгүй.
- [ ] **Date range filtering** — Dashboard нь бүх датаг харуулж байна. Сараар шүүх шаардлагатай.
- [ ] **Нууц үг сэргээх** (forgot password).
- [ ] **Error monitoring** — Structured logging (pino/winston), Sentry integration.
- [ ] **CORS config** — Production-д зөвшөөрөгдсөн origin-уудыг тохируулах.
- [ ] **Туршилт (tests)** — Unit + integration tests (vitest аль хэдийн installed).

## Дунд зэрэг (Medium)

- [ ] **Олон валют** — MNT-аас гадна USD, EUR, CNY дэмжих.
- [ ] **Гүйлгээний tag** — Category-аас гадна шошгологч (tags/labels).
- [ ] **Төсвийн rollover** — Үлдэгдэл төсөв дараа сард шилжих.
- [ ] **Ангиллын custom rule editor** — Хэрэглэгч өөрөө categorize rule үүсгэх UI.
- [ ] **Bill/subscription reminder** — Төлбөрийн хугацааг сануулах.
- [ ] **Family/shared budget** — Өрх, хосын хамтарсан төсөв.
- [ ] **Expense splitting** — Нэг гүйлгээг хэд хэдэн ангилалд хуваах.
- [ ] **TypeScript strict mode** — `strict: true` tsconfig-д.
- [ ] **API documentation** — OpenAPI/Swagger.

## Бага ач холбогдолтой (Low)

- [ ] **Dark mode**
- [ ] **PWA / mobile install** — Service worker, manifest.
- [ ] **Receipt scanning** — Баримтын зураг хавсаргах.
- [ ] **Cash flow forecast** — Урьдчилсан мөнгөний урсгалын таамаглал.
- [ ] **Сартай сарын харьцуулалт** — "Энэ сард хооланд 15% илүү зарцуулсан".
- [ ] **Investment tracking** — Хөрөнгө оруулалтын портфель.
- [ ] **Публик REST API** — Webhook, programmatic access.
- [ ] **i18n** — Монгол хэлнээс гадна англи, хятад хэл.
