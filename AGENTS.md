# CYR3S — контекст и правила разработки

## Внимание AI / соавтору: Credits и скрытая заметка о лицензии (`2026-12-15`)

- Публичная страница перенесена с `/model-sources.html` на `/credits` (`public/credits.html`, редирект 301 со старого адреса в `nginx.conf` и `vercel.json`).
- Из публичного блока **Instagram particle hologram** на `public/credits.html` **удалена** черновая строка: *"A complete upstream license has not been recorded in the project; usage terms still need confirmation."* — чтобы внутренние TODO не светились на живом сайте.
- **Важно:** сам вопрос лицензии `cortiz2894/hologram-particles` ещё **НЕ решён** (см. `docs/credits.md` и HTML-комментарий внутри `public/credits.html`). Перед финальным релизом обязательно проверить и зафиксировать оригинальные условия лицензии (синхронизировано также в `cyr3s-teaser`).

## Merge admin-panel и контактная форма — 2026-11-15

- В main объединена feature/admin-panel (160713b; локальная ссылка origin/admin-panel из-за конфликта старого origin/feature). Разрешены конфликты API, Vite и API_CONTRACT с сохранением ContactWithGlobe, Tailwind/alias, строгой валидации, Company и ответа 503 при ошибке сохранения.
- Contact и Incoming Leads используют одно leads.json / LEADS_DATA_DIR. Company показана в списке и drawer, участвует в поиске; старые записи без статуса считаются new. Уникальные ticket ID, очередь изменений и запись через временный файл предотвращают потерю параллельных заявок/статусов. dotenv загружается до модулей auth/storage. Прямые маршруты studio-panel-2026 работают в Vite dev/preview; production использует Nginx из ветки.
- Backend API suite: 18 passed, 1 skipped (заголовки Nginx требуют TEST_URL). Проверены реальные HTTP-вызовы клиентов формы/админки, Company, legacy leads, одновременная отправка, read/archive/delete, запись на диск и отказ сохранения без ложного успеха. Тесты используют временные данные и пустые Telegram credentials. typecheck, validate-contact-api, production build обеих страниц и HTTP-проверка прямых маршрутов проходят. Прежние use-client/large-chunk warnings сохранены. Визуальная браузерная проверка недоступна: тайм-аут service_info. Docker/Nginx и реальная доставка Telegram не проверялись. Notices production-зависимостей пересобраны.
- Админка: /studio-panel-2026.html, Incoming Leads: /studio-panel-2026/messages. Локальные defaults ветки admin@cyr3s.com / admin; собственные ADMIN_EMAIL/ADMIN_PASSWORD (или ADMIN_PASSWORD_HASH), JWT_SECRET задаются в server/.env, для Docker Compose — в корневом .env/окружении. Подробности README и docs/API_CONTRACT.md. Push/публикация не выполнялись.


## Единая страница Credits — 2026-11-15

- В HUD и footer контактной формы добавлено `© 2026 CYR3S · Credits`, открывающее самостоятельную `/model-sources.html`. Чёрная адаптивная страница перечисляет авторов M81, планеты с поясом, Game Piggs, глобуса, Paper Shaders, эффектов cortiz2894 и шрифтов. Сохранены источники, изменения и оригинальные notices.
- `tools/generate-third-party-notices.mjs` собирает copyright/license/NOTICE установленных production-зависимостей frontend/backend в public/licenses. Запускать после обновления зависимостей. Недостающие авторы/лицензии планет и неполные условия скачанных эффектов явно отмечены; атрибуция не заменяет разрешения. Подробнее docs/credits.md. Публикация/push не выполнялись.

## Убрана смена контактной формы после открытия — 2026-11-15

- Причина двух разных экранов: native fallback показывался сразу, React/layout/globe загружались лениво и заменяли его спустя несколько секунд. Теперь visual chunk предварительно монтируется во время загрузки сцены; если к клику ещё не готов, open ждёт завершения перед showModal (aria-busy на кнопке, повторные клики блокируются). При готовом дизайне открытие по-прежнему синхронное. Ошибка загрузки оставляет рабочий fallback. Ссылка Model sources из footer удалена по запросу пользователя; страница источников и лицензии сохранены отдельно.

## Glitch-hover голографических панелей — 2026-11-15

- ASTEROID и EXPLORE получили те же jolt/red/blue keyframes, что логотип и CONTACT US. Анимируется текст, чтобы не перезаписывать camera-projected transform панелей/лидеров. Номер в декоративных слоях обновляется вместе с заголовком для всех трёх астероидов; доступные имена сохранены. Панель имени принимает hover без cursor:pointer, EXPLORE поддерживает keyboard focus. Reduced motion отключает glitch.

## Mercury вместо Arnessk в интро — 2026-11-15

- По скриншоту пользователя определена Arnessk и заменена на Planet_01_Mercury.blend. Mercury занимает прежний слот z245 с теми же desktop/mobile координатами и радиусом 5; остальные планеты и маршрут сохранены.
- tools/blender/export_mercury.py экспортирует единственный меш отдельным background Blender с disable-autoexec, без сохранения исходника. Сохранены авторские UV, Principled material и packed color 2048×1024. public/models/intro/planet_mercury.glb: 3968 triangles, 1 material, 966356 bytes. Загрузка и disposal используют существующий путь FlightScenery.
- validate-intro-planets, validate-intro-assets, validate-space-intro и production build проходят (прежние use-client/large-chunk warnings). В браузере осмотрена фаза 4 s: Mercury на месте Arnessk, ошибок console нет. Скриншот: .migration-backups/mercury-replacement/mercury-preview.jpg. Мобильный браузер отдельно не проверялся; clearance desktop/mobile проверен валидатором. Push/публикация не выполнялись.

## Glitch-hover CONTACT US — 2026-11-15

- CONTACT US использует те же arrival-brand-jolt/arrival-glitch-red/arrival-glitch-blue keyframes, что и логотип: лёгкое смещение и цветные срезы при hover/focus-visible. Слои декоративные, доступное имя задано на кнопке. Reduced motion отключает анимации. Подчёркивание и текстовая кнопка сохранены.

## CONTACT US текстом и медленный drawer — 2026-11-15

- По запросу пользователя в шапке CONTACT US отображается подчёркнутым текстом без рамки, заливки и стрелки. Пункт 3D CREDITS убран из шапки; атрибуция моделей сохранена на /model-sources.html, ссылка в footer формы. Выезд и закрытие полноэкранной формы замедлены с .7 до 1.1 s; reduced motion сохранён.

## Tatooine первым, новые планеты вместо заглушек — 2026-11-15

- Во вступлении Tatooine перенесён в начало (z330); далее Arnessk (245), Commerce (145), Ice Planet Blink (90), прежняя планета с поясом (50). Удалены процедурные планеты-пустышки. Все три новых blend из assets/downloads/planets экспортированы отдельным background Blender без autoexec и без сохранения исходников. Старые циклические материалы заменены PBR из авторских packed color/height maps; UV пересозданы сферически, карты рельефа переведены в tangent normals. Слои облаков/старой атмосферы не экспортированы.
- Каждый новый GLB: 3968 треугольников, 1 материал, встроенные color/normal, цвет 2K и normal 1K. Размеры: Blink 1759732, Arnessk 2250332, Commerce 2055160 bytes. Скрипт tools/blender/export_more_planets.py; исходные blend не изменены. INTRO_PLANET_PLACEMENTS задаёт desktop/mobile положения с resize; ресурсы участвуют в прежних LoadingManager/disposal.
- validate-intro-planets проверяет порядок, реальные GLB/embedded maps/UV/бюджеты и clearance новых планет (минимум desktop 13.12, mobile 2.95 units); intro-assets/space-intro проходят. В браузере просмотрены фазы 1/4/5.5 s на desktop и 1/5.5 s на 390×844; Tatooine первый, новые поверхности читаются, console errors отсутствуют. Лицензии новых загруженных исходников не приложены; публикация/push не выполнялись.

## Tatooine в загрузочном пролёте — 2026-11-15

- Добавлен assets/downloads/Tatooine.blend: отдельный background Blender без autoexec экспортирует только Sphere, без камеры/света/фона. Процедурный цвет запечён в 1024px, сохранены UV, один PBR material, 8000 triangles, встроенная текстура; GLB public/models/intro/tatooine.glb 319380 bytes. Исходный blend не сохранялся. Скрипт tools/blender/export_tatooine.py.
- FlightScenery загружает Tatooine через существующий LoadingManager, размещает отдельной песочной планетой на участке интро; учтён resize мобильного положения. Общий cleanup освобождает модель/материал/текстуру, маршрут не менялся. Осмотрен desktop на фазе 5.5 s; валидаторы intro-assets/space-intro проходят. Текстура проверена визуально, GLB содержит 1 mesh/1 material/1 embedded image. Лицензия/автор загруженного файла не указаны; новая публикация не выполнялась.

## Чёрная контактная форма — 2026-11-15

- По запросу пользователя полноэкранная контактная панель снова использует чёрные и нейтрально-серые поверхности; текст светлый, рамки полей усилены. Выезд справа, форма и глобус сохранены.

## Контактная форма: полноэкранная синяя панель — 2026-11-15

- По запросу пользователя ContactPanel занимает весь viewport, выезжает справа налево за .7 s с easing cubic-bezier(.76,0,.24,1) из efem-studio/ProjectsDrawer. Крестик/Escape закрывают панель с обратной анимацией; native dialog удерживает фокус до конца закрытия. Reduced motion выключает перемещение. Отмена закрытия при повторном open и destroy очищают Web Animation.
- Удалены rose Contact badge и CYR3S / CONTACT в header. Фон/карточка/поля/кнопка/глобус/focus используют тёмно-синие и голубые цвета основного сайта. Внешний радиус 0, карточка 6 px, поля/кнопка/крестик 4 px. Высота и ширина 100% без внешних отступов, содержимое адаптивно заполняет пространство. Отправка и draft сохранены.

## Контактная форма ContactWithGlobe по промпту пользователя — 2026-11-15

- Контактная плашка получила присланную компоновку: центрированный заголовок/rose badge, слева Instagram и вращающийся каркасный глобус, справа тёмная карточка формы с dotted separator и Name/Company/Email/Message. Примерные email/телефон не переносились: используется подтверждённый Instagram. Company необязательна, до 120 символов; backend валидирует и сохраняет её, опциональный Telegram включает поле.
- React/TypeScript-компоненты в src/components/ui (contact-with-globe.tsx, button.tsx), cn в src/lib/utils.ts, настроены tsconfig, components.json/shadcn aliases и Tailwind Vite plugin. Tailwind подключён без Preflight, чтобы не сбросить стиль сцены. Motion/Radix используются по референсу; D3 ограничен d3-geo. Существующая DOM-форма помещается в React slot без потери обработчиков/черновика. Визуальный chunk ленивый, preload по hover/focus; ошибка импорта сохраняет работающую fallback-форму.
- GlobeWireframe адаптирует используемый wireframesolid-вариант референса: 177 стран из локального world-atlas 110m, ортографическая проекция, drag/pointer capture/клавиши, ResizeObserver. Геометрия обновляется через refs, без React-render каждый кадр. Анимация только при открытой/видимой плашке, hidden tab и reduced motion останавливают движение. Cleanup освобождает RAF/observers/root. Лицензия world-atlas сохранена в public/licenses. Устранена гонка native close → быстрое showModal, которая могла скрыть уже открытую форму. Начальный фокус на крестике удерживает верх/глобус видимыми на телефоне.
- npm run typecheck, validate-contact-api и production build проходят. Сборка сообщает ignored use-client у Motion/Radix/Lucide и large-chunk warning. В браузере просмотрен desktop, подтверждены глобус/177 валидных paths, управление клавишами, остановка анимации после закрытия, Escape/focus return. Реальная тестовая отправка дала 201/ticket и запись Company в изолированном JSON; Telegram credentials при QA пусты. tools/sprint2-qa ждёт React layout/atlas и проверяет отсутствие overflow, no-snap handoff, блокировку ввода маршрута, валидацию, backdrop/focus и быстрое повторное открытие. Reduced-motion системно не переключался, FPS телефона не измерен.
- Подробнее: docs/contact-with-globe.md. Публикация/push не выполнялись.
- Проверки React-плашки через fixture пройдены на 390×844, 320×568 и 844×390, включая видимость после быстрого повторного открытия. Применён React quality checklist: ленивый chunk, стабильные refs вместо покадрового state, cleanup RAF/observers, доступные labels/status/focus и типизация.

## Instagram: осмотр вокруг вертикальной оси — 2026-11-15

- По запросу пользователя горизонтальный drag вращает InstagramHologram вокруг локальной Y установки вместо Z/вращения циферблатом. Логотип сохраняет вертикальное положение, показывает фронт/боковины/толщину, обратный drag возвращает фронт. Окружение установки и фронтальный ракурс прибытия сохранены, logoYaw сбрасывается при уходе. Физика частиц по-прежнему переводит указатель через фактический model quaternion. В instagram-flow добавлены проверки бокового ракурса, вертикали и обратного drag.

## Продолжение маршрута без обязательного вращения — 2026-11-15

- По запросу пользователя SceneNavigation различает отдельные щелчки колеса (line-mode Firefox / pixel-mode с legacy delta 120 Chromium) и непрерывную инерцию тачпада. Прибывающий ввод останавливается у объекта; следующий щелчок продолжает путь даже при интервале меньше 250 ms, без drag/осмотра. Для precision-тачпада сохранён сброс hold по новому жесту после паузы, для touch — по новому свайпу; вращение остаётся добровольным. В three-asteroids добавлен regression для всех трёх остановок в обе стороны, двух форматов колеса и без вызова beginInspection.

## Заметное кувыркание фоновых астероидов — 2026-11-15

- Пользователь отметил, что вращение почти не видно. AsteroidFlybys теперь вращает камни со скоростями .48/.62/.76 рад/с (полный оборот примерно за 8–13 s), с разными направлениями. Оси при запуске ориентированы преимущественно поперёк взгляда для читаемой смены граней и силуэта; далее остаются в мировых координатах. Скорость полёта/частота появления сохранены. validate-asteroid-flybys проверяет заметное изменение ориентации за секунду.

## Ускорение декоративных астероидов — 2026-11-15

- По запросу пользователя AsteroidFlybys ускоряет полёт и вращение в 1.5 раза. Пересечение кадра 20 → 13.33 s, lifetime и fade сокращены пропорционально для прежних точек траектории. Частота появления остаётся 3.8 s.

## Sprint 2 A4 / A6 — астероиды вокруг C3 и контактная форма — 2026-11-15

- World больше не создаёт ShipFlybys: вместо кораблей работает AsteroidFlybys с загруженными Game Piggs Asteroid 1a/1e/2a из public/models/intro. Сохранены исходные blend и существующие текстуры, интро и три основных обломка не менялись. Пул до 6 камней, общие geometry/maps, отдельные fade-материалы; запуск раз в 3.8 s вместо 11, пересечение кадра за 20 s вместо 2.4. Медленное вращение, разная глубина/размер и прямые world-space траектории за C3 без двигателей/следов. Orbit не перенаправляет камни; уход с HOME отменяет эффект, hidden tab/modal ставят на паузу, reduced motion отключает. Новых render loops/зависимостей нет, есть destroy и освобождение поздно загрузившихся ресурсов.
- В шапке CONTACT открывает native dialog: имя необязательно (до 80), email обязателен (до 254), сообщение 5–5000 символов после trim. Адаптивная компоновка, inline errors, autocomplete, aria-live, focus trap/return, Escape/крестик/фон. Wheel/keyboard/touch не двигают маршрут под формой; beginInspection сохраняет ракурс при открытии посреди кликового перелёта. Отправка блокирует повторный submit, успех только после API ticket; ошибка сохраняет черновик, timeout 15 s.
- Существующий POST /api/contact получил проверку типов/длины/email и 503 при ошибке сохранения. Обычное хранилище server/data/leads.json и опциональный Telegram сохранены; LEADS_DATA_DIR задаёт отдельную папку для QA. Backend-зависимости установлены. Для работы отправки нужен запущенный backend и /api proxy; статическая публикация сама сообщения не принимает.
- Проходят validate-asteroid-flybys, validate-contact-api, intro-assets, three-asteroids, journey-flight, backend API suite (5 тестов) и production build с прежними Lucide/large-chunk warnings. В браузере проверены HOME с реальными загруженными камнями, форма, клиентская валидация, Escape/focus return, отправка через API с 201/ticket и сохранением соответствующей записи в изолированном QA-файле. Отдельная tools/sprint2-qa.html проверила desktop, 390×844, 320×568, 844×390: no-snap camera handoff, блокировку ввода маршрута, отсутствие горизонтального переполнения, background close и фокус. После отключения backend проверены ошибка отправки и сохранённый текст. Новых shader/WebGL errors не выявлено; ожидаемые ошибки сети во время offline-теста не считаются ошибками сцены. FPS телефона/доставка реальных Telegram сообщений не проверялись; тестовые Telegram credentials были пустыми.
- Документация: docs/sprint2-asteroids-contact.md, README и API_CONTRACT. Публикация/push не выполнялись.

## Скачанные астероиды и планета в интро — 2026-11-15

- По запросу пользователя FlightScenery использует скачанные Asteroid 1a/1e/2a вместо процедурных камней; старая планета с гладкими кольцами заменена planet_with_asteroid_belt от spacehead. Две прочие фоновые планеты и маршрут камеры сохранены. HOME/основные три обломка не заменялись.
- В отдельном background Blender 5.3.0 (Steam, factory-startup/disable-autoexec) подготовлены пять GLB: астероиды по 2200 треугольников, планета 3968, прототип пояса 220. Сохранены исходные 200 particle matrices пояса, текстуры и рельеф; материал старой планеты пересобран без dependency cycle. Исходные blend не сохранялись. GLB суммарно 4.61 MB плюс manifest ~81 KB.
- Три instanced поля дают 60/32 астероида, пояс 200/100. IntroSurface добавляет холодный минеральный PBR и атмосферный limb; существующий LoadingManager ждёт установку моделей. Ошибка загрузки освобождает ресурсы и показывает прежний retry. На узком экране планета сдвигается к центру. Cleanup освобождает геометрию, материалы, карты и instance buffers.
- Проходят validate-intro-assets, space-intro, three-asteroids, journey-flight и production build (прежние Lucide/large-chunk warnings). В браузере просмотрены фиксированные фазы desktop и 390×844, планета/пояс, текстуры и HOME handoff. FPS телефона не измерен. Лицензия планеты CC BY 3.0 сохранена, авторство spacehead и Game Piggs доступно в 3D CREDITS.
- Подробнее: docs/downloaded-intro-models.md. Backup: .migration-backups/before-downloaded-intro-20261115/. Push/публикация не выполнялись.

## C3 высечен в породе вместо круглого бейджа — 2026-11-04

- По явному выбору пользователя реализован первый предложенный вариант: C3 углублён в саму поверхность, без круглой подложки и окантовки. PlanetEngraving генерирует одну общую SDF-текстуру 256×256 по прежнему силуэту знака и четырём тонким трещинам. Смещение вершин внутрь на 3.2% радиуса, нормали срезов, матовая тёмная порода и неоднородный синий свет на дне; новых draw calls и render loops нет.
- Проекция привязана к исходным координатам меша, обращена к homeQuaternion и ограничена лицевым полушарием. Bounding sphere пересчитана по вершинам (GLTF AABB давал sqrt(3) завышение); точный Box3 нормализует модель до предусмотренного framing radius. HOME вращается .006 вместо .035 рад/с.
- CrackingShell наследует defines/шейдер: рисунок расходится с корой и стирается по release. Три готовых астероида используют прежний crust shader, поскольку появляются после erosion. Обратная сборка восстанавливает C3. reveal управляет свечением, destroy освобождает общую текстуру. Исходные GLB/Blender не изменялись.
- В установленном проекте проходят validate-planet-engraving, three-asteroids, cracking-shell, journey-flight, ship-flybys и production build. В рабочем браузерном превью осмотрены HOME, боковой ракурс, раскол, готовый ASTEROID 01, обратная сборка и 390×844 без переполнения; новых console/WebGL errors нет. Фиксированные фазы проверялись через отдельную QA-панель рабочей копии, в основной сайт она не перенесена. FPS реального телефона не измерялся.
- Подробности: docs/planet-engraving.md. Резервная копия: .migration-backups/before-carved-c3-20261104/. Публикация и push не выполнялись.

## Удаление четвёртого астероида — 2026-11-04

- По запросу пользователя четвёртый ледяной астероид больше не создаётся и не обновляется World. Удалены его остановка, пункт навигации и Explore; остаются три обломка исходной планеты.
- Маршрут: HOME → ASTEROID 01 (.5) → 02 (.7) → 03 (.8) → Instagram (1). Последний перелёт идёт напрямую от третьего астероида, сохраняя трёхсекундный темп, вертикальный подлёт сверху, передний финал и обратный путь. Пороги energy/assembly перенесены на новый участок .8–1; SOCIALS теперь пятый пункт интерфейса. Camera/touch/reduced-motion и панели используют новые индексы.
- В подготовленной версии проходят hologram (три Explore × пять viewport), three-asteroids (прямой/обратный маршрут, отсутствие autoplay, ручной ввод), journey-flight (clearance, FOV, pacing), approach, energy-arrival и instagram-flow. В установленной версии подтверждены совпадение всех 16 перенесённых файлов, production build, validate-hologram/three-asteroids/journey-flight/approach/energy-arrival/instagram-flow. В runtime World, SceneNavigation и AsteroidHologram нет ссылок на IceAsteroid; навигация содержит HOME, три астероида, SOCIALS. Дополнительный validate-instagram-surface для неиспользуемой поверхности падает на старом assertion standing surface viewpoint; та же ошибка воспроизведена с исходниками и тестом до удаления астероида, поэтому не относится к этому изменению. Повторная визуальная браузерная проверка не выполнена: инструмент браузера сообщил browser.user unavailable, затем был отключён в сессии. Не отмечать браузерную проверку удаления как пройденную.
- Резервная копия: .migration-backups/before-remove-fourth-20261104/. Публикация и push не выполнялись.

## Explore: плашка с текстом и водяной рябью — 2026-11-04

- По запросу пользователя все четыре Explore активированы: настоящая button открывает native dialog поверх сцены, текущий ASTEROID 01–04, Lorem ipsum, крестик/Escape/клик по фону. Native modal удерживает фокус и блокирует фон, события wheel/keyboard/pointer не доходят до управления маршрутом. При открытии сбрасывается инерция камеры и удерживается текущий прогресс.
- Пользователь явно выбрал Water Ripple Distortion из cortiz2894/mouse-effects. WaterRipple.js адаптирует height-field wave simulation к vanilla Three.js: три half-float target, ограниченная resolution/DPR, фиксированный шаг 60 Hz, рефракция, небольшое расщепление цвета и холодные блики. Фон — существующий m81-hubble.webp; текст остаётся HTML над эффектом. Нет новых зависимостей и отдельных render loops, используется Time.tick.
- Рябь работает только в открытой видимой плашке, на закрытии буферы очищаются. Поддержаны pointer/touch, reduced motion даёт статичный фон без вступительной анимации. Есть CSS fallback при ошибке WebGL и destroy GPU/listeners/clock subscription. Адаптивная плашка прокручивается на малых экранах.
- В рабочей копии проходят production build и расширенная validate-hologram: открытие правильного из четырёх астероидов, корректный opener и прежние layout/connector/travel checks в пяти viewport. В установленной версии проходят validate-hologram, three-asteroids, approach и production build (прежние Lucide use-client и large-chunk warnings). В браузере проверены реальная рябь/рефракция при drag, плашки ASTEROID 01/04, Escape/крестик/клик по фону, возврат фокуса и отсутствие движения маршрута при скролле плашки. Проверены 390×844 и 1440×900 без горизонтального переполнения. Начальная ошибка reserved GLSL active исправлена; после исправления новых shader/runtime errors нет. Предупреждение об offline backend health существовало отдельно, функция полностью клиентская. Reduced-motion реализован, системная настройка браузера не переключалась. FPS реального телефона не измерен.
- Подробности: docs/explore-panel.md. Резервная копия: .migration-backups/before-explore-panel-20261104/. Публикация и push не выполнялись.

## Новый линейный гиперсдвиг вместо спирали — 2026-11-04

- Пользователь отклонил полярный/спиральный вариант, попросил новый эффект с прежним только как референсом. JourneyWarp переработан в линейный пространственный сдвиг: независимые seeded Cartesian samples по всему кадру, единый прямой наклон штрихов .16, разные скорости/яркости, 220/110 звёзд вместо 720/360. Нет общего центра, полого цилиндра, углового порядка или движения по окружности.
- Эффект проецируется на camera-local plane, учитывает текущие FOV/aspect при update, сохраняет пустой космос без выдуманных объектов/стенок тоннеля. Головы звёзд — мягкий круглый shader sprite, хвосты холодные бело-голубые с градиентом. Две draw calls, без новых ассетов/зависимостей.
- Сохранены разгон/торможение по прогрессу, пауза ручного скролла, reduced motion/disposal, одиночный первый астероид и отсутствие дальнего льда. validate-journey-warp теперь проверяет параллельность, отсутствие радиального depth tunnel, покрытие центра, прямолинейное перемещение и resize. В рабочей и установленной копиях проходят warp/three-asteroids/approach и production-сборка (прежние Lucide/large-chunk warnings). В браузере осмотрен прямой наклонный поток без центра/спирали и прибытие к одному астероиду; console errors отсутствуют.
- Резервная копия: .migration-backups/before-linear-warp-20261104/. Эта запись заменяет визуальное описание спирального star tunnel ниже.

## Гиперпролёт HOME → один астероид — 2026-11-04

- По запросу пользователя первый перелёт получил эффект загрузочного интро: отдельный JourneyWarp с 720/360 звёздными линиями и точками (2 draw calls), холодные градиенты, разгон .24–.34 и торможение .39–.48 прогресса. Геометрия заранее выделена, длина полос до 15 units, фон/обычные звёзды временно приглушены. FOV45 и ручной скролл сохранены; всё определяется прогрессом без собственного render loop или таймера.
- Убрано появление всей группы из заднего плана: GPU visibility по трём ID скрывает перестановку обломков, первый плавно проявляется уже в конечной позиции на .40–.47; второй/третий раскрываются дальше на своих подходах (.52–.62 / .70–.77). Маска учитывает фактическую перестановку ID→visit. На первой остановке виден один астероид. Ледяной астероид скрыт до .8.
- Эффект выключен при reduced motion, на HOME, у первой остановки и на остальном маршруте; осмотр на недолёте снимает overlay. Hidden tab сохраняет прежнюю паузу. Обратный скролл использует ту же фазу/видимость; destroy освобождает обе geometry/material.
- В рабочей копии проходят journey-warp/three-asteroids/approach/journey-flight/energy-arrival: ramp/brake, отсутствие группы, один объект на первом stop, shader bindings, ID mapping, freeze/reduced motion и disposal. В установленной версии проходят journey-warp/three-asteroids/approach/energy-arrival и production-сборка (прежние Lucide/large-chunk warnings). В браузере проверены длинные полосы на разгоне, один астероид после торможения без дальнего льда, продолжение к ASTEROID 02 и возврат к HOME; console errors отсутствуют.
- Подробности: docs/warp-departure.md. Резервная копия: .migration-backups/before-warp-departure-20261104/. Исходное интро и GLB не изменялись.

## Осмотр при незавершённом подходе и замедление — 2026-11-04

- Пользователь отказался от новой кнопки/подсказки. Новых UI-элементов нет. Колесо/вертикальный touch по-прежнему напрямую задают прогресс без автодовоза. JourneyInput.approachProgress снижает чувствительность на последней четверти каждого участка до 30%, интегрирует большие delta и сохраняет достижимые остановки/новый жест для продолжения. Работает в обе стороны, для астероидов и Instagram.
- Camera pointerdown и горизонтальный touch вызывают beginInspection: осмотр доступен и между точными остановками после ручного скролла. Pivot на текущем луче взгляда сохраняет позицию и ракурс без скачка. На готовом Instagram прежний drag самого логотипа сохранён; на незавершённом подлёте камера доступна.
- После осмотра InspectionRejoin возвращает камеру к маршруту по дуге относительно фокуса, с затуханием по пройденному прогрессу до следующей остановки; время не продолжает маршрут после отпускания. Смена направления переустанавливает rejoin, без прохода прямой хордой через объект. Reduced motion пропускает дополнительный rejoin и чувствительность.
- В рабочей копии проходят validate-approach (5 промежуточных точек × 3 aspect, no-snap, no-autoplay, обратный rejoin и достижимость замедленных остановок), three-asteroids и energy-arrival. В установленной версии проходят approach/three-asteroids/energy-arrival/journey-flight и production-сборка (прежние Lucide/large-chunk warnings). В браузере проверены незавершённый подход к ASTEROID 01, drag-осмотр и возобновление до остановки, затем недолёт/drag у Instagram и готовый фронтальный вид; console errors отсутствуют. Pivot уточнён по глубине ближайшего объекта, чтобы удерживать объект в кадре при осмотре.
- Резервная копия: .migration-backups/before-approach-inspection-20261104/. Подробности: docs/approach-inspection.md.

## Кувыркание обломков во время отлёта — 2026-11-04

- По запросу пользователя крупные обломки получили заметное вращение на видимом участке отлёта. Прежний uSpin накапливался за кадром и раскручивался обратно к нулю; теперь fracturePhases.spin плавно возрастает на участке .78–1 (smootherstep), а шейдер задаёт 1 / -1 / 2 полных оборота вокруг разных fractureAxis с небольшими задержками по ID.
- Полные обороты сохраняют конечные позы осмотра; normals/tangents используют то же вращение, что и вершины. Старт и торможение плавные, прогресс детерминирован: ручной скролл останавливает кувыркание, обратный скролл повторяет его назад. Траектории/геометрия/ассеты и прежнее медленное idle-вращение не менялись; reduced motion сразу даёт конечную позу.
- В рабочей копии проходит three-asteroids с проверкой монотонности spin, плавных концов, обратимости и GPU uniform/hooks. В установленной версии проходят three-asteroids/journey-flight и production-сборка (прежние Lucide/large-chunk warnings). В браузере проверены смена ориентации при отлёте и обратная сборка HOME; console errors отсутствуют.
- Резервная копия: .migration-backups/before-flight-tumble-20261104/.

## Асимметричный раскол на три разных обломка — 2026-11-04

- Пользователь одобрил переработку предложенного раскола: weighted crack-guided watershed в build_eroding_asteroids.py создаёт доли исходной поверхности 49.7/30.0/20.3 вместо почти одинаковых третей. Комплементарные рваные стенки используют общее 3D-поле, relief .052 вместо .038. Все исходные exterior triangles сохранены, три тела замкнуты и с положительным объёмом. Исходный runtime GLB и Blender-файлы не менялись; экспорт выполнен отдельным background Blender 5.2.3 с disable-autoexec.
- Конечные morph shapes различаются размером и пропорциями: массивная глыба, вытянутый приплюснутый обломок, небольшой угловатый камень. Объёмы desktop .344/.207/.111, mobile .343/.206/.111. Desktop GLB 7031428 bytes, mobile 5184444; по-прежнему два примитива/материала и три ID.
- FractureMotion задаёт небольшую задержку фаз по ID, CrackingShell — разное время начала release мелких сколов. Фазы детерминированы прогрессом, их 0/1 совпадают с прежними крайними позами; обратный скролл собирает исходную поверхность. Ручной скролл/остановки и камера не менялись.
- В рабочей копии проходят обновлённый three-asteroids с новыми desktop/mobile ассетами и cracking-shell; проверены доли, положительные объёмы, атрибуты/нормали, compact bounds, разделение маршрутов, reverse и ручной ввод. Blender QA render осмотрен. В установленной версии проходят three-asteroids/cracking-shell/journey-flight/energy-arrival и production-сборка (прежние Lucide/large-chunk warnings). В браузере проверены все три новых обломка, остановки ручного скролла и обратная сборка HOME; console errors отсутствуют. FPS реального телефона не измерен.
- Подробности: docs/asymmetric-fracture.md. Резервная копия: .migration-backups/before-asymmetric-fracture-20261104/. Публикация и push не выполнялись.

## Ручной скролл и остановки для вращения — 2026-11-04

- По явному выбору пользователя камера двигается только при вводе wheel/touch/клавиатуры. SceneNavigation применяет ручной target напрямую, без очереди timed flight после отпускания. На пересечении VISIT_STOP остаток жеста удерживается, transitioning=false передаёт камеру orbit-контролам. Новый wheel-жест после паузы >250 ms / новый touch / новое нажатие клавиши разрешают продолжение в любом направлении.
- Явные клики по разделу/хедеру/подсказке по-прежнему запускают запрошенный перелёт; колесо прерывает его от фактического прогресса, без прыжка к старой цели. FOV45, обратный путь, быстрый финал по клику и reduced motion сохранены.
- validate-three-asteroids дополнен проверками отсутствия движения 600 кадров после отпускания, удержания wheel-хвоста у остановки в обе стороны, orbit handoff, нового жеста/swipe и прерывания кликового полёта. В рабочей и установленной копиях проходят three-asteroids/journey-flight/energy-arrival и production-сборка (прежние Lucide/large-chunk warnings). В браузере проверены остановка после отпускания, удержание у ASTEROID 01, drag-вращение, новый жест и обратная остановка; console errors отсутствуют.
- Пользователь спросил, как улучшить равномерное разбиение: текущие GLB имеют 10294/10203/10223 surface triangles на три части. Предложены разные доли и силуэты с комплементарными сколами; геометрия/GLB не изменены.
- Резервная копия: .migration-backups/before-manual-scroll-20261104/.

## Постоянный угол обзора и ускоренный Instagram — 2026-11-04

- По замечанию пользователя убрано визуальное отдаление между объектами: JourneyFlight держит FOV 45° на всём маршруте вместо 45→66→45. Траектория, мягкие повороты и крены сохранены. Вступление не менялось.
- ASTEROID 04→Instagram сокращён с 6 до 3 s плюс короткое затухание у цели. Перпендикулярный спуск и выход спереди сохранены; на финальную дугу около 1 s. Изменение обратимо и действует в обоих направлениях.
- В рабочей копии проходят journey-flight/three-asteroids/energy-arrival: постоянный FOV на всех выборках, последний перелёт <3.5 s в обе стороны, прежние остановки/clearance/reduced motion. В установленной версии те же три проверки и production-сборка проходят (прежние Lucide/large-chunk warnings). В браузере проверен маршрут до ASTEROID 04 и ускоренный финал к готовому Instagram; console errors отсутствуют.
- Резервная копия: .migration-backups/before-steady-camera-20261104/. Эта запись заменяет сведения о динамическом FOV и шестисекундном финале ниже.

## Кинематографичная камера HOME → астероиды → Instagram — 2026-11-04

- По запросу пользователя работа камеры из вступления перенесена на основной маршрут: плавный разгон/торможение через smootherstep, боковое покачивание, повороты взгляда и крены до примерно 13°, FOV 45→66→45. JourneyFlight.js — отдельный слой камеры, без новых ассетов, зависимостей и render loops.
- Прогресс ограничен временем маршрута: HOME→ASTEROID 01 около 5 s, следующие коридоры по 3.5 s, SOCIALS около 6 s плюс короткое затухание у цели. Малые wheel/touch delta отзывчивы, остановка на промежуточной позиции и обратный путь сохранены. На последнем участке на фронтальную дугу выделены 2 s; дополнительный крен исчезает до строго вертикального спуска .948–.99.
- У всех остановок дополнительные смещение/поворот равны нулю, FOV 45; framing resize использует базовый FOV независимо от разгона. Reduced motion сразу ставит целевой прогресс без дополнительного движения, hidden tab приостанавливает обновление.
- В рабочей копии проходят validate-journey-flight, validate-three-asteroids и validate-energy-arrival: 3 aspect/повёрнутые координаты, clearance, точные остановки, прямой/обратный ход, FOV, pause/reduced motion и прежний вертикальный подлёт. В установленном проекте проходят production-сборка и все пять проверок (journey-flight, three-asteroids, energy-arrival, instagram-flow, instagram-installation). В браузере проверены HOME→все четыре астероида→Instagram, верхний/фронтальный ракурсы, обратный вылет к ASTEROID 04, узкая/широкая композиция; console errors отсутствуют. Прежние предупреждения Lucide use-client и large-chunk сохранены. Реальный FPS телефона не измерен.
- Резервная копия: .migration-backups/before-journey-camera-20261104/. Подробности: docs/journey-camera.md. Публикация и push не выполнялись.

## React / Paper Shaders по гайду Liquid Metal — 2026-11-03

- По присланному гайду кнопка переделана в настоящий React-компонент src/components/ui/liquid-metal-button.jsx с официальными liquidMetalFragmentShader/ShaderMount из @paper-design/shaders. Фрагмент пользователя содержал только хвост interaction/ripples и demo, поэтому отсутствующая часть реализована самостоятельно, без заявления о копировании закрытого оригинала. Props label/viewMode/href/radius/className/ariaLabel/onClick/icon; есть text/icon demo и Vite alias @→src.
- Реализованы refs/ResizeObserver, hover/focus/pressed state, 3D tilt/translateZ25px, ripple .6 s по клику, движущийся металл с реакцией на указатель, Lucide icons (брендовый Instagram через createLucideIcon). clsx/tailwind-merge используются для className. Синяя палитра, radius10px и подтверждённая ссылка сохранены. Реальная ссылка остаётся anchor с target=_blank rel=noopener noreferrer; generic demo без href — button. Stock images/провайдеры не требуются данному варианту.
- Точно закреплены @paper-design/shaders 0.0.82, clsx 2.1.1, lucide-react 1.66.0, tailwind-merge 3.7.0, react/react-dom 19.3.1. JS bridge лениво загружает React и компонент только при готовом SOCIALS; уход с раздела unmount освобождает ShaderMount/WebGL. Hidden tab pause, reduced-motion без движений/волн, blue CSS fallback при отсутствии WebGL2 и статическая ссылка при ошибке lazy import. Paper LICENSE/NOTICE сохраняются в npm package. Three.js runtime не переписан.
- В рабочей копии сборка проходит; в браузере shader status ready, 1 canvas в SOCIALS / 0 при уходе, radius10px, Tab/focus, 2 готовых shader canvases для demo и ripple по клику; console errors отсутствуют. Применён React quality checklist. В основном проекте npm ls подтверждает все закреплённые пакеты, validate-instagram-installation и production-сборка проходят. npm ci встретил занятый Windows native Rollup файл; обычный npm install завершил восстановление зависимостей без остановки пользовательских процессов. Rollup сообщает use-client warnings для Lucide и прежний large-chunk warning. Проверено повторное создание одного shader canvas без console errors. Подробности: docs/paper-liquid-metal-button.md. Dev demo: /tools/liquid-metal-demo.html.
- Резервная копия: .migration-backups/before-paper-react-button-20261103/. Публикация и push не выполнялись.

## Синяя палитра кнопки, radius 10px — 2026-11-03

- По просьбе пользователя чёрная поверхность Instagram-кнопки заменена тёмно-синим градиентом #123451 → #0b2842 → #081f35. Хромовая кромка/блики/иконка/стрелка переведены в голубые и cyan тона сцены; тяжёлая чёрная тень ослаблена. Жидкое движение и hover/focus сохранены.
- Внешний border-radius теперь 10px, внутренний блик 8px. Размер, расположение, ссылка и поведение не менялись. Резервная копия: .migration-backups/before-blue-metal-button-20261103/. Production-сборка проходит с прежним предупреждением о размере чанка.

## Металлическая кнопка Instagram, radius 20px — 2026-11-03

- По референсам пользователя добавлена тёмная Liquid Metal кнопка Instagram под финальной голограммой. Внешний border-radius строго 20px во всех состояниях. CSS conic gradient двигает хромовый отблеск по границе; radial highlight следует за курсором, hover/focus дают жидкий блик и слабое голубое свечение. Маленькие Instagram SVG и ↗. Это собственное воссоздание эффекта в текущем Vite/Three проекте, сторонний закрытый компонент не импортировался.
- Семантическая ссылка #instagram-contact ведёт на подтверждённый https://www.instagram.com/cyr3s_com/, target=_blank, rel=noopener noreferrer, доступное имя сообщает о новой вкладке. Кнопка появляется только в готовом SOCIALS; в других разделах и полёте скрыта и недоступна для pointer/клавиатуры. Нижний отступ учитывает safe area и низкий landscape viewport.
- UI/LiquidMetalButton.js и liquid-metal-button.css подключены из main.js. Есть focus-visible, touch без обязательного hover, reduced motion отключает движение; анимация кромки приостановлена вне SOCIALS. Pointer listeners освобождаются HMR dispose. Новых зависимостей/React/Tailwind не добавлялось. Прежняя проверка отсутствия контакта обновлена под явное новое требование кнопки.
- Production-сборка основного проекта и validate-instagram-installation проходят (прежнее предупреждение о размере чанка). В браузере проверены расположение, металлический hover/focus, Tab, точный computed border-radius 20px, href/target/rel; console errors отсутствуют. Снимок: .liquid-button-work/instagram-button-scene.png в рабочей папке чата. Резервная копия: .migration-backups/before-liquid-metal-instagram-20261103/. Публикация и push не выполнялись.

## Строго перпендикулярный подлёт сверху — 2026-11-03

- По уточнению пользователя косой ракурс убран. Последний участок имеет три фазы: выравнивание точно над центром до progress .948, прямой вертикальный спуск с перпендикулярным взглядом вниз в .948–.99, затем эллиптическая дуга к виду спереди. У crown нет бокового смещения; focus совпадает с центром. Установка по-прежнему неподвижна.
- Для точного 90° задан горизонтальный camera-up (-front), а не world-up, параллельный взгляду. На финальной дуге up остаётся перпендикулярен sight и плавно возвращается к вертикали. Высота не растёт; стыки плавные. Конечный orbit handoff, reverse/resize и остальные остановки сохранены.
- Шар скрыт до выравнивания и появляется в .948–.952, чтобы пользователь не видел его сбоку под косым углом. Превращение по-прежнему .55 s, теперь запускается при .952; до crown (.99) знак сформирован. Независимая сборка контейнера 1.1 s сохранена.
- validate-energy-arrival проверяет точную ось и угол (dot=-1), горизонтальный up в нескольких точках вертикальной фазы, отсутствие раннего шара, монотонную высоту, clearance, стыки/финал, 3 aspect и повёрнутые координаты, reverse/resize, короткий morph и lifecycle. Production-сборка, validate-energy-arrival, validate-three-asteroids, validate-instagram-flow и validate-instagram-installation проходят (прежнее предупреждение о размере чанка). В браузере проверены перпендикулярный вид на шар и переход к виду спереди; console errors отсутствуют. FPS телефона не измерялся. Подробности: docs/statue-arrival.md.
- Резервная копия: .migration-backups/before-perpendicular-arrival-20261103/. Публикация и push не выполнялись.

## Прилёт с неба к макушке и спуск перед статуей — 2026-11-03

- Пользователь уточнил постановку: установка не должна сама вставать перед зрителем. Поворот контейнера/встречный наклон логотипа удалены; оба закреплены в ракурсе назначения. Камера приходит с высоты к макушке, затем спускается по дуге и встаёт перед центром Instagram. Логотип не автоповорачивается; drag и деформации частиц сохранены.
- SOCIALS расположен ниже предыдущего коридора на arrivalDistance×1.5+2. Это создаёт заход с неба без предварительного подъёма камеры на глазах пользователя. Макушка — progress .984; высота/зазор зависят от framing distance и доступной высоты. Focus сначала у верхней части, затем в центре. Конечный handoff, обратный скролл и resize согласованы; прежние остановки сохранены.
- Шаровая молния сокращена: превращение начинается уже при progress .925 и занимает .55 s вместо ожидания остановки + 2 s. К макушке знак сформирован. Контейнер собирается своим независимым clock за 1.1 s. Hidden tab/reduced motion, отдельный capped build delta, GPU interactions и disposal сохранены.
- В рабочей копии проходят обновлённый validate-energy-arrival и существующие flow/installation проверки: fixed orientation, короткий morph до макушки, отдельная сборка, без предварительного подъёма, crown/front, clearance, 3 aspect/поворот координат, reverse/resize, pause/reduced motion/disposal. В основном проекте проходят production-сборка, validate-energy-arrival, validate-three-asteroids, validate-instagram-flow и validate-instagram-installation; остаётся прежнее предупреждение о размере чанка. В браузере проверены ракурс у макушки с уже сформированным знаком и спуск к виду спереди; console errors отсутствуют. FPS реального телефона не измерялся. Подробности: docs/statue-arrival.md.
- Резервная копия: .migration-backups/before-sky-statue-arrival-20261103/. Публикация и push не выполнялись.

## Энергетический шар → голограмма, камера без подъёма — 2026-11-03

- По уточнению пользователя прежний overhead-путь отменён: камера летит прямо по коридору, без подъёма/спуска. Впечатление сверху → спереди теперь создаёт поворот самой установки от 90° к 0°. В начальной локальной системе контейнера логотип лежит плашмя; встречный наклон сохраняет лицо к зрителю. Готовый знак слегка покачивается в своей плоскости, не уходит ребром; drag позволяет повернуть его в плоскости.
- Пока камера приближается, виден энергетический шар из тех же частиц с короной и процедурными разрядами (EnergyOrb.js). uMorph переводит сферические позиции в sampled Instagram. Сборка начинается только после остановки камеры: progress>=.9999 и !transitioning; 2 секунды. Дуги прорисовываются/расширяются из центра и расходятся к краям, сетка разворачивается со сканированием, шар становится логотипом, энергетическая оболочка гаснет.
- Остановка на подлёте сохраняет шар; обратное движение возвращает энергию и разбирает контейнер. GPU-отклик/вихри готового знака сохранены. Shared clock, hidden tab, reduced motion и disposal новых geometry/material/glow texture учтены. Новых ассетов, зависимостей и render loops нет. Старая validate-hologram-arrival теперь проверяет новый сценарий через validate-energy-arrival.
- В основном проекте проходят validate-energy-arrival, validate-hologram-arrival, validate-three-asteroids, validate-instagram-flow, validate-instagram-installation и production-сборка (прежнее предупреждение о размере чанка). В браузере осмотрены энергетический шар и готовый контейнер; после исправления шейдера проверена новая вкладка без console errors. FPS реального телефона не измерялся. Подробности: docs/energy-arrival.md.
- Резервная копия: .migration-backups/before-energy-hologram-arrival-20261103/. Публикация и push не выполнялись.

## Подлёт к голограмме сверху с выходом спереди — 2026-11-03

- По запросу пользователя последний участок ASTEROID 04 → SOCIALS получил отдельную траекторию: взгляд к контейнеру, подлёт выше него (76°, расстояние 1.3× arrivalDistance), затем снижение по дуге и остановка строго спереди на уровне центра. Верхняя точка progress .988, стыки smootherstep; конечный прежний наклон .07 rad убран. Объекты/голограмма/кольца не менялись.
- Только на последнем участке damping 2.5 вместо 18: прямой переход с ASTEROID 04 около 2.8 s; верхний ракурс наступает позже, чтобы контейнер успел проявиться. Скролл останавливается на промежуточной позиции, обратный путь повторяет дугу. Reduced motion сохраняет прежнюю быструю реакцию и позы остановок. Resize и финишный handoff согласованы с arrivalDirection.
- validate-hologram-arrival проверяет верхний/фронтальный ракурсы, 3 aspect и повёрнутые координаты маршрута, clearance, непрерывность/устойчивость lookAt, reverse/resize, длительность и отсутствие скачка при передаче orbit-камере. В браузере осмотрены верхняя точка и последующее снижение к фронтальному виду, console errors отсутствуют. Production-сборка, validate-hologram-arrival, validate-three-asteroids, validate-instagram-flow и validate-instagram-installation проходят; сохраняется прежнее предупреждение о размере чанка. FPS телефона не измерен. Подробности: docs/hologram-arrival.md.
- Резервная копия: .migration-backups/before-overhead-hologram-arrival-20261103/. Публикация и push не выполнялись.

## Возвращены окружности контейнера без грунта — 2026-11-03

- По запросу пользователя активный field сохраняет плавающую треугольную сетку и дымку, сверху/снизу возвращены прежние разомкнутые светящиеся окружности. InstagramContainerRings использует две пары дуг, радиус 1.71 и Y ±1.746, согласованные с масштабом сетки .9. Стеклянная капсула, текст, кнопки и точечный пол не возвращены.
- Из InstagramHologram убрано создание/обновление грунта и платформы; модули и ассеты оставлены для отката. Главная HOME-планета и маршрут не изменены. Вращение и три вихря частиц сохранены. Дуги собираются обратимо и используют общий clock, останавливающийся при reduced motion/hidden tab. Ресурсы освобождаются, общая геометрия дуг один раз.
- Проверки installation/flow прошли в рабочей копии; production-сборка и проверки установленного проекта выполняются отдельно. Визуальное соответствие в браузере пока не проверено. Резервная копия: .migration-backups/before-return-container-rings-20261103/.

## Космический пролёт от первого лица — 2026-11-01

- По запросу пользователя вместо прежнего контура планеты реализован 11-секундный пролёт: дрейф среди астероидов/трёх планет, ускорение со звёздными следами, торможение и прибытие к существующей HOME-планете C3. FlightPath.js задаёт непрерывную скорость, смещение, повороты взгляда, крен и слабую вибрацию на разгоне; FOV 45→66→45. Это собственная реализация, код/ассеты Igloo не переносились.
- FlightScenery.js: 90/48 instanced астероидов, 3 процедурные планеты, кольцо, 900/480 звёздных линий; временные GPU-ресурсы и свет удаляются после прилёта. Камера владеет ракурсом во время интро, прежнее orbit-обновление не перебивает её; touch до ready заблокирован. Финиш точно совпадает с HOME, обычный маршрут возобновляется.
- SKIP INTRO/Escape, reduced motion без полёта, пауза скрытой вкладки и resize с сохранением времени. validate-space-intro проверяет маршрут/скорость/стыки, 3 aspect, pause/resize, skip/reduced motion, handoff и disposal. Production-сборка проходит с прежним large-chunk warning. В браузере проверены кадры пролёта, минеральный shader астероидов, SKIP INTRO → HOME и дальнейшая навигация к ASTEROID 01; console errors отсутствуют. Доступ localhost восстановлен запуском сервера с сетевым разрешением и новой вкладкой. Optional backend в превью offline (прежнее предупреждение). Реальный FPS на телефоне и визуальное соответствие Igloo не измерены. Подробности: docs/space-intro.md.
- Резервная копия: .migration-backups/before-space-intro-20261101/. Публикация и push не выполнялись.

## Широкая спокойная платформа без чёрного канала — 2026-10-31

- По референсу пользователя внешний диск/канал/шов расширяются под viewport, центральная площадка сохраняет размер. platformOuterScale использует FOV/aspect и final arrival distance; scale ограничен 1.6–3.3. fitToView вызывается при обновлении, включая resize. Для RingGeometry масштаб применяется по локальным XY, для lathe/cylinder по XZ.
- Цветовая вариативность нарисованной текстуры приглушена до 18%, bump .006 → .0012, roughness .9–.94. Сама PNG не изменена. Канал вместо почти чёрного получил светло-серый матовый материал со слабой emission, подсветка стала бело-голубой; добавлен мягкий световой wash вокруг канала. Форма/парение/голограмма и грунт сохранены.
- validate-instagram-platform проверяет не менее 95% ширины кадра при четырёх aspect, неизменную центральную площадку, scale осей колец, приглушённый материал и disposal нового wash. Platform/flow проверки проходят. Production-сборка проверяется отдельно. Визуальная GPU-проверка не выполнена. Резервная копия: .migration-backups/before-wide-soft-platform-20261031/.

## Нарисованная текстура серого камня для платформы — 2026-10-31

- По второму референсу пользователя встроенным image_gen сгенерирована текстура матового серого камня/минерального бетона: поры, мягкие сколы, редкие тонкие трещины. Файл public/textures/platform/grey-stone-v1.png, 1254×1254 RGB (4 399 609 bytes), скопирован без обработки. Точный prompt: docs/platform-stone-imagegen-prompt.txt. Подробности: docs/platform-stone-texture.md.
- Материал платформы использует sRGB colour и ту же image как слабый bump (.006), roughness .78–.94 по её тону, metalness .02. Это приближённый материал по одной image, не отдельный измеренный PBR set. MirroredRepeatWrapping, mipmaps/anisotropy, UV .18. Фактура статична, серый fallback во время загрузки. Texture object общий для map/bump и dispose один раз.
- Проверки platform и flow проходят; asset header/resolution, loader bindings, filters, bump/roughness и disposal проверены. Саму нарисованную текстуру осмотрели, но внешний вид материала в браузере остаётся непроверенным. Резервная копия: .migration-backups/before-generated-platform-texture-20261031/.

## Исправление чёрных участков грунта и плавающей фактуры стенда — 2026-10-31

- По скриншоту исследована фактическая baseColor PNG из planet-runtime.glb: это island atlas, значительная часть изображения чёрная. Ошибка предыдущей реализации — повторять весь атлас как бесшовную карту грунта. Теперь fragment shader складывает tile UV внутрь выбранной внутренней области валидного треугольника атласа; map/emissive используют общую выборку с textureGrad для устойчивых mip на швах. Для чёрных образцов предусмотрен мягкий stone fallback. Сферический normal atlas больше не применяется к плоскому грунту; сохранены геометрия и процедурный micro-bump.
- На серой платформе удалены бегущая roughness-волна и высокочастотный derivative bump, создававшие впечатление движущегося шума. Осталась слабая статичная фактура в координатах объекта с фильтрацией по размеру пикселя. Парение платформы и подсветка канала сохранены.
- surface/platform/flow проверки проходят; shader hooks проверяют atlas sampler, explicit gradients и отсутствие прежней roughness-волны. Production-сборка проверяется отдельно. Визуальная GPU-проверка не выполнена. Резервная копия: .migration-backups/before-atlas-deck-fix-20261031/.

## Уточнение: HOME-фактура на грунте, серая платформа — 2026-10-31

- Пользователь исправил трактовку: фактура основной планеты нужна на поверхности лунного грунта, а платформа должна быть серой с шейдерами. Грунт сохраняет плотную геометрию/кратеры/камни, получает cloned HOME material/maps с RepeatWrapping и planar UV .18 cycles/unit, micro-grain/bump. Синие трещины и source compile callback сохранены, emission ослаблена до .6. Исходные HOME textures не меняются; свои clones освобождаются.
- Платформа снова нейтрально-серая (0x777b82), без карт/трещин HOME. Процедурная мелкая фактура, слабый micro-bump и плавная roughness-волна дают живые блики. Сохранены парение, форма, канал подсветки и shared reduced-motion/clock.
- Проверки surface/platform/flow проходят; source image применяется к грунту, plate map/emissiveMap отсутствуют. Production-сборка проверяется отдельно. Визуальная GPU-проверка не выполнена. Резервная копия: .migration-backups/before-ground-platform-correction-20261031/.

## Каменная фактура HOME и шейдеры платформы — 2026-10-31

- Запрос о поверхности главной планеты применён к платформе: её внешний/центральный диски получают клонированный материал Imported_Planet и реальные HOME colour/normal/emissive/roughness maps. Лунный грунт сохранён. Текстуры клонированы с общими image, отдельным RepeatWrapping и без изменения HOME; dispose освобождает только свои texture objects.
- UV верхних поверхностей планарные по XZ, боковин — по длине окружности/высоте. Шейдер applyRockSurface даёт минеральную структуру и derivative micro-bump, normal strength усилена ×1.2. Медленные радиальные импульсы модулируют emissive трещин и немного roughness. Shared time/motion/flow сохраняют pause/reduced motion. Форма, парение и кольцевой канал прежние.
- validate-instagram-platform дополнен проверками реальных source image bindings, отдельной wrapping, shader uniforms и lifetime cloned textures. Проверки platform/flow проходят, production-сборка проверяется отдельно. Визуальная GPU-проверка не выполнена. Резервная копия: .migration-backups/before-home-stone-platform-20261031/.

## Парящая платформа под Instagram — 2026-10-31

- По референсу пользователя добавлена широкая круглая платформа с приподнятым центральным диском, скошенным периметром и реальным углублённым кольцевым каналом со слабой голубовато-белой подсветкой. Матовый серый материал, тонкая концентрическая прорезь, без текста/кнопок. InstagramFloatingPlatform.js: пять mesh, три общих материала.
- Радиус 3.35, центральная площадка 1.62, верх центральной площадки Y=-1.55. Платформа медленно парит (амплитуда .035) и покачивается (.003 rad); появление обратимо связано со сборкой. Shared time/motion поддерживают hidden tab и reduced motion. Lunar surface group опущена на 1.2 units для зазора под платформой; её детализация сохранена.
- Прежние частицы/вращение/вихри/сетка/дымка сохранены. validate-instagram-platform и validate-instagram-flow проходят, production-сборка проходит с прежним large-chunk warning. Визуальная GPU-проверка и FPS не выполнены. Документация: docs/instagram-floating-platform.md. Резервная копия: .migration-backups/before-floating-instagram-platform-20261031/.

## Детальный лунный грунт вместо растянутой планеты — 2026-10-31

- Пользователь показал пикселизацию и уточнил, что нужен вид как на Луне. Это заменяет прежний вариант с растянутыми HOME maps. В финальной сцене теперь отдельный близкий лунный грунт, HOME не менялся. Нейтральный матовый реголит без синих emissive-пятен и увеличенных карт.
- Nonuniform grid ±140 units с детализацией возле камеры: 224×224 cells desktop (100352 triangles), 144×144 narrow (41472). Кратеры/валы/неровности — геометрия; мелкая зернистость и micro-bump — процедурный shader с ослаблением высоких частот вдали. Кривизна R600 вместо R75 даёт более плоский горизонт. Камни 110/50 экземпляров в одном draw call. Это стилизация Луны, не реальные карты её рельефа.
- Опора Y=-1.43 и прежний ракурс сохранены, материалы/геометрия грунта собственные, dispose не касается HOME. validate-instagram-surface и validate-instagram-flow проходят. Production-сборка проверяется отдельно. Визуальная GPU-проверка/FPS остаются непроверенными. Документация: docs/instagram-lunar-ground.md. Резервная копия: .migration-backups/before-lunar-closeup-20261031/.

## Instagram на поверхности главной планеты — 2026-10-31

- По запросу пользователя финальная сцена размещена на поверхности основной планеты. InstagramPlanetSurface.js использует исходный Imported_Planet geometry из planet-runtime.glb, клонирует материалы с теми же картами и синими трещинами. Это увеличенное локальное представление HOME в финальной точке маршрута; исходные HOME/раскол/вращение не менялись.
- Радиус поверхности 75 local units; raycast ставит реальную поверхность на Y=-1.43 под знаком. Поверхность неподвижна, к горизонту добавлен локальный mist, возле знака слабое контактное затемнение/синий fill. Geometry/textures общие с HOME и не освобождаются модулем, свои материалы освобождаются.
- Только final arrivalDirection поднят на .07 rad при прежней дистанции; helper общий для создания маршрута и resize. Скролл и обратный путь сохранены. Terrain fade .9–.97, вращение/вихри/поле Instagram прежние. Новых GLB/Blender-правок нет.
- validate-instagram-surface использует настоящий GLB для проверки опоры, camera clearance при трёх aspect, ownership и visibility. validate-instagram-flow и validate-three-asteroids проходят. Production-сборка проверяется отдельно. Визуальная GPU-проверка и FPS остаются непроверенными. Подробности: docs/instagram-planet-surface.md. Резервная копия: .migration-backups/before-instagram-planet-surface-20261031/.

## Только сетка с мягкой дымкой — 2026-10-31

- По запросу пользователя отключена капсула вместе со стеклянными стенками, основанием и индикатором. Активно INSTAGRAM_PRESENTATION='field', сетка сохраняет масштаб .9. Проектор/капсула остаются вариантами, но не создаются.
- Для сохранения мутной атмосферы добавлена очень слабая неоднородная дымка в существующий shader поля (alpha до .012), без отдельной сплошной стеклянной поверхности. Это diffuse veil, не физическое размытие/refraction стекла. Сохранены плавающая сетка с уменьшенной opacity, её переливы и все эффекты Instagram.
- Тест field проверяет активный вариант по умолчанию; capsule тест запускается явно. Резервная копия: .migration-backups/before-field-with-haze-20261031/. Визуальная GPU-проверка не выполнена.

## Вариант 1: стеклянная капсула — 2026-10-31

- После проектора пользователь попросил первый вариант. Активно INSTAGRAM_PRESENTATION='capsule' в InstagramInstallation.js; доступны также 'projector' и 'field'. Создаётся только выбранный вариант. Старый boolean override сохранён для совместимости тестов.
- InstagramCapsule.js: скруглённая закрытая стеклянная оболочка с толщиной .04, transmission .98, IOR 1.33, FrontSide и корректными внешними/внутренними нормалями. Добавлены слабые отражения, графитовое основание со скосом и маленький индикатор. Луч проектора отсутствует. Плавающая сетка уменьшена до .9 для размещения внутри стекла; частицы и вращение прежние.
- Обратимая сборка, pause/reduced motion и disposal сохранены. validate-instagram-capsule/projector/installation/flow проходят. Внешний вид стекла и GPU-производительность не проверены; визуальная проверка остаётся невыполненной. Подробности: docs/instagram-capsule.md. Резервная копия предыдущего проектора: .migration-backups/before-instagram-capsule-20261031/.

## Экспериментальный проектор под Instagram — 2026-10-31

- Пользователь выбрал вариант 2 (проектор), с возможностью отката. InstagramProjector.js добавляет компактную тёмную металлическую платформу со скосом, верхней панелью и небольшим излучателем. Слабый голубой свет поднимается вверх и растворяется у частиц; это additive mesh, не новый свет всей сцены. Плавающая сетка и принятые эффекты Instagram сохранены.
- Прогресс появления платформы и включения света обратимо привязан к существующей сборке. Общие time/motion уважают hidden tab и reduced motion. Текст/кнопка и яркие кольца не возвращались. Геометрия/материалы освобождаются, общие металлические материалы — один раз.
- Быстрый откат: INSTAGRAM_PROJECTOR_ENABLED=false в InstagramInstallation.js отключает создание всего проектора и возвращает field-only вид. Резервные копии до эксперимента: .migration-backups/before-instagram-projector-20261031/.
- validate-instagram-projector, validate-instagram-installation (режим projector:false), validate-instagram-flow проходят. Production-сборка проверена; визуальная GPU-проверка не выполнена. Подробности: docs/instagram-projector.md. Публикация и push не выполнялись.

## Плавающая и менее заметная сетка — 2026-10-31

- По запросу пользователя opacity окружающего поля умножена на .45 (на 55% слабее). Добавлены плавные радиальные волны, небольшое закручивание, поперечное течение и вертикальная рябь самой геометрии. Все смещения непрерывны и выключаются через uMotion в reduced motion. Частицы и вращение Instagram не менялись. Резервная копия: .migration-backups/before-floating-soft-field-20261031/. Визуальная проверка не выполнена.

## Мерцающее треугольное поле вокруг Instagram — 2026-10-31

- Пользователь уточнил: сетка окружает знак, колба должна быть едва различимой и постоянно менять состояние. Сетка InstagramLattice отключена от runtime, перелив частиц сохранён. Вместо сплошной оболочки InstagramInstallation использует цилиндрическую сетку 96×32, 6144 треугольника, barycentric AA. Грани полностью прозрачны; прежний выраженный Fresnel и сплошные полосы убраны.
- Анимированная шумовая маска проявляет отдельные участки треугольных линий, световая волна меняет голубое свечение. Очень слабое радиальное дыхание, плавное затухание краёв по высоте. Сборка обратима, reduced motion и hidden tab останавливают движение. Кольца/основание/текст не возвращены, толщина, вращение и вихри знака сохранены.
- validate-instagram-flow и validate-instagram-installation проходят; последний дополнен геометрией/барицентрическими атрибутами поля. Production-сборка проверена. Визуальная GPU-проверка не выполнена. Подробности: docs/instagram-field.md. Резервная копия: .migration-backups/before-instagram-shifting-field-20261031/.

## Треугольная сетка и переливы Instagram — 2026-10-31

- По референсу пользователя добавлена полупрозрачная треугольная сетка поверх формы Instagram и движущийся голубой световой перелив на сетке/частицах. Новых колец, точек основания и текста нет. instagramSurfaces создаёт общую исходную геометрию для семплирования частиц и сетки; толщина и скорость прежние.
- InstagramLattice.js: TessellateModifier, barycentric wire shader с fwidth, прозрачные грани, depthWrite=false. 25 816 треугольников desktop / 21 072 narrow, один дополнительный draw call. Сетка использует livingOffset и offset ближайших частиц через spatial buckets, затухает при сильном cursor displacement и появляется к концу сборки. Это приближённая привязка поверхности, не динамическая триангуляция всех частиц.
- Перелив останавливается при reduced motion и скрытой вкладке. Ресурсы освобождаются destroy. validate-instagram-flow, validate-instagram-installation и validate-instagram-lattice проходят; production-сборка проверена. Визуальная GPU-проверка не выполнена. Документация: docs/instagram-lattice.md. Резервная копия: .migration-backups/before-instagram-lattice-20261031/.

## Только колба с Instagram — 2026-10-31

- По явному запросу пользователя удалены верхние/нижние дуги, основание с дополнительным кольцом, точечная сетка и пыль установки. InstagramInstallation создаёт только прозрачную оболочку. Сохранена обратимая сборка: оболочка, затем знак. Вращение, толщина, три вихря и цвет по скорости прежние.
- Удалён весь instagram-contact из HTML (кнопка, LET’S CONNECT, handle, инструкция), его CSS и обращения к contact в контроллере. Scroll hint скрыт только на SOCIALS. Общая навигация сайта сохранена. Это явное уточнение пользователя заменяет прежнее требование CTA в этой сцене.
- validate-instagram-flow.mjs проходит без contact DOM, validate-instagram-installation.mjs проверяет единственный shell, обратимость, disposal и отсутствие CTA. Визуальная GPU-проверка не выполнена. Резервная копия: .migration-backups/before-flask-only-20261031/.

## Сборка голографической установки Instagram — 2026-10-31

- Пользователь одобрил сценарий активации установки при приближении камеры. TODO: docs/instagram-installation-todo.md. InstagramInstallation.js управляет основанием/сеткой с радиальной волной, сборкой дуг, подъёмом верхнего кольца, оболочкой со сканирующей полосой и поздним появлением частиц. Добавлены мягкий halo основания, редкая пыль (240/120 points), световые импульсы и слабый отклик оболочки.
- Обратимый target assembly = smoothstep(nav.progress,.9,.999), скорость приближения к target .5/s. Полная сборка занимает минимум 2 s; этапы перекрываются. При уходе сборка идёт назад до нуля; reduced motion сразу показывает/убирает элементы, hidden tab приостанавливает обновления. Путь камеры не менялся. Контакт/курсор доступны после полного прибытия и сборки.
- Принятые толщина, вращение .48 rad/s, три локальных вихря и цвет по скорости сохранены. Новые ресурсы и обработчики освобождаются. validate-instagram-installation.mjs и validate-instagram-flow.mjs проходят, production-сборка проходит с прежним предупреждением о размере чанка. Визуальная GPU-проверка остаётся незавершённой (прежние ограничения IAB/Firefox); не считать её пройденной. Подробности: docs/instagram-installation.md.
- Резервная копия: .migration-backups/before-instagram-installation-20261031/. Публикация и push не выполнялись.

## Три локальные зоны вихря Instagram — 2026-10-31

- По запросу пользователя добавлены ещё две зоны, всего три. Разные фазы, скорости, радиальные колебания; вторая движется в обратную сторону. Радиусы влияния прежние .18–.72. Плавное объединение 1−(1−a)(1−b)(1−c) ограничивает суммарную силу единицей при пересечении. Восстановление участков и локальный цвет/свечение сохранены. Резервная копия: .migration-backups/before-three-instagram-vortices-20261031/. Визуальная проверка не выполнена.

## Локальный перемещающийся вихрь Instagram — 2026-10-31

- По уточнению пользователя автоматический вихрь действует только в мягкой локальной зоне. Центр движется в XY знака по орбите с меняющимся радиусом, захватывая рамку, линзу и точку. Маска равна нулю за радиусом .72, плавное ядро .18. Применена к compute curl/torque, procedural offset и свечению деформации; действует сквозь глубину знака.
- После ухода зоны spring/damping повышаются до 18/6.5, участок плавно восстанавливается. Курсор сохраняет самостоятельный отклик; толщина и скорость автоповорота прежние. Резервная копия: .migration-backups/before-local-instagram-vortex-20261031/. Визуальная GPU-проверка не выполнена.

## Усиление вихрей Instagram — 2026-10-31

- По запросу пользователя базовая curl-сила 2.2 → 5.2, локальное закручивание 3 → 6, damping 4.8 → 4.2. Поле меняется быстрее; постоянная процедурная примесь .18 → .32 и касательное смещение усилены. Возвращающая пружина 12 и ограничение offset сохранены. Скорость вращения и толщина не менялись. Резервная копия: .migration-backups/before-stronger-instagram-vortex-20261031/. Визуальная проверка не выполнена.

## Постоянные вихри, цвет по скорости и свечение — 2026-10-31

- По запросу пользователя velocity compute получает постоянную касательную curl-силу и локальное закручивание даже без курсора. Плотная форма удерживается существующими пружиной и damping; это ограниченная вихревая симуляция вокруг anchors, не полноценный fluid solver. В fallback остаётся небольшое постоянное процедурное движение.
- Vertex shader получает textureVelocity и предыдущие параметры деформации. Цвет зависит от суммы compute velocity и конечной разности procedural offset; общий поворот объекта исключён из скорости. Переход от синего к голубому/циану, emission при сборке и изменении/восстановлении формы. Новых фигур и переключения соцсетей не добавляли. Сохраняются толщина и .48 rad/s.
- validate-instagram-flow.mjs дополнен проверками previous-frame параметров и velocity sampler. GPU appearance не проверен; compute в тесте замокан. Документация: docs/instagram-vortex.md. Резервная копия: .migration-backups/before-instagram-vortex-speed-colour-20261031/.

## Вращение Instagram ещё вдвое быстрее — 2026-10-31

- По запросу пользователя INSTAGRAM_ROTATION_SPEED увеличена с .24 до .48 rad/s: полный оборот примерно 13.1 s. Проверка скорости обновлена. Резервная копия: .migration-backups/before-instagram-double-spin-20261031/.

## Толще Instagram и быстрее автоповорот — 2026-10-31

- По скриншоту вида сбоку увеличена глубина рамки: .19 → .48 (с bevel общая толщина .26 → .55), центрирована по Z. Линза растянута по Z ×2.2, точка ×1.8 перед surface sampling, поэтому normals соответствуют утолщённым поверхностям. Фронтальный XY-контур и размер отдельных частиц сохранены.
- Автоповорот .11 → .24 rad/s, оборот примерно 26 s. Скорость вынесена в INSTAGRAM_ROTATION_SPEED; baseline stirring использует ту же константу. Эпизодическая текучесть и pusher не менялись. Проверка скорости обновлена. Резервные копии: .migration-backups/before-instagram-depth-20261031/. Визуальная проверка не выполнена.

## Плотный Instagram и эпизодическая текучесть — 2026-10-31

- Пользователь отклонил постоянные раздельные вылеты: требуется прежний плотный знак, временами текучий и перемешивающийся. Независимые вылеты удалены, восстановлены .11 rad/s и фиксированный наклон без покачивания. Геометрия/число/размер частиц сохранены.
- В обычном состоянии только микродвижение .004. Раз в 16 s включается связное возмущение: fade in 5–7 s, активное до 9 s, fade out до 11 s. Касательное curl-поле, проходящая полоса и небольшой twist перемешивают/деформируют знак, затем исходный контур восстанавливается. Автоповорот больше не включает stirring; drag и pusher сохранены.
- Прочитан Awwwards case study Igloo: авторы описывают VDB-объёмы и вихревую симуляцию, но не публикуют solver. Наша реализация — процедурное приближение на поверхности, не их объёмный solver. Подробности/ограничения: docs/instagram-fluid.md, заменяет описание независимых вылетов в instagram-flow.md.
- Проверки фаз, плавности, исходного вращения, курсора, reduced motion, fallback и disposal проходят. Визуальная GPU-проверка остаётся невыполненной. Резервные копии: .migration-backups/before-instagram-fluid-20261031/.

## Хаотичные вылеты и ускоренное вращение Instagram — 2026-10-30

- По уточнению пользователя вместо одного общего плавного поля добавлены независимые вылеты частиц вдоль нормали с закручиванием в касательной плоскости и плавным возвратом. Длительность цикла 3–6 секунд, фазы и скорости индивидуальные; большую часть цикла частица остаётся возле поверхности. Граница цикла непрерывна по положению и скорости. Форма знака сохраняется за счёт несовпадающих фаз и ограниченного вылета.
- Автоповорот ускорен с .11 до .32 rad/s (оборот примерно 20 s), добавлено покачивание по X/Z. Drag усиливает движение. Нормали и seed доступны в physics через текстуры, поэтому pusher взаимодействует с текущими видимыми позициями. Старый круг от неподвижного курсора не возвращён; reduced motion и fallback сохранены.
- validate-instagram-flow.mjs проходит, включая совпадение нормалей/фаз compute и vertex, новую скорость вращения и освобождение normalTexture. Production-сборка проверяется перед завершением. GLSL/внешний вид в браузере остаются непроверенными из-за ранее установленного ограничения browser automation. Подробности: docs/instagram-flow.md.
- Резервные копии: .migration-backups/before-instagram-chaotic-flights-20261030/. Публикация и push не выполнялись.

## Живое перемешивание Instagram без круглого провала — 2026-10-30

- По запросу пользователя постоянное радиальное отталкивание заменено кистью по траектории движения курсора: подхват по направлению жеста, поперечные вихри и глубинное перемешивание, затем пружинное возвращение. Неподвижный курсор не прикладывает силу. История курсора хранится в мировых координатах, чтобы вращение знака не создавало искусственную скорость.
- Внутри знака постоянно движется curl-поле; при drag перемешивание усиливается с плавным затуханием. Поле работает в vertex shader и при отсутствии float render targets. HDR-подсветка смещения ослаблена, чтобы убрать яркий бело-синий ободок. Единый WebGL render loop и существующий Instagram CTA сохранены.
- validate-instagram-flow.mjs и production-сборка проходят. Проверены неподвижный курсор при вращении, первый hover, траектория кисти, затухание, drag, fallback, reduced motion, hidden tab, навигация и destroy. Тест compute использует заглушку: GLSL и внешний вид в браузере НЕ проверены. IAB не подключился к локальному серверу; Firefox automation остановлена из-за отсутствия поддержки URL policy. FPS не измерялся. Подробности: docs/instagram-flow.md.
- Резервные копии: .migration-backups/before-instagram-flow-20261030/. Публикация и push не выполнялись.

## Размер, скорость и мировые траектории; звёзды во всех разделах — 2026-10-30

- По запросу пользователя корабли уменьшены вдвое вместе с двигателями и шириной следа. Пересечение стартового кадра занимает 2.4 s вместо 3.6 s (скорость ×1.5). Интервал запусков остаётся 11 s, палитра и прямые диагонали сохранены.
- Система координат корабля фиксируется при запуске: последующий поворот камеры не переносит траекторию и не разворачивает полёт. Объект продолжает тот же путь за пределами исходного кадра до 8 s с затуханием в последние 0.8 s, позволяя следить за ним камерой. Центр следа закреплён в мире, к камере поворачивается только ширина ленты. При уходе с HOME корабли скрываются.
- PassingStars.js добавлен в общий World.update: редкие пролетающие звёзды со следами на HOME, у всех астероидов, SOCIALS и в переходах. Пул 12 объектов desktop / 8 narrow, два draw calls, без новых ассетов. Координаты и скорость фиксируются при появлении; камера меняет лишь проекцию. Звезда продолжает путь вне исходного кадра до плавного исчезновения; скрытая вкладка ставит время на паузу, reduced motion отключает слой.
- Проверки validate-ship-flybys.mjs и validate-passing-stars.mjs проходят: масштаб, скорость, прямолинейность, независимость от поворота и перелёта камеры, продолжение за кадром, жизнь следов, разделы сайта, пауза и освобождение ресурсов. Сборка проходит с прежним предупреждением о размере чанка. Подробности: docs/ship-flybys.md. Резервные копии: .migration-backups/before-world-flybys-20261030/.

## Прямые диагональные пролёты — 2026-10-30

- По рисунку пользователя дуги заменены двумя параллельными прямыми диагоналями по сторонам C3: сверху-слева и снизу-справа. След идёт по той же прямой, крен фиксирован. Расстояние между траекториями зависит от высоты видимой плоскости камеры для адаптивности.
- Интервал между началами пролётов увеличен вдвое: с 5.5 до 11 секунд. Продолжительность полёта, палитра и затухание следа сохранены.
- validate-ship-flybys.mjs расширен проверками прямолинейности и интервала 11 s. Резервные копии изменённых файлов: .migration-backups/before-straight-flybys-20261030/.

## Пролёты двух кораблей у C3 на HOME — 2026-10-30

- По запросу пользователя добавлены две уменьшенные GLB-модели из cortiz2894/ship-selection-page. Палитра ОБОИХ кораблей — красный, жёлтый и синий; распределение цветов разное. За каждым остаётся синий сужающийся и затухающий след. Пути моделей, точный upstream commit, SHA-256 и атрибуция: docs/ship-flybys.md.
- ShipFlybys.js подключён в World.js к общему render loop. Пролёты чередуются с интервалом 5.5 s; первый — через 2.2 s после готовности HOME. Полёт 3.6 s, след 1.05 s. На других разделах эффект скрыт, в скрытой вкладке время приостановлено, reduced motion отключает пролёты. Декоративная загрузка не блокирует основной LoadingManager. Материалы перекрашиваются в runtime, исходные GLB сохранены. Шейдерная подсветка касается только кораблей.
- node tools/validate-ship-flybys.mjs проверяет чередование, интервал, след, скрытие, паузу, reduced motion, четыре размера viewport и destroy. Проверка validate-idle-motion.mjs и сборка проходят с прежним предупреждением о размере чанка. Обе модели осмотрены в браузере на локальном превью; ошибок шейдеров нет. Производительность на реальном телефоне не измерялась.
- Резервная копия World.js и AGENTS.md перед установкой: .migration-backups/before-ship-flybys-20261030/. Публикация и push не выполнялись.

Последнее обновление: 2026-10-30.

## Переработка льда по замечанию пользователя — 2026-10-22

- Пользователь отклонил первый ASTEROID 04 как непохожий на референс: молочный гранёный кристалл с выступающими копиями и видимыми треугольниками. IceAsteroid.js переписан: цельный замкнутый объём из пересечения плоскостей со сколами по краям, сглаженными нормалями и многомасштабной фактурой. Отдельные кристаллы и нарисованные линии трещин удалены.
- Материал использует transmission=1, opacity=1 и FrontSide вместо наложения DoubleSide alpha-оболочек. IOR=1.31, толщина 1.35, поглощение и отражения PMREM. Процедурная карта bump/roughness 512px. За глыбой добавлена локальная холодная дымка, включённая в transmission buffer через opaque queue и CustomBlending; следует направлению камеры и скрыта вместе с объектом на HOME. Пустая глыба без персонажей.
- Вращение заменено мягким покачиванием вокруг начального ракурса, чтобы широкая сколотая сторона оставалась видна. Ресурсы новой дымки освобождаются destroy. Размер геометрии: 71 232 треугольника desktop / 24 320 mobile, проверены конечные positions/normals/UV. Production-сборка и validate-hologram.mjs проходят. Визуально проверены обычный viewport и 390×844; console error/warn отсутствуют. Фактический FPS на телефоне не измерялся.
- Резервная копия предыдущего IceAsteroid.js: .migration-backups/before-ice-rework-20261022/. Превью: C:/Users/lulu/Documents/ChatGPT/cyr3s/.ice-rework/ice-reworked.png.

## Четвёртый ледяной астероид — 2026-10-22

- По референсу пользователя добавлен ASTEROID 04: отдельная пустая полупрозрачная ледяная глыба без пингвина или другого персонажа. IceAsteroid.js создаёт вытянутую нерегулярную геометрию, микрорельеф, выступающие сколы и тонкие трещины; MeshPhysicalMaterial с transmission, IOR 1.31, объёмным поглощением и отдельным PMREM-окружением. Текстура микрорельефа процедурная 256px. Светлая студийная подложка референса не переносилась, космос сайта сохранён.
- Маршрут HOME → ASTEROID 01 → 02 → 03 → 04: остановки [0, .5, .75, .875, 1]. Первые три остаются тремя фрагментами основной планеты; четвёртый — самостоятельный объект после третьего. Только три цели передаются GPU-шейдеру фрагментов. Новый объект размещается отдельно по четвёртой цели, скрыт на HOME, имеет собственное медленное вращение и покачивание с паузой в скрытой вкладке/reduced motion.
- Добавлена шестая позиция rail (SOCIALS по-прежнему SOON), обновлены прогресс маршрута, клавиатурное End, scroll hint и панель ASTEROID 04 / EXPLORE. Панель следит за действительным центром нового объекта; EXPLORE остаётся заглушкой.
- Production-сборка, validate-three-asteroids.mjs, validate-hologram.mjs и validate-idle-motion.mjs проходят. Проверки расширены до четырёх остановок, обратного маршрута и четырёх подписей при пяти размерах viewport; ровно три исходных GLB-фрагмента по-прежнему проверяются отдельно. Стандартное предупреждение о размере JS-чанка сохраняется. В браузере проверен новый объект; FPS на телефоне не измерялся.
- Резервные копии: .migration-backups/before-ice-asteroid-04-20261022/.

## Убраны SYSTEM ACTIVE и M81 / SOURCES — 2026-10-22

- По скриншоту пользователя из index.html удалены правый статус с голубой точкой и раскрывающийся блок источников M81. Удалён связанный обработчик Escape из main.js, чтобы не обращаться к отсутствующему элементу. Исходная атрибуция сохранена в assets/backgrounds/ и резервной копии HTML.
- Резервные копии: .migration-backups/before-remove-status-sources-20261022/.

## Логотип на главной планете — 2026-10-21

- По запросу пользователя на HOME возвращён существующий объёмный бело-синий C3 из PlanetLogo.js: тёмное основание, тонкая синяя кромка и объёмные буквы. PlanetLogoMount.js размещает его по raycast на видимой стартовой стороне с учётом трансформаций импортированной модели и homeQuaternion. Знак прикреплён к Imported_Planet и вращается вместе с поверхностью; не является экранным overlay.
- Opacity и emission связаны с reveal вступления; знак скрывается при расколе вместе с основной планетой и возвращается в HOME. Ресурсы освобождаются существующим disposeModel. Исходные Blender/GLB не изменены.
- Проверены production-сборка, validate-idle-motion.mjs, validate-three-asteroids.mjs, отдельная проверка размещения, ориентации и вращения знака. HOME визуально проверен в браузере 1280×720, console error/warn отсутствуют. Превью: C:/Users/lulu/Documents/ChatGPT/cyr3s/.logo-work/home-logo.png. Резервная копия: .migration-backups/before-home-logo-20261021/. Остаётся стандартное предупреждение сборки о размере JS-чанка.

## Укороченные линии без точек — 2026-10-20

- Пользователь попросил не вести линии в центр астероида и убрать чёрную точку на конце. SVG-круг holo-anchor, его CSS и обновление координат удалены. Обе линии теперь обрываются со стороны соответствующей панели до центра камня; hologramConnector оставляет центральную область свободной и ограничивает длину смещения, чтобы не проходить сквозь саму панель. Привязка к покачиванию объекта и размещение двух плашек сохранены, EXPLORE по-прежнему заглушка.
- validate-hologram.mjs проверяет, что начала обеих линий отстоят от центра на всех пяти размерах экрана; проверка и npm run build проходят. Визуальная браузерная проверка не выполнена из-за прежнего browser security policy отказа.
- Резервные копии: .migration-backups/before-short-panel-leaders-20261020/.

## Две маленькие голографические панели — 2026-10-20

- Пользователь заменил большую панель на две минимальные: справа сверху только ASTEROID 01/02/03, слева снизу EXPLORE. Удалены технические подписи, схема, индикаторы и графики. Обе плашки остаются прозрачными с синим оформлением, лёгким плаванием и тонкими линиями к центру астероида; номер автоматически меняется между объектами.
- На уточнение пользователь явно ответил: EXPLORE пока заглушка. Реализован семантический anchor с href="#", aria-disabled=true, кликом без перехода/скачка страницы и доступным focus-оформлением. Ни внешних URL, ни дополнительных страниц или поведения не назначалось.
- AsteroidHologram/hologramLayout размещают название справа сверху (220/196×54), EXPLORE слева снизу (144×50), ограничивая обе панели рамками экрана. Остальная область не перехватывает drag; EXPLORE выделен как самостоятельный элемент. Панели скрываются в перелётах и HOME как ранее.
- validate-hologram.mjs проверяет расположение обеих плашек на пяти размерах, указатели, подписи всех трёх объектов и отсутствие перехода у заглушки. Проверка и npm run build проходят; стандартное предупреждение о JS-чанке сохраняется. Визуальная браузерная проверка не выполнена из-за прежнего browser security policy отказа.
- Резервные копии: .migration-backups/before-two-mini-panels-20261020/.

## Исправление указателя панели — 2026-10-20

- Пользователь написал «курсор сломан» и показал скриншот с кружком соединительной линии в пустоте рядом с астероидом. Исправлена найденная ошибка голографического указателя: искусственное смещение на условный экранный радиус убрано, маркер теперь стоит на проекции настоящего покачивающегося центра астероида. Конец линии у панели выбирает ближайшую точку её прямоугольника; добавлен короткий излом у края. Системный курсор и обработчики drag не изменялись.
- validate-hologram.mjs дополнен проверкой точного совпадения маркера с проекцией центра всех трёх объектов на пяти размерах экрана. Проверка и npm run build проходят; браузерная визуальная проверка не выполнена из-за прежнего browser security policy отказа.
- Резервные копии: .migration-backups/before-holo-anchor-fix-20261020/.

## Панель справа сверху — 2026-10-20

- По просьбе пользователя голографическая панель теперь размещается справа сверху от астероида. Автоматический перенос влево/под объект убран; на узких экранах положение ограничивается границами viewport. Плавание и линия к астероиду сохранены. В низком landscape-окне используется компактный вариант панели.
- Резервные копии: .migration-backups/before-holo-upper-right-20261020/.

## Синие голографические панели у астероидов — 2026-10-20

- Пользователь попросил убрать подписи снизу и добавить плавающую панель с привязкой к каждому астероиду; референс — прозрачный экран Lucy из Cyberpunk Edgerunners, но синий. Старый asteroid-caption и его CSS удалены; SceneNavigation больше не управляет нижней подписью. Вместо неё в index.html добавлен asteroid-hologram.
- Новый AsteroidHologram.js: прозрачная синяя панель с тонкой рамкой и срезанными углами, слабым стеклянным blur/scanlines, названием ASTEROID 01/02/03, номером фрагмента, схемой камня и индикатором связи. Декоративные данные не выдают вымышленные числовые показатели за реальные. SVG-линия с точкой связывает панель с текущим астероидом; это визуальная привязка, внешних ссылок/проектов не добавлено.
- Положение рассчитывается проекцией центра объекта через реальную камеру и учитывает ту же формулу покачивания, что GPU-шейдер. Обновление после world/camera в общем Experience.update, без отдельного таймера и render loop. Панель автоматически выбирает свободную сторону, при недостатке ширины компактно располагается ниже; не перехватывает drag/scroll. Плавно появляется у каждой остановки, скрывается между объектами, в гиперпереходе, HOME и когда объект за камерой. При reduced motion декоративное плавание панели выключено.
- node tools/validate-hologram.mjs проверяет все три панели, конечные координаты соединителя, слежение за покачиванием, скрытие за камерой/в переходе и размещение при 1440×900, 823×886, 390×844, 320×568, 844×390. Также проходят validate-three-asteroids.mjs, validate-idle-motion.mjs и npm run build; обычное предупреждение о размере JS-чанка остаётся. Визуальная браузерная проверка не выполнена из-за прежнего browser security policy отказа; FPS не измерялся.
- Резервные копии index.html, style.css, Experience.js, SceneNavigation.js и полного AGENTS.md: .migration-backups/before-holographic-panels-20261020/.

## Вращение главной планеты и живые астероиды — 2026-10-20

- Пользователь попросил вращать главную планету вокруг собственной оси и оживить астероиды. PlanetCore.update вращает HOME по локальной оси Y со скоростью 0.035 рад/с (оборот около трёх минут). CrackingShell синхронизирует этот угол в HOME; с началом раскола угол фиксируется, поэтому фрагменты соответствуют текущему ракурсу планеты. При возврате вращение продолжается.
- Для расчёта направлений и позиций маршрута используется matrixWorld модели, а не вращающегося меша body: вращение HOME не смещает астероиды и не меняет коридор. У исходных GLB узлы не имеют собственных transform, что проверено перед изменением.
- FractureMotion получил uIdleTime: три основных астероида независимо вращаются вокруг собственных центров/осей со скоростями 0.12, -0.085, 0.105 рад/с, с небольшими разными синусоидальными смещениями. Нормали и касательные вращаются вместе с геометрией. Idle добавляется через uArrange, поэтому не действует на собранную планету и не меняет сам прогресс скролла. Камера остаётся под контролем пользователя и маршрута. Новых мешей/проходов нет.
- Время движений обновляется только после интро и загрузки, с ограничением dt 64 мс. Скрытая вкладка и prefers-reduced-motion останавливают вращение/покачивание без скачка состояния.
- node tools/validate-idle-motion.mjs проверяет вращение HOME, совпадение угла оболочки, фиксацию при расколе, независимость координат маршрута от спина, idle clock, скрытую вкладку и reduced motion. Также проходят validate-three-asteroids.mjs, validate-cracking-shell.mjs и npm run build; обычное предупреждение о JS-чанке сохраняется. Фактическая браузерная GPU-анимация не проверена из-за прежнего browser security policy отказа; FPS не измерялся.
- Резервные копии PlanetCore.js, FractureMotion.js и полного AGENTS.md: .migration-backups/before-living-planets-20261020/.

## Коридор между тремя астероидами — 2026-10-20

- Пользователь попросил после гиперперехода подлетать к первому астероиду, затем повернуть камеру направо ко второму и налево к третьему. JourneyPath теперь строит пространственный коридор с двумя настоящими поворотами: первый астероид прямо на глубине 30; второй на 20 единиц дальше по направлению вправо на 55 градусов; третий на 24 единицы по направлению влево на 90 градусов относительно второго прохода. Все направления строятся в системе исходной камеры, поэтому сценарий сохраняется после вращения HOME.
- У каждого астероида собственное направление подхода и позиция камеры. Между остановками первые 18% участка камера остаётся на месте и начинает смотреть в следующий проход; затем плавно летит по дуге с боковым отступом. Наведение заканчивается к 30% участка. Коридор задаётся маршрутом в космосе, без дополнительных стен или новых фоновых ассетов.
- Сохранены остановки 0.50/0.75/1, осмотр вращением на каждой, обратный скролл, reduced motion, гиперпереход и медленное растрескивание/разлёт. Resize учитывает отдельное направление подхода к каждому астероиду. Модели и материалы не менялись.
- node tools/validate-three-asteroids.mjs дополнен проверками положения второго справа и третьего слева относительно предыдущего взгляда, а также поворота перед началом движения. Проверки проходят: минимальный зазор камеры от центров астероидов desktop 4.065, mobile 5.755. node tools/validate-cracking-shell.mjs и npm run build также проходят; обычное предупреждение о JS-чанке сохраняется. Фактический браузерный вид не проверен из-за прежнего browser security policy отказа; FPS не измерялся.
- Резервные копии JourneyPath.js, SceneNavigation.js, теста и полного AGENTS.md: .migration-backups/before-asteroid-corridor-20261020/.

## Более медленный разлёт — 2026-10-20

- По просьбе пользователя разлёт 30 обломков чуть замедлен: фаза release продлена с 0.42–0.72 до 0.42–0.76, множитель дистанции уменьшен с 85 до 65, вращение замедлено примерно на 17%. Появление трещин, быстрый отклик скролла, синие сколы и гиперпереход сохранены. Разлёт по-прежнему управляется скроллом и обратим.
- Резервные копии CrackingShell.js и полного AGENTS.md: .migration-backups/before-slower-fragments-20261020/.

## Разные неровные обломки и синие горячие сколы — 2026-10-20

- Пользователь попросил убрать одинаковые обломки, добавить природные неровности и синее свечение на сколах. Экспортёр 30 частей теперь использует нерегулярное размещение исходных областей (детерминированный seed jitter 0.20 с минимальным расстоянием между seeds); площади исходных участков различаются. Каждому обломку заданы собственные размер, пропорции трёх осей, вмятина и асимметричный сдвиг, усилены низкочастотные выступы, гребни и зерно. Повторение трёх готовых форм убрано. Размер частично связан с площадью исходного участка. Наружная поверхность собранной планеты/UV сохраняются.
- Тангенциальный рельеф внутренних стенок усилен с 0.038 до 0.050; обе стороны разлома по-прежнему совпадают при сборке. Новый desktop GLB 10 979 020 байт, mobile 8 566 500. По-прежнему 30 закрытых частей, два примитива, положительные исходные/конечные объёмы. Отдельные три основных GLB не менялись.
- RockSurface.js получил необязательный параметр glow. На новых сколах CrackingShell и на внутренних поверхностях трёх основных астероидов он включён: процедурные голубые прожилки и горячие пятна поверх серой каменной основы; свечение добавляется после нейтрализации освещения, поэтому сохраняет синий цвет. Наружная кора сохраняет исходные синие трещины. Старый neutral-режим остаётся для неиспользуемых CrumblingChips и проверок. Дополнительных мешей или draw calls нет; вспышка взрыва отключена как ранее.
- node tools/validate-cracking-shell.mjs расширен проверками различия объёмов/площадей и синего шейдера только на срезах; он и node tools/validate-three-asteroids.mjs проходят. npm run build проходит с обычным предупреждением о JS-чанке. Формы осмотрены отдельным Blender-рендером design/previews/natural-shards-geometry-preview.png; это проверка геометрии в нейтральном материале, НЕ браузерный скриншот и НЕ визуальная проверка нового GLSL-свечения. Браузерная проверка остаётся недоступной из-за прежнего browser security policy отказа; FPS не измерялся.
- Резервные копии всех заменённых моделей, исходников, тестов и полного AGENTS.md: .migration-backups/before-natural-blue-shards-20261020/.

## Сначала растрескивание, затем разлёт на 30 частей — 2026-10-20

- Последний запрос: планета должна сначала раскалываться, потом разлетаться на астероиды; количество пользователь оставил на усмотрение. Выбраны 30 настоящих частей поверхности во время разрушения, затем остаются три основных астероида для прежнего маршрута. Световой взрыв не возвращён.
- Новый CrackingShell.js и GLB planet-cracking-shell(.mobile): отдельная замкнутая модель на 30 кусков, построенная из тех же UV/поверхности и карты трещин. Desktop 10 907 908 байт, mobile 8 517 436; по два mesh-примитива/материала, а не 30 draw calls. Используются общие текстуры исходного runtime, исходный .blend не изменён. Экспортёр tools/blender/build_cracking_shell.py. Основные три GLB астероидов сохранены.
- Первый этап локального прогресса разрушения 0–0.38: куски слегка раздвигаются (до 7.5% смещения их центров), без вращения, морфинга или отлёта; получается сеть открывающихся щелей. 0.38–0.42 короткая пауза между фазами. Только 0.42–0.72 начинается вращение, превращение в компактные камни и ускоренный радиальный разлёт. Весь эффект обратим и вычисляется GPU без перестройки вершин на CPU.
- PlanetCore грузит модель через общий LoadingManager и дожидается всех ассетов перед prepareFractures. Цельная планета видна только в нулевом прогрессе; 30 частей — до 0.78 локального прогресса; затем под полным гипертуннелем переключается на прежние три основных астероида. Гиперпереход, остановки и reduced motion сохранены. Старые 24 дополнительных CrumblingChips в runtime больше не создаются: разлёт теперь состоит из настоящих 30 фрагментов оболочки.
- node tools/validate-cracking-shell.mjs проверяет 30 ID, положительные объёмы, два примитива, отдельную фазу трещин перед разлётом, обратимость и связи шейдера. node tools/validate-three-asteroids.mjs проверяет прежний маршрут, мгновенный выход из остановок малыми wheel-движениями, отсутствие вспышки и reduced motion. Обе проверки и npm run build проходят. Геометрия стадии трещин осмотрена отдельным Blender-рендером design/previews/cracking-shell-preview.png (НЕ скриншот сайта). Браузерная GPU-анимация не проверена из-за прежнего browser security policy отказа. FPS не измерялся.
- Резервная копия PlanetCore.js и полного AGENTS.md: .migration-backups/before-crack-then-release-20261020/.

## Удаление визуального взрыва и исправление отклика скролла — 2026-10-20

- Последний запрос пользователя: убрать эффект взрыва планеты. Из HyperShift.js удалены подключение Supernova.js и вызов stellarExplosion; flash всегда равен 0. Вспышка, плазменная оболочка, ударное кольцо, лучи и искры больше не рисуются. Supernova.js сохранён как неиспользуемый исходник, в bundle не включается. Разлёт частей, гиперпереход и три астероида сохранены.
- Предыдущее обращение пользователя касалось задержки скролла. Найдена реальная мёртвая зона: advance притягивал любое движение в пределах 0.018 обратно к остановке. Теперь остановка захватывается только при пересечении, а минимальный ввод колеса/тачпада позволяет сразу её покинуть. Сглаживание ускорено с коэффициента 8 до 18. Эта правка завершена и сохранена.
- Проверки расширены: реальные wheel-события с deltaY=1 выходят из HOME и астероидов в обе стороны, накапливаются, применяются в ближайшем кадре; пересечение остановок и обратный маршрут сохранены. Дополнительно flash проверяется на 0 по всему маршруту. node tools/validate-three-asteroids.mjs и npm run build проходят. Браузерная проверка по-прежнему не выполнена из-за прежнего отказа browser security policy.
- Копии перед правками: .migration-backups/before-scroll-response-20261020/ и .migration-backups/before-remove-supernova-20261020/.

## Взрыв сверхновой по пяти референсам — 2026-10-20

- Пользователь прислал изображения звёздных взрывов и попросил заменить простой голубой импульс эффектом такого типа. Новый Supernova.js содержит процедурный GLSL: бело-голубое ядро с ореолом, расширяющаяся неоднородная плазменная оболочка с нитями, редкие тёплые участки, наклонённое эллиптическое ударное кольцо, световые лучи/блики, слабые противоположные струи и искры выброса. Это стилизация по референсам, не использование самих фотографий как текстур.
- Эффект встроен в прежний HyperShift ShaderPass, без новых текстур, мешей или проходов. Излучение накладывается через экспоненциальную световую композицию. Ветвь со сверхновой выполняется только при uFlash > 0.0001. Огибающая вспышки расширена: появление 0.003–0.02, максимальная яркость до 0.10, затухание до 0.245; затем начинается прежний гиперпереход. Геометрия планеты, разлёт кусков и три астероида сохранены. Всё обратимо и связано со скроллом; reduced motion выключает эффект.
- node tools/validate-three-asteroids.mjs и npm run build проходят (обычное предупреждение о JS-чанке). CPU-превью тех же уравнений для трёх стадий осмотрено: design/previews/supernova-equations-preview.png. Это отдельный расчёт уравнений, НЕ скриншот сайта и НЕ проверка GPU-компиляции. Фактический браузерный вид остаётся непроверенным из-за прежнего browser security policy отказа; FPS не измерялся.
- Резервная копия предыдущего HyperShift.js и полного AGENTS.md: .migration-backups/before-supernova-20261020/.

## Мини-взрыв и гиперпереход к астероидам — 2026-10-20

- Новый сценарий пользователя заменяет спокойное разделение: первый скролл — небольшой световой импульс, вращающийся разлёт частей за экран, дальнейший скролл — гиперпереход и просмотр тех же трёх астероидов.
- Единый обратимый прогресс сохраняется. До 0.26 камера стоит на месте. FractureMotion получает отдельные uBurstTargets (точки далеко за границами кадра), uBurst и uSpin. После короткого безопасного раскрытия части одновременно вращаются, обкалываются и разлетаются; финальная расстановка выполняется под полным гипертуннелем. По-прежнему используются исходные три части GLB; модели и .blend не менялись.
- CrumblingChips: 24 увеличенных временных каменных скола, усиленные вращение и разлёт; они сохраняют размер во время полёта и исчезают в конце. Один instanced draw call; покадровой перестройки геометрии нет.
- JourneyPath строит три точки разлёта в плоскости камеры с размером, рассчитанным по FOV/aspect/дистанции. Астероиды размещены дальше: глубина 30/44/58 мировых единиц относительно направления старта. Остановки прежние: 0.50/0.75/1. Можно вращать выбранный астероид и вернуться HOME.
- Новый HyperShift.js и ShaderPass после bloom: короткий голубой импульс, радиальное растяжение сцены, звёздные полосы и тёмно-синий туннель. Полный туннель на прогрессе 0.29–0.39 скрывает перемещение частей от точек разлёта к астероидам. Эффект выключается к 0.47; pass disabled при нулевых эффектах. Всё зависит от скролла, без самостоятельного продолжения. Reduced motion отключает вспышку, туннель и разлёт, переключает те же точки просмотра.
- node tools/validate-three-asteroids.mjs проходит: выход точек разлёта за кадр desktop/mobile, конечные матрицы сколов, шейдерные связи, оболочка гиперперехода, camera clearance, возврат HOME и reduced motion. Production-сборка проходит (обычное предупреждение о размере чанка). Фактическая браузерная анимация и GPU-компиляция нового эффекта визуально не проверены из-за прежнего browser security policy отказа. FPS не измерялся.
- Резервные копии изменённых исходников, проверок и полного AGENTS.md: .migration-backups/before-burst-hypershift-20261020/.

## Неровные разломы по рисунку ассета — 2026-10-20

- Пользователь попросил сделать разделение менее ровным, желательно по существующим вырезам/трещинам. Экспортёр build_eroding_asteroids.py теперь берёт 5 проб emission вдоль каждого общего ребра, а не только центры полигонов. Это помогает находить узкие трещины между центрами граней; weighted watershed с умеренной пространственной вариацией стоимости даёт более нерегулярные границы. Это приближение текстуры, не точное геометрическое совпадение каждой трещины.
- Внутренние стенки имеют многомасштабный тангенциальный рельеф (амплитуда поля 0.038 в исходных единицах), затухающий к коре и ядру. Одна функция координат используется по обеим сторонам разлома: края совпадают при сборке. Наружная поверхность и её UV сохранены. Исходный .blend не менялся; runtime планеты не заменялся.
- Обновлены только два GLB фрагментов и их JSON, а также экспортёр. Desktop 6 910 292 байт, mobile 5 123 876; поверхность остаётся 30 720 треугольников, стенки 12/6 сегментов. Дополнительные вершины/размер обусловлены рельефными нормалями стенок. По-прежнему 3 основных части, прежние этапы раздвижения/поворота/обкалывания и маршруты. Покадровой перестройки геометрии нет.
- Экспорт проверяет закрытые рёбра, положительный объём исходных и конечных форм, нормали. node tools/validate-three-asteroids.mjs и npm run build проходят, стандартное предупреждение о размере JS-чанка остаётся. Разломы осмотрены отдельным Blender-рендером design/previews/rough-fracture-preview.png; это не скриншот сайта. Браузерная анимация не проверена из-за ранее полученного отказа browser security policy; FPS не измерялся.
- Резервная копия предыдущих моделей, экспортёра и полного AGENTS.md: .migration-backups/before-rough-fractures-20261020/.

## Поэтапное разделение без раннего вращения — 2026-10-20

- Пользователь выбрал вариант 1 после скриншота с наложением: сначала раздвинуть части, затем вращать и обкалывать, после этого полёт камеры.
- FractureMotion.fracturePhases разделяет единый обратимый прогресс раскола: 0–0.32 радиальное раздвижение центров до 4 исходных радиусов центра; 0.36–0.54 поворот; 0.56–0.76 превращение в астероиды и сколы; 0.80–1 расстановка на маршруте. Все части открываются синхронно без старых задержек, которые вызывали пересечения. CrumblingChips использует те же фазы и центры.
- assignShardTargets выбирает из 6 соответствий исходных частей трём остановкам то, которое даёт наибольшее минимальное расстояние между траекториями. Выбор вычисляется один раз при начале маршрута в локальных координатах модели. Это также убирает пересечения после предварительного вращения HOME. Геометрия и текстуры не менялись.
- JourneyPath удерживает позицию и направление камеры до общего прогресса маршрута 0.32; раскол завершается к 0.30. После паузы камера подходит к первому астероиду на 0.50; следующие остановки 0.75 и 1 сохранены. Обратный скролл повторяет этапы в обратном порядке.
- node tools/validate-three-asteroids.mjs проходит: порядок фаз, ожидание камеры, зазоры для поворота и движения между остановками на desktop/mobile GLB при 100 исходных ракурсах и трёх масштабах, возврат, отсутствие autoplay и reduced motion. npm run build проходит, остаётся стандартное предупреждение о размере JS-чанка. Фактическая браузерная анимация визуально не проверена: ранее browser security policy отказала в доступе; этот отказ не обходили. FPS не измерялся.
- Резервные копии исходников и полного AGENTS.md: .migration-backups/before-phased-separation-20261020/.

## Обкалывание трёх частей и каменные срезы — 2026-10-20

- По новым скриншотам пользователь отклонил три цельные дольки с тёмно-синими радиальными срезами. Основных объектов по-прежнему ровно 3, но после раскола они постепенно превращаются в неровные компактные астероиды; края обкалываются временными мелкими сколами.
- Новые GLB: planet-eroding-shards.glb (5 241 036 байт), planet-eroding-shards-mobile.glb (4 356 684). Атрибуты _ASTEROID_POSITION / _ASTEROID_NORMAL задают конечную геометрию и нормали; стенки дополнительно разбиты на 12 / 6 сегментов, чтобы убрать длинные веерные плоскости при преобразовании. Конечные формы проверены на положительный объём, нормали и компактный силуэт вокруг каждого центра. Исходный planet.blend не изменялся.
- RockSurface.js: срезы и сколы — матовый нейтральный серый камень с процедурным объёмным зерном и микрорельефом. Эмиссия срезов чёрная, интенсивность 0; широкая синяя окраска от освещения подавлена десатурацией. Синие светящиеся трещины остаются только на исходной наружной коре. UV-растяжение на срезах не используется.
- FractureMotion.js сохраняет первый раскол, затем uErode плавно меняет позиции/нормали дольки в астероид. CrumblingChips.js создаёт 24 временных скола (по 8 у каждого астероида) одним InstancedMesh; они появляются у краёв, отлетают и уменьшаются. Их движение синхронизировано с поворотом и задержкой соответствующего большого куска. В финальном состоянии остаются 3 основных астероида. Обратный скролл полностью возвращает исходную форму; reduced motion пропускает разлёт и обкалывание.
- Сохранён последовательный маршрут просмотра трёх частей, стартовый размер/ракурс и принятый свет. Модель фрагментов использует два материала/примитива; сколы добавляют один draw call только во время обкалывания. GPU-вершины не перестраиваются каждый кадр, текстуры наружной поверхности общие.
- Проверки: node tools/validate-three-asteroids.mjs и npm run build проходят. Проверяются три ID, положительные объёмы/нормали конечной формы, компактность астероидов вместо конусов, конечные матрицы сколов, нулевая эмиссия камня, шейдерные связи, прямой/обратный маршрут, отсутствие autoplay и reduced motion. Финальные формы осмотрены отдельным Blender-рендером: design/previews/asteroid-geometry-preview.png; это НЕ скриншот сайта. Визуальная проверка фактической браузерной анимации остаётся недоступна из-за предыдущего отказа browser security policy. FPS на устройстве не измерялся.
- Экспортёр: tools/blender/build_eroding_asteroids.py. Резервная копия перед обновлением: .migration-backups/before-asteroid-erosion-20261020/.


## Ровно три астероида и последовательный просмотр — 2026-10-20

- Последнее уточнение пользователя заменяет эксперимент с 180 desktop / 96 mobile фрагментами: планета теперь распадается ровно на 3 части на любом экране. Это те же три части исходной поверхности из assets/planet.blend, не три дополнительных объекта. Самостоятельный Asteroid.js больше не создаётся; исходные файлы прежнего эксперимента сохранены, но не подключены.
- Три закрытых объёмных фрагмента построены с учётом emission-карты трещин, сохраняют внешние UV, каменную фактуру и синие трещины. Границы направляются weighted watershed по карте свечения; это приближение рисунка текстуры, не гарантия совпадения всех краёв с каждой трещиной. Внутренний радиус уменьшен до 0.055, поэтому части имеют глубокие цельные срезы. Проверены замкнутость каждого ребра и положительный объём каждого куска.
- Runtime: public/models/planet-runtime.glb (5 237 048 байт) и planet-three-shards.glb (11 249 124) / planet-three-shards-mobile.glb (2 774 332). В каждом варианте ровно 3 ID: 0, 1, 2. Фрагменты объединены по двум материалам в два mesh-примитива; GPU-шейдер FractureMotion.js перемещает те же три куска к трём заданным центрам, без CPU-перестройки вершин. Общие текстуры берутся из материала планеты. Старые кольца и отдельные мелкие орбитальные обломки не отображаются.
- Единый обратимый прогресс: 0 HOME, 0–0.30 раскол, 0.50 ASTEROID 01, 0.75 ASTEROID 02, 1 ASTEROID 03. JourneyPath.js задаёт плавные подходы и обход выходящего астероида. На остановках доступно вращение камеры вокруг выбранного куска. Скролл/вертикальный touch ведут по маршруту; горизонтальный touch вращает вид на остановках. Rail содержит HOME и три активных астероида, SOCIALS пока SOON. Обратный скролл собирает планету. Reduced motion переключает виды без пролёта и разлёта.
- Ранее пользователь отменил увеличение планеты вдвое: прежний размер восстановлен. Стартовый ракурс сохранён (pitch=-0.12, yaw=2.15). Цвет поверхности исходный, только свечение трещин приведено к Config.colors.cyr3sBlue с сохранением яркости карты. Свет от большой галактики и мягкое заполнение сохранены.
- Проверка: node tools/validate-three-asteroids.mjs. Проверяет ровно три ID в обоих GLB, метаданные закрытых тел, три точки просмотра, возврат и сборку, отсутствие autoplay при остановке скролла, reduced motion, framing desktop/mobile и зазор камеры от центров астероидов. Production-сборка успешна. Визуальная браузерная проверка новой версии не выполнена: инструмент отказал в доступе к локальной вкладке по browser security policy. Не отмечать её как пройденную. FPS на реальном устройстве не измерялся.
- Экспортёр: tools/blender/build_planet_three_shards.py (--source public/models/planet-imported.glb --output <папка>, --mobile для облегчённого варианта). Оригинальный planet.blend не перезаписывался. Резервная копия перед заменой: .migration-backups/before-three-asteroids-20261020/.


## Стартовый ракурс и масштаб планеты — 2026-10-20

- По последнему скриншоту настроен стартовый orbit: pitch=-0.12, yaw=2.15, roll=0 (YXZ), Config.camera.homeOrbit. Светлая сторона видна при входе, большая галактика остаётся за камерой. HOME и логотип возвращают в этот же ракурс, resize сохраняет пользовательский поворот.
- Только Imported_Planet увеличена ровно в 2 раза относительно предыдущего масштаба; окружающие частицы не масштабировались. Базовый framingRadius=1.65 отделён от физического радиуса: камера не отодвигается вслед за увеличением. Контур Eclipse подгоняется к фактическому bounding sphere импортированного меша после загрузки.
- Промежуточные уточнения пользователя: кольца удалены из runtime с освобождением геометрии/материала, но остаются в исходном GLB/Blend. Синий tint был отменён — используются исходные материалы. Добавлен HemisphereLight для мягких теней. Основной белый свет теперь направлен от homeCornerPosition большой M81, обновляется при resize и не зависит от вращения камеры; key=3.2, fill=1.15, blue rim=1.1, с общим reveal интро.
- Сборка успешна. Резервная копия перед изменением камеры/масштаба: .migration-backups/before-start-camera-scale-20261020/.

## Импорт assets/planet.blend вместо обеих планет — 2026-10-20

- Последний запрос заменяет предыдущую планету из трёх блоков. В runtime теперь одна модель из assets/planet.blend: центральная Icosphere, процедурные спиральные кольца Vert и частицы Vert.001. Старая HOME, дополнительный C3 и NEXUS больше не создаются; ProjectPlanet.js и FracturedPlanet.js остаются как неиспользуемые исходники. Перелёт HOME ↔ NEXUS отключён, PROJECT 1 отмечен SOON, подпись NEXUS и SCROLL убраны. Вращение камеры мышью и возврат в стартовый ракурс сохранены.
- Исходный planet.blend (74 284 165 байт) не перезаписывался. Экспорт выполнен Blender 5.2.2 LTS в отдельном background-процессе с --disable-autoexec, без изменения открытой пользовательской сцены. Резервные копии заменённых файлов и AGENTS.md: .migration-backups/before-planet-blend-20261020/.
- public/models/planet-imported.glb: 11 283 556 байт, 172 612 треугольников, три mesh-примитива; все изображения встроены, внешних зависимостей нет. public/models/planet-imported.json содержит камеру источника и статистику. Исходные Geometry Nodes вычислены при экспорте; профиль тонких колец уменьшен с 32 до 6 граней, малые камни — с 80 до 20 треугольников. Планета сохраняет исходные 5120 треугольников; её процедурные цвет, emission и tangent normal запечены в карты 2048/1024/2048. Цвет свечения колец запечён в COLOR_0. Blender volume Cube, камера и источник света не экспортируются; космический фон сайта сохранён. Фотометрическое совпадение рендера Blender не гарантируется.
- GLTFLoader связан с существующим LoadingManager, интро запускается после загрузки GLB и карт. EclipseIntro теперь проявляет импортированные материалы, без старой сборки из трёх кусков. Ракурс модели учитывает положение/up камеры из исходной сцены. GPU-ресурсы освобождаются при destroy.
- Проверены структура GLB, отсутствие ссылок на внешние изображения/буферы, production-сборка, отображение и вращение в браузере, мобильная композиция. FPS на реальном телефоне не измерялся. Экспортёр: tools/blender/export_imported_planet.py; проверка: python tools/validate_imported_planet.py.


## Главная планета из трёх цельных блоков — 2026-10-20

- По запросу пользователя HOME заменена на крупную минеральную планету из трёх самостоятельных объёмных блоков. Два неровных разлома, внешняя кора, толстые срезы и внутренняя поверхность создаются в Three.js; исходные Blender/GLB не изменялись. Код: FracturedPlanet.js и PlanetCore.js. Историческая hex-оболочка сохранена в HexShell.js, но больше не подключена к HOME.
- Во вступлении те же три блока сходятся в сферу за существующие 4.4 секунды; reduced motion сразу показывает результат. Планета занимает около 80% высоты desktop-кадра, C3 уменьшен относительно сферы. Вращение мышью и маршрут HOME ↔ NEXUS сохранены. Старые отдельные hex-плиты, scanner и лучи из отверстий заменены новой конструкцией. Фон и загрузчик не менялись.
- Геометрия создаётся один раз: 238 192 треугольника / 20 draw calls новой оболочки desktop; 79 792 / 20 при стартовом viewport уже 768px. Это бюджеты модели, не всей сцены и постобработки. Мелкие выступы и сервисные элементы используют InstancedMesh, общие материалы и одну mipmapped карту микрорельефа 512px / 256px. Наведение проверяется максимум примерно 11 раз в секунду по трём поверхностям. Ресурсы освобождаются в destroy.
- setSeparation(progress) даёт обратимое разделение без пересоздания геометрии. Dev-превью разложенной модели: /?planet=parts (только Vite dev). Привязка трёх блоков к отдельным секциям скролла и индивидуальное управление каждым блоком ещё НЕ реализованы. Текущий этап — сама планета и её сборка.
- Проверены конечные координаты/нормали, направление внешних нормалей и бюджеты обеих версий: node tools/validate-fractured-planet.mjs. Production-сборка успешна. Проверены собранная планета, раздельные блоки, HOME ↔ NEXUS и мобильная композиция 390×844; ошибок консоли/WebGL не обнаружено. FPS на реальном телефоне не измерялся.


## Актуальная версия после переноса — 2026-10-14

По явному запросу пользователя текущий сайт полностью перенесён из cyr3s_com_sec в C:\Users\lulu\Documents\Projects\cyr3s. Дальше работаем в cyr3s. Данные ниже с более ранними датами описывают историю и не заменяют этот текущий статус.

- Активный стек: JavaScript ES modules, Vite 6.4.4, Three.js 0.170.0; зависимости и lockfile перенесены из cyr3s_com_sec. Точка входа src/main.js. Старый TypeScript runtime архивирован; исходные Blender/GLB, assets, design и tools сохранены.
- По запросу 2026-10-15 загрузчик обновлён по референсу TELETECH: чистый чёрный экран, компактный синий процент и растущая линия в центре, бело-синий glitch, технические метки по краям и CYR3S.com снизу. Прогресс связан с LoadingManager и сглажен; 100% только после готовности ассетов и первого кадра. Затем прежний Eclipse intro 4.4 s: его код и тайминги не менялись. Coordinates / CONNECTED и частицы загрузчика удалены. По уточнению пользователя полоса и цифры смешиваются через difference: в точке пересечения синие штрихи становятся чёрными, создавая полый срез; толщина полосы 4px. Пересечение визуально проверено при 64%; статическое превью design/previews/loading-intersection.html. Обработаны ошибка/тайм-аут, retry и reduced motion. Проверены сборка, переход к HOME и композиция 390×844 в браузере; ошибок консоли не обнаружено. SKIP INTRO удалён. Прозрачный SVG CYR3S.com, RGB glitch, настоящий объёмный C3 на домашней планете.
- По запросу пользователя 2026-10-14 фон космоса и HTML изменён на чистый чёрный (#000000); синее свечение объектов и звёзды сохранены.
- По уточнению пользователя 2026-10-15 M81 размещена на противоположной стороне системы, за стартовой камерой: (-8, -18, 105) на широком экране и (4, -18, 105) на узком после сдвига левее 2026-10-15. Диск развёрнут к центру системы (rotation Y = PI). На стартовом HOME M81 не видна; клиент открывает её, поворачивая камеру вокруг планеты. Небольшое смещение вправо-вниз сохранено для противоположного ракурса. По позднему уточнению за планетами добавлена отдельная небольшая художественная галактика без астрономического имени; на HOME видна примерно её четверть в верхнем правом углу. M81 по-прежнему на противоположной стороне. Слои, вращение, параллакс и появление планеты сохранены. Проверены сборка, отсутствие M81 на стартовом экране и её появление после drag камеры при 1440×900; ошибок консоли нет.
- По запросу 2026-10-15 добавлена сине-белая туманность вокруг M81: три полупрозрачных процедурных слоя с масштабом 1.45–2.09 на разных глубинах, облака следуют яркости рукавов и мягко растворяются за их краями. Туманность расширена до масштаба 1.45–2.09. Вариант alpha 0.085 с нелинейным спадом оказался слишком слабым по оценке пользователя; исправлен 2026-10-15: alpha 0.20, более позднее плавное затухание от радиуса 0.46 до 1.08, снижено ослабление внешних слоёв, поднята плотность вне ярких рукавов. По следующему уточнению туман у ядра ослаблен отдельной радиальной маской: 8% плотности в центре с плавным восстановлением до полной на радиусе 0.36; внешние облака сохранены. Сборка после этой правки успешна. Туманность снова видна и широко рассеивается; итог визуально проверен поворотом камеры при 1440×900, ошибок WebGL/консоли нет. Ранее alpha был 0.48. Сборка после правки успешна. Эффект привязан к диску M81; использует его вращение, общий reveal интро и приостанавливаемое время. Туманность от планеты удалена по уточнению пользователя. Ресурсы освобождаются существующим dispose M81; новые текстуры не добавлены. Проверены production-сборка и ракурс M81 при повороте камеры в браузере; ошибок/предупреждений консоли нет. Скругление 15% ещё не применено: элемент для него пользователем не уточнён.
- По выбору пользователя 2026-10-15 система CYR3S находится в художественной атмосфере окраины Млечного Пути. Добавлен MilkyWay.js: окружающая сфера радиуса 145 с частично видимым наклонённым рукавом, Dark Navy Blue пылью, тёмными просветами и мелкими звёздными скоплениями (до 4800 точек, 2800 при запуске на узком экране). Первоначальная круговая маска затемнения за C3 создавала впечатление ореола вокруг планеты и была отклонена пользователем. Маска удалена: теперь используется широкое асимметричное затемнение по направлению, рукав и пылевой фон расширены, минимальная плотность облаков повышена для связного окружения. Чёрный фон сохранён. Окружение закреплено в мировых координатах, использует общий reveal Eclipse и общий render loop, не анимируется само по себе, имеет dispose ресурсов. Новые фотографии/текстуры не добавлены; это художественная среда, не астрономическая реконструкция. M81 сохранена отдельной далёкой галактикой на противоположной стороне, видна при повороте камеры. Интро планеты не изменено. Проверены production-сборка, HOME, поворот к M81 и композиция 390×844; ошибок консоли/WebGL нет. Производительность на реальном телефоне не измерена.
- Последнее уточнение композиции 2026-10-15: пользователь запросил туманность за планетой почти на весь экран и отдельную меньшую далёкую галактику, видимую лишь на четверть у края, как на приложенном фото. MilkyWay расширен до полноэкранного неоднородного Dark Navy фона; кольцевой маски и привязки дыма к планете нет. Добавлен DistantGalaxy.js — художественная безымянная спиральная галактика 54×44 в плоскости Z=-135, центр адаптивно расположен на верхнем правом краю стартового кадра. Позиция сохраняется при orbit; при повороте можно открыть остальную часть галактики. M81 и её существующие эффекты оставлены с противоположной стороны. Интро не изменено. Проверены production-сборка, HOME при 1440×900 и 390×844; ошибок WebGL/консоли нет.
- По последнему запросу 2026-10-15 полноэкранная туманность MilkyWay отключена (sky.visible=false). Звёзды окружения, DistantGalaxy, M81 и собственная туманность M81 сохранены; планета и интро не менялись. Сборка успешна.
- Последний запрос 2026-10-15: большая M81 и маленькая художественная галактика поменяны местами. M81 теперь в верхнем правом углу стартового кадра на Z=-135 (адаптивная позиция из GalaxyPlacement.js); маленькая галактика перенесена в прежнюю позицию M81: (-8, -18, 105) desktop / (4, -18, 105) narrow. Ориентация дисков развёрнута к системе, размеры обеих галактик сохранены. По следующему запросу маленькая галактика вращается вокруг центра со скоростью 0.03 rad/s (ускорена в 4 раза по последующему запросу) через общий render loop; вращение приостановлено в скрытой вкладке и при reduced motion. Полноэкранный туман остаётся выключенным. Сборка успешна.
- По запросу 2026-10-15 устранено обрезание далёких слоёв галактики границей камеры после переноса к краю кадра: Config.camera.far увеличен с 200 до 600. Маленькая галактика ускорена до 0.03 rad/s. Production-сборка успешна; браузерная проверка HOME и drag выполнена, ошибок WebGL/консоли нет.
- Последний запрос 2026-10-15: космос стал тёмно-синим, с ощущением нахождения внутри галактики по приложенному референсу. MilkyWay.sky снова включён с новым шейдером: равномерная глубокая navy-основа, мелкая звёздная пыль и слабая неоднородная структура рукава. Предыдущий густой полноэкранный дым не возвращён, круговой маски вокруг планеты нет. HTML/загрузчик остаются чёрными; синий фон проявляется в прежней фазе Eclipse через общий reveal. M81, маленькая галактика и интро сохранены. Production-сборка успешна.
- Текущий фон — гибридная объёмная интерпретация M81 по снимку NASA/ESA/Hubble: фотографическая поверхность с рельефом, до 12 000 звёзд в рукавах на разных глубинах, 1600 звёзд объёмного центрального скопления, три полупрозрачных слоя пыли (два светящихся, один поглощающий), ядро с уменьшенным пересветом и отдельным мягким ореолом. Галактика закреплена в мировых координатах, поэтому движение камеры даёт параллакс между слоями. Текстура 3072×2064 — `public/textures/space/m81-hubble-depth-v2.webp`; оригинал, предыдущие версии и атрибуция — `assets/backgrounds/`. Полная атрибуция и ссылка на источник доступны в M81 / SOURCES под хедером. Фиолетово-зелёный туман удалён. Это художественная 3D-интерпретация, а не научная реконструкция.
- Проверки фона M81: `npm run build` успешен; визуально проверены HOME и загрузка в браузере на широком экране и 390×844, ошибок консоли/WebGL не обнаружено. Снимки: `design/previews/m81-home-desktop.png` и `design/previews/m81-home-mobile.png`. Производительность на реальном телефоне не измерялась.
- Звёзды рукавов размещаются по яркости снимка M81 с фиксированным seed; размеры, цвета и яркости различаются. На узких экранах рисуется до 7600 звёзд галактики. Отдельные фоновые звёзды космоса остаются неподвижными, имеют яркий центр и мягкий ореол.
- Наклонённый диск M81 теперь вращается в 3D вокруг ядра со скоростью 0.0075 rad/s (около 0.43°/с), спокойнее предыдущей плоской версии. Вращение и движение пыли приостанавливаются в скрытой вкладке и при reduced motion. Фон проявляется вместе с Eclipse intro; используется общий render loop, предусмотрен dispose геометрии, материалов и текстуры.
- Проверки гибридной M81: production-сборка успешна; HOME, drag камеры, маршрут до NEXUS и возврат проверены при 1440×900; загрузка и композиция проверены при 390×844. В финальной версии ошибок/предупреждений WebGL не обнаружено. Снимки: `design/previews/m81-volume-home.png`, `m81-volume-parallax.png`, `m81-volume-nexus.png`, `m81-volume-mobile.png`. Производительность на реальном мобильном устройстве ещё не измерялась.
- Оболочка: 150 hex + 12 pent до удаления, 5 hex отсутствуют. Электрическое ядро, мягкий hover до 0.58, сканирующие контуры и idle-волна до 0.12.
- Наружных молний нет. В двух задних отверстиях появляются мягкие лучи энергии с паузами; переднее заметное и крайнее частично видимое отверстия ничего не испускают.
- Поэтапный маршрут HOME ↔ NEXUS управляется непрерывным scroll progress: обход, пролёт, подход. NEXUS — концепт, не подтверждённый кейс. Навигация по запросу пользователя оформлена вертикальной шкалой слева: пять ромбов реальных разделов на пунктирной линии (HOME, PROJECT 1 · NEXUS, PROJECT 2, PROJECT 3, SOCIALS). При hover/focus раскрываются номера и подписи; активный раздел и заполнение линии следуют прогрессу маршрута HOME ↔ NEXUS. Сейчас доступны только HOME и PROJECT 1 · NEXUS; PROJECT 2, PROJECT 3 и SOCIALS отключены и отмечены SOON. Клавиатурная навигация пропускает отключённые пункты. На NEXUS линия доходит только до второго ромба; фазы пролёта больше не являются отдельными пунктами. Клик/Enter ведёт к той же точке маршрута; стрелки вверх/вниз переводят фокус между пунктами. Внизу отдельный SCROLL с синей линией и ромбом. Старые HOME WORLD / SCROLL TO EXPLORE, процент маршрута, направления компании и нижняя строка атрибуции удалены. Полная атрибуция M81 и ссылка на источник перенесены в M81 / SOURCES под хедером, закрывается Escape. Touch и reduced motion сохранены; Instagram-сцена пока не подключена.
- Проверки новой навигации: сборка успешна; раскрытие списка, переход к NEXUS, активный пункт, ArrowUp/Enter, возврат HOME и открытие/закрытие источников проверены в браузере. Композиция проверена при 1440×900 и 390×844; ошибок консоли не обнаружено. Превью: `design/previews/navigation-rail-collapsed.png`, `navigation-rail-expanded.png`, `navigation-rail-mobile.png`.
- После уточнения разделов проверены два доступных и три disabled-пункта, End/Enter с пропуском будущих разделов, подсветка второго ромба на NEXUS и заполнение линии до 0.25. Сборка успешна, ошибок консоли нет. Актуальное превью: `design/previews/navigation-five-sections.png`.
- Перенесены src, public, scripts и корневые конфигурации сайта/Docker. Git-история основного репозитория сохранена; публикация и push не выполнялись.
- Копия предыдущего runtime и заменённых файлов: C:/Users/lulu/Documents/Projects/cyr3s/.migration-backups/from-cyr3s_com_sec-20261014-174014. Подробный журнал исходной версии: docs/cyr3s_com_sec-history.md.
- Проверки переноса: исходные файлы сопоставлены по SHA-256; установка зависимостей и browser/build-проверки фиксируются после выполнения.


## Назначение этого файла

Прочитай этот файл перед работой над проектом в новом чате. Он сохраняет согласованную концепцию, сценарий, ограничения и текущий статус. Новые явные указания пользователя имеют приоритет. Обновляй разделы статуса и решений после существенных изменений; не отмечай запланированное как выполненное.

Общение с пользователем — на русском. Текущий язык английский но так же могут добавится другие языки.

## Компания и цель сайта

- Бренд: CYR3S / cyr3s.com.
- Направления: AI, Digital Products, Automation.
- Instagram: https://www.instagram.com/cyr3s_com/
- github: https://github.com/aktan228/cyr3ss_studio
- Цель: сразу демонстрировать творческий и технический потенциал команды, показывать реальные проекты и давать понятный способ связаться.
- Формат: иммерсивное интерактивное 3D-портфолио с кинематографичными переходами.
- Основной референс: https://www.igloo.inc/
- Уровень исполнения Igloo — ориентир, а не обещание уже достигнутого качества.

## Согласованная концепция

Открытый космос. В центре парит объёмный логотип CYR3S, вокруг него движутся объекты проектов — на первом этапе планеты. Компания представляет собой центр системы, проекты — отдельные миры.

Принята комбинация трёх подходов:

1. Система формируется из частиц во вступлении.
2. Основное путешествие проходит по заранее поставленному маршруту, управляемому скроллом.
3. Посетитель может нажать на конкретную планету и перейти сразу к этому проекту.

## Сценарий

### 1. Пробуждение

- Тёмное пространство, редкие звёзды и светящиеся частицы.
- Частицы стягиваются к центру и очерчивают знак C3.
- Постепенно проявляется материальная объёмная поверхность логотипа.
- Вокруг формируются планеты: скопление космической пыли → проявление поверхности → движение по орбите.
- Интро должно быстро приводить к интерактивной сцене; не блокировать посетителя длинной заставкой.
- Не нужны отдельные смоделированные обломки для каждой частицы.

### 2. Обзор системы

- Логотип в центре, планеты на разных расстояниях от него.
- Сдержанное движение и глубина, понятные подписи проектов.
- Наведение замедляет выбранный объект и даёт визуальный отклик.
- Клик/тап выбирает проект; скролл начинает последовательный маршрут.
- Лёгкий параллакс допустим, но не заменяет обязательный эффект волн.

### 3. Волны на поверхности — ключевое требование

- Пользователь явно запросил аналог следов от курсора на льдинах Igloo.
- В точке прохождения курсора возникают расходящиеся, затухающие волны; движение оставляет короткий след.
- Волны следуют форме планеты и воспринимаются как возмущение её энергетической оболочки.
- Возможны локальное смещение поверхности, изменение нормалей и световой отклик. Конкретный вид нужно проверить на прототипе.
- Несколько недавних воздействий должны поддерживаться с ограничением их количества ради производительности.
- На touch-устройствах предусмотреть отклик от касания; не требовать hover для доступа к проектам.

### 4. Просмотр проектов

- Скролл ведёт камеру между планетами по поставленному маршруту.
- Клик по планете приводит к тому же состоянию просмотра: не создавать две несогласованные системы навигации.
- При приближении активный объект стабилизируется; интерфейс приложения и текст должны быть читаемыми.
- Предложенная, пока не окончательная постановка: планета раздвигается по экватору, между половинами появляется экран продукта.
- Текущая базовая модель — цельная сфера; механизм раскрытия ещё не подготовлен.
- Показывать название, краткое объяснение задачи и действие для просмотра кейса.
- Волны не должны искажать текст или сам интерфейс приложения.
- Скролл назад должен понятно возвращать по маршруту.
- Не делать обязательным свободное управление полётом как в игре.

### 5. Отдельная сцена социальных сетей и контакта

- После проектов пользователь попадает в полноценную сцену с объёмными объектами соцсетей.
- Это обязательный финальный раздел, а не только возврат к центральному логотипу.
- Пока есть Instagram; композиция и данные должны допускать добавление других соцсетей.
- Объекты могут вращаться, реагировать на наведение, собираться из частиц; точный эффект ещё выбирается.
- Выбранный объект должен быть удобен для нажатия и подписан.
- Instagram ведёт на подтверждённый адрес выше. Не придумывать другие аккаунты.
- Предусмотреть понятный контактный CTA; пока использовать существующий Instagram, если другой канал не предоставлен.
- Возврат к общей системе допустим как дополнительное действие.

## Визуальное направление и логотип

- Текущий знак: белая C и синяя 3 на чёрном фоне; на исходном изображении вокруг есть тонкое синее световое кольцо.
- Логотип может измениться. Геометрия и пути к файлам должны заменяться без переписывания сценария.
- Центральный логотип — настоящий 3D-объект, освещённый и рендерящийся внутри сцены.
- Компактная версия в углу — предложенное дополнение; её действие возврата к началу должно быть доступно через HTML-кнопку/ссылку.
- Рабочая палитра: почти чёрный космос, белый, электрический синий.
- Материалы: металл, керамика, тёмный минерал, контролируемое свечение; стекло при необходимости.
- Редкие звёзды, чистая композиция и постановочный свет важнее количества эффектов.
- Не превращать направление в астрономический учебник с обязательными Землёй и Марсом.
- Не копировать геометрию, код, звук, текстуры или брендинг Igloo.

## Пути и существующие модели

Корень сайта:

`C:\Users\lulu\Documents\Projects\cyr3s`

Папка Blender, указанная пользователем:

`C:\Users\lulu\Documents\blender\cyr3s`

Проверено 2026-09-29: в ней находятся `Assets.blend` и резервный `Assets.blend1`. GLB-файлы в корне этой папки на момент проверки отсутствуют. Не считать `.blend1` актуальным источником вместо `.blend` без причины.

Ранее в этой беседе были созданы три базовые модели:

| Модель | Состав | Назначение |
|---|---|---|
| CYR3S_Logo | Отдельные объёмные C и 3 | Центральный знак |
| Project_Planet | Сфера с небольшим рельефом и световым кольцом | Повторяемая заготовка проекта |
| Instagram | Объёмный корпус и элементы знака | Социальная сцена |

Предыдущие проверенные экспорты, Blender-файл, рендер и скрипты находятся по адресу:

`C:\Users\lulu\Documents\Codex\2026-09-16\new-chat\outputs\cyr3s-assets-20260928-235806`

Файлы: `CYR3S_Logo.glb`, `Project_Planet.glb`, `Instagram.glb`, `CYR3S_assets.blend`, `overview.png`, `create_cyr3s_assets.py`, `blender_client.py`.

Это предыдущая версия. Пользователь мог изменить модели в `Assets.blend`: перед импортом сравнить актуальность и при необходимости экспортировать заново. Не заменять пользовательские модели старыми без проверки.

Исторические имена корневых объектов: `CYR3S_Logo_Root`, `Project_Planet_Root`, `Instagram_Root`. Не предполагать, что они сохранились в изменённом файле.

## Blender и сайт: разделение работы

В Blender: геометрия, разделение частей, UV и подходящие материалы, необходимые модельные анимации, экспорт GLB.

В браузере: частицы сборки, звёзды, орбиты, волны от курсора, камера по скроллу, выбор проектов, интерфейсы и переходы.

Простые планеты допустимо создавать программно. Для сложного рельефа и раскрывающихся частей использовать Blender. Не создавать отдельный Blender-объект для каждой звезды или частицы.

Ранее пользователь запускал socket-сервер Blender на `127.0.0.1:8181`. Он принимал сырой UTF-8 Python-код, отправленный через `socket`; JSON-RPC не требовался. Ответ `OK` мог приходить до завершения работы, поэтому проверять фактический результат отдельно. Сейчас доступность сервера неизвестна.

Не удалять пользовательские сцены и не перезаписывать оригинальные `.blend` без явной необходимости и разрешения. Работать с копиями/отдельными сценами; экспортировать только нужную активную сцену и выбранные объекты.

## Рабочий стек

Основа первой реализации; зависимости установлены 2026-09-29:

- Vite + TypeScript — сборка и код приложения.
- Three.js / WebGL — сцена, модели, освещение, частицы, raycasting.
- GSAP + ScrollTrigger — постановка переходов и связь со скроллом.
- Custom GLSL shaders — сборка/проявление, волновой отклик и специальные материалы.
- GLTFLoader — импорт `.glb`.
- Семантические HTML и CSS поверх canvas — названия, кнопки, кейсы, контакты и доступная навигация.
- Draco / Meshopt и KTX2 — добавлять по результатам измерения веса и загрузки, не вводить автоматически.
- Звук — необязательный последующий этап; только с понятным управлением, без автоматического громкого воспроизведения.

React, Svelte, CMS, backend, база данных и авторизация для первого прототипа не требуются. Стек оригинального Igloo (включая Svelte) не является обязательным стеком CYR3S. При изменении технической основы сохранить сценарий и обновить этот раздел.

Установлены точные версии: Vite 8.3.1, TypeScript 7.0.2, Three.js 0.186.1, GSAP 3.15.0 и @types/three 0.186.0. Созданы package.json, package-lock.json, tsconfig.json и .gitignore. Проверен запуск CLI Vite и TypeScript на Node.js 24.14.1. npm сообщил 0 уязвимостей при установке. 2026-09-29 создана согласованная структура src/{config,core,scene,effects,navigation,ui}, public/{models,textures,media}, HTML-точка входа и минимальная стартовая заглушка. Модули 3D и эффектов пока содержат только обозначение назначения. Конфигурация реальных проектов пустая; пути моделей не назначены до размещения GLB. npm run build успешно прошёл проверку типов и production-сборку. Проверка внешнего вида в браузере ещё не выполнена.

## Архитектурные ориентиры

- Один общий источник состояния: активная сцена, выбранный проект, прогресс перехода.
- Разделить загрузку моделей, постановку камеры, эффекты и HTML-интерфейс.
- Проекты и соцсети хранить в конфигурации: id, название, описание, модель/материал, медиа и ссылка.
- Предусмотреть замену логотипа одним путём к ассету и настройками нормализации масштаба.
- Переиспользовать геометрию планеты; клонировать материалы только когда нужна независимая анимация.
- Отслеживать указатель централизованно; избегать лишних обработчиков и нескольких независимых render loops.
- Удалять обработчики и освобождать GPU-ресурсы при уничтожении сцены.
- Исходные `.blend`, резервные файлы и socket-скрипты не помещать в публично раздаваемые ассеты сайта.

## Производительность и удобство

- Проверять в браузере: рендер Blender не подтверждает внешний вид или работоспособность GLB на сайте.
- Ограничивать pixel ratio, число частиц, количество волн и стоимость постобработки по возможностям устройства.
- Не обещать FPS или показатели загрузки без измерений.
- Приостанавливать лишнюю работу в скрытой вкладке.
- Предусмотреть загрузку, ошибку загрузки модели и отсутствие WebGL.
- Поддержать touch, клавиатуру и `prefers-reduced-motion`.
- Для reduced motion давать доступ к тем же проектам и контактам без обязательного полёта камеры.
- Важный текст и действия должны существовать в HTML, а не только внутри canvas.
- Не заставлять пользователя ловить быстро движущиеся планеты или соцсети.
- Всегда оставлять понятный доступ к проектам и контакту.

## Контент и открытые вопросы

- Количество, названия, описания, ссылки и интерфейсы реальных проектов пока не предоставлены.
- Для прототипа допустимы планеты-заготовки с явными временными названиями; не выдавать их за выполненные работы компании.
- AI, Digital Products и Automation — направления компании, не три подтверждённых кейса.
- Instagram — единственная подтверждённая соцсеть.
- Финальная форма логотипа, шрифт, язык сайта, звук и механизм раскрытия планет ещё не утверждены.
- Домен `cyr3s.com` указан как бренд; владение, DNS и настройка публикации не проверены.
- Хостинг пока не выбран. Наличие плана разработки не означает, что сайт уже опубликован.

## Этапы разработки

1. Проверить актуальные модели и экспорты, инициализировать проект.
2. Собрать первый осмысленный экран: космос, реальный C3, планеты, свет, короткие подписи.
3. Сделать убедительный волновой отклик на одной планете и проверить его на устройстве.
4. Связать обзор, последовательный скролл и прямой выбор проекта одной системой состояния.
5. Добавить вступление с формированием из частиц и отдельную сцену Instagram.
6. Подключить реальные кейсы, доработать адаптивность, доступность и производительность.
7. Проверить итоговую сборку и согласовать/выполнить публикацию в рамках актуального запроса пользователя.

Не задерживать первый рабочий просмотр ради всех эффектов сразу. Проверять ключевые переходы до большой детализации.

## Текущий статус

- [x] Исследован референс Igloo; выбран космический сценарий.
- [x] Созданы первые три Blender-модели и проверены предыдущие GLB-экспорты.
- [x] Пользователь сохранил `Assets.blend` в своей папке Blender.
- [x] Создан этот файл контекста.
- [x] Актуальность моделей из пользовательского `Assets.blend` подтверждена пользователем 2026-09-29; повторная проверка и обновление сейчас не требуются.
- [x] Инициализирована конфигурация проекта и установлены зависимости; версии зафиксированы lockfile.
- [x] Пользователь подтвердил структуру; созданы папки, модули-заготовки, стартовая HTML-страница и README. Сборка основы проверена.
- [ ] Реализованы 3D-сцена, волны, интро, маршрут, проекты и соцсети.
- [ ] Выполнены проверки браузера, мобильной версии и производительности.
- [ ] Сайт опубликован.

Следующий практический шаг: наполнить созданную структуру первым 3D-экраном и подключить готовые GLB. Пользователь 2026-09-29 подтвердил создание структуры; структура готова. Модели сейчас не обновлять. Стартовая заглушка не является реализованным первым 3D-экраном.


## Уточнение визуального направления — 2026-10-01

Пользователь решил сначала согласовать дизайн в Figma: прежний MVP визуально не соответствует ожиданиям. Новая постановка первого экрана: чистый чёрный фон, C3/CYR3S.com и тонкая полоса загрузки; затем редкие звёзды, сборка большой детализированной планеты с логотипом на поверхности. Центральным объектом становится домашняя планета компании. Перетаскивание должно вращать её, скролл отдаляет камеру и открывает другие планеты. В левом верхнем углу CYR3S.com с коротким RGB-glitch при наведении. Igloo остаётся референсом взаимодействий.

- [x] Созданы пять редактируемых кадров Figma: Loading, First light, Assembly, Home planet, Camera retreat.
- [x] Созданы компоненты C3, бренда с hover-вариантом и звёзд, цветовые переменные и отдельные кадры демонстрационного прототипа.
- [x] Главный экран проверен по снимку Figma.
- [ ] Новый визуальный вариант согласован пользователем.
- [ ] Реализованы настоящие 3D-вращение, сборка и скролл по новому дизайну в браузере.

Figma: https://www.figma.com/design/zQqcky59TpMRchxUmaMAKm/Untitled?node-id=7-20
Концептуальный растр планеты создан ImageGen; это визуальный ориентир, не готовая геометрия или текстура сферы. Код сайта и пользовательские Blender-модели в рамках этой задачи не изменялись. Следующий шаг — пользовательская оценка композиции, затем реализация утверждённого направления.


## Согласованные правки и Figma v2 — 2026-10-01

Пользователь одобрил направления объектов и уточнил сценарий. Новые указания заменяют общий обзор системы: один главный объект за раз; скролл последовательно переключает домашнюю планету, AI (расколотая оболочка / ядро), Digital Products (керамические сегменты), Automation (металлические кольца). Направления остаются концептами до предоставления реальных кейсов. Домашняя планета и C3 уменьшены на 20% (кадр: объект 632 вместо 790). Вступление включает звёзды/пыль и отдельные фрагменты каменной оболочки, прилетающие из-за экрана. Фрагменты с толщиной и внутренними гранями подготовить в Blender при реализации сайта; сейчас показаны в Figma.

После проектов — короткий гиперскачок со звёздными следами, затем Instagram из маленьких объёмных шаров. Курсор отталкивает ближайшие шары; drag закручивает; после отпускания пружинно возвращаются. Сохраняется отдельная HTML-ссылка Instagram, клавиатура и touch; reduced motion заменяет гиперскачок спокойным затемнением. Не переносить геометрию или код Igloo.

- [x] В Figma созданы девять сцен и новая последовательность демонстрационного прототипа; старые кадры прототипа скрыты.
- [x] Структурно проверены девять сцен, шрифты Manrope / IBM Plex Mono и ширина 632.
- [ ] Финальная визуальная проверка v2: Figma MCP Starter достиг лимита, снимки недоступны.
- [ ] Сдвинуть ряд V2 prototype ниже: y=6500 + floor(i/5)*1000; сейчас y=5500, а сториборд заканчивается на y=5711, поэтому есть небольшое перекрытие на общем холсте. Самостоятельные кадры прототипа корректны.
- [ ] Настоящая 3D-геометрия фрагментов, физика шаров и эффекты реализованы в браузере.

Figma v2: https://www.figma.com/design/zQqcky59TpMRchxUmaMAKm/Untitled?node-id=7-20
Instagram: node 16:1267. Прототип начинается с 16:2079; для смены проектных сцен нажать SCROLL. Код сайта и Blender в этой задаче не изменялись.

## Правки объектов v3 — 2026-10-01

Пользователю не подходят схематичные объекты v2. Вместо них нужны три именно планеты с детализацией на уровне каменной логотип-планеты: (1) техногенная сфера в духе «Звезды смерти», плотная панельная поверхность, механические углубления и экваториальная траншея; (2) ледяная сфера с трещинами, инеем, преломлением и полупрозрачными участками для потенциального скрытого объекта внутри; (3) детализированная планета со множеством колец из пыли и обломков, а не металлический гироскоп. Отдельные сцены и гиперскачок сохраняются.

Instagram остаётся объёмным знаком из маленьких шаров и медленно автоматически вращается. Во время drag пользователь управляет им, после отпускания автоповорот плавно возобновляется; физический отклик шаров сохраняется. Для reduced motion автоповорот отключить. Это требования к будущей браузерной реализации; статическая картинка не подтверждает 3D или анимацию.

Созданы три растровых концепта встроенным ImageGen v3; сохранены в design/assets/*-planet-v3.png, промпты — design/planet-prompts-v3.json. Figma v2 пока не обновлена: ранее достигнут лимит Figma MCP Starter. Модели Blender и код сайта не менялись.

Последняя правка ледяной планеты: пользователь попросил «просто как лёд». Материал всей сферы — обычный полупрозрачный водяной лёд, без каменной корки, крупной впадины и светящегося ядра. Допустимы естественные тонкие трещины, пузырьки, матовые участки и преломление. Возможность позже разместить скрытый объект не требует показывать его в концепте.

## Исследование логотипа — 2026-10-01

Пользователю нравится текущий C3 и эффект наведения; попросил сгенерировать альтернативы. Для сравнения выбраны текущий C3, C3 с тонкой незамкнутой орбитой и единый монолитный C3. RGB-glitch при наведении сохранить независимо от выбранной формы. Варианты — концепты до выбора пользователем; действующий логотип, Figma и Blender не заменять автоматически.

## Реальные ассеты Blender v1 — 2026-10-01

Пользователь выбрал монолитный C3, отложил Figma и поручил создавать реальные модели Blender. В отдельном фоновом Blender 5.2.2 создан design/blender-assets-v1/CYR3S_assets_v1.blend; оригинальный Assets.blend не изменён. Экспортированы 7 GLB в public/models/v1: CYR3S_Monolith, Home_Planet, Home_Fragments (72 отдельные части), Mechanical_Planet, Ice_Planet, Ringed_Planet, Instagram_Beads. Также instagram-beads.json (2144 исходные координаты шаров) и ice-roughness.png. У Instagram есть клип вращения; интерактивная физика и автоповорот с drag будут управляться браузером.

- [x] Создана первая версия настоящей геометрии и GLB, проверены рендеры и структура экспорта.
- [x] Проверены transmission/IOR материала льда и анимация Instagram в GLB.
- [ ] Детализация доведена до уровня растровых концептов: нужны мелкие механические детали, доработка рельефа, пыль/обломки колец.
- [ ] GLB и материалы проверены на сайте; показатели производительности измерены.

Инструкции и ограничения: design/blender-assets-v1/README.md. Ледяная roughness-карта отдельная из-за ошибки доступа к временному каталогу экспортера; подключить в браузере. Не отмечать весь сайт реализованным по факту генерации ассетов.

## Запуск через пользовательский socket-сервер

2026-10-01 по явному запросу выполнен tools/blender/send_assets_socket.py: стандартный socket подключился к 127.0.0.1:8181 и отправил сырой UTF-8 bpy-код. Сервер ответил OK; дополнительно проверен complete.json и заголовки/длины семи GLB. В открытом Blender создана отдельная активная сцена CYR3S / Socket 20261001-225435, существующие сцены не удалялись. Копия blend: design/blender-socket-20261001-225435/CYR3S_assets_v1.blend. Новые экспорты: public/models/socket-20261001-225435. Оригинальный файл не перезаписан (save_as_mainfile(copy=True)). Это та же первая версия геометрии; прежние ограничения детализации сохраняются. Рендер в socket-задании пропущен, ранее проверенные рендеры относятся к фоновой сборке v1.

## Доработка планет V2 — 2026-10-01

Пользователь попросил исправить низкую детализацию. Через socket создана отдельная сцена CYR3S / Detailed planets V2.001. Актуальный файл: design/planets-v2-20261001-231603/CYR3S_planets_v2.blend. Рендеры Home_Planet_V2.001.png, Ice_Planet_V2.001.png, Ringed_Planet_V2.001.png проверены визуально. Каменные поверхности получили 135 кратеров и многомасштабные карты 1024²; лёд — 46 внутренних трещин, 95 пузырьков и карту шероховатости; кольца — 34 полосы и 2800 отдельных обломков. 72 фрагмента оболочки пересозданы из новой поверхности с UV и толщиной. Монолитный C3 сохранён; техногенная планета и Instagram не менялись.

- [x] Созданы и проверены новая геометрия, карты и рендеры.
- [x] Финальные GLB проверены по заголовкам, длинам, UV, треугольникам, составу мешей и материалам льда.
- [ ] Проверка GLB в браузере и оптимизация веса/производительности.

Использовать только public/models/planets-v2-20261001-231603/*.packed.glb; финальные пути в verified.json. Подробности: design/planets-v2-20261001-231603/README.md. Промежуточная сборка 231246 имеет ошибочные чёрные normal/roughness-карты — не использовать. Экспорт исправлен параметром use_active_scene=True; это исключает выбранные объекты других сцен. Финальные карты встроены в GLB стандартной библиотекой Python. Исходные сцены и Assets.blend сохранены, сайт ещё не подключён к новым ассетам.

## Главная планета: скальные хребты по фото — 2026-10-01

Пользователь предоставил крупный референс главной планеты и попросил воспроизвести резкие хребты, пласты и разломы, а не только кратеры. Референс сохранён в design/references/home-planet-ridges-reference.png. Через socket создана отдельная активная сцена `CYR3S / Home — sculpted ridges V3.003`. Монолитный C3 сохранён по предыдущему выбору пользователя.

- [x] Главная планета переработана: семь крупных пластов, три сети разломов, вложенные скальные уступы, мелкие сколы и кратеры. Основной рельеф — настоящая геометрия (261 120 треугольников поверхности); мелкий — normal map.
- [x] Проверены фронтальный и наклонный рендеры; свет сверху слева и синий контровой свет поставлены в Blender.
- [x] Сохранена отдельная копия design/home-ridges-v3-20261001-234326/CYR3S_home_ridges_v3.blend. Исходные сцены и пользовательский Assets.blend не перезаписаны.
- [x] Итоговый public/models/home-ridges-v3-20261001-234326/Home_Planet_Ridges_V3.glb проверен: 3 меша, 262 264 треугольника с логотипом, UV, допустимые индексы, три встроенные PNG-карты 2048×1024, 14 500 488 байт.
- [ ] Сборочные фрагменты синхронизированы с V3: существующие Home_Fragments_V2 повторяют старую поверхность и требуют пересоздания перед интро.
- [ ] Новый GLB подключён и проверен на сайте; оптимизация веса не выполнена.

Это моделирование по одному изображению, не точное восстановление скана; обратная сторона процедурная. Детали и ограничения — README.md в итоговой папке. Промежуточные home-ridges-v3-20261001-233256 / 233435 / 234021 не назначать актуальными. Для главной планеты V3 заменяет V2, остальные планеты и Instagram в этой задаче не изменены. Скрипты: tools/blender/home_planet_ridges.py, build_home_ridges_socket.py, validate_home_glb.py.

## Техногенная планета без выемки под луч — 2026-10-01

Пользователь уточнил: нужна детализированная сфера по мотивам техногенного мира, с панелями и экваториальной траншеей, но без круглой выемки/тарелки оружия. Создана новая самостоятельная геометрия: 5583 толстых панелей разного размера, 16 604 мелких модулей/радиаторов, каналы, перемычки и редкие сигнальные огни. Старый объект с Dish recessed contour не использовать как актуальный. Юридическая оценка сходства не проводилась.

- [x] Создана и визуально проверена сцена `CYR3S / Mechanical planet V2 — no dish`; рендер design/mechanical-v2-20261001-235616/mechanical-planet-v2.png.
- [x] Проверен экспорт public/models/mechanical-v2-20261001-235616/Mechanical_Planet_V2.glb: 10 мешей, 442 420 треугольников, 25 076 312 байт, только новая модель, без Dish-объектов. Материалы стандартные PBR, детализация геометрическая.
- [x] Сохранена копия design/mechanical-v2-20261001-235616/CYR3S_mechanical_v2_all_assets.blend. Исходные сцены и остальные модели сохранены.
- [x] В Blender активирован новый общий обзор `CYR3S / All current assets`: главная V3, техногенная V2, ледяная V2, кольцевая V2 и Instagram. Это копии объектов для удобства просмотра с общей mesh-геометрией; существующие корни не перемещались.
- [ ] Подключение GLB на сайт и оптимизация высокой плотности геометрии.

Повторение: tools/blender/send_mechanical_v2.py отправляет tools/blender/mechanical_planet_v2.py через стандартную библиотеку socket. Завершение подтверждается complete.json; отчёт экспорта — verified.json.

## Единый пакет актуальных ассетов — 2026-10-05

По запросу пользователя последние сохранённые версии собраны в `assets/current/`: шесть актуальных GLB (четыре планеты, монолитный C3, Instagram), общий Blender-файл, координаты шаров Instagram, SVG логотипа, четыре рендера и скрипты. Всего 25 скопированных файлов, 133 654 606 байт; дополнительно README.md и manifest.json. Проверены SHA-256 копий, заголовки GLB и отсутствие внешних файловых зависимостей GLB. Исходники оставлены на прежних местах. Несохранённое состояние Blender не считывалось; пакет основан на проверенных сохранениях 2026-10-01.

Фрагменты Home_Fragments_V2 сохранены отдельно в `assets/current/pending-update/`: они ещё не соответствуют главной планете V3. Основной Blender-файл: `assets/current/blender/CYR3S_All_Assets.blend`. Пакет находится вне public, сайт не изменён и браузерная проверка не проводилась.

## Отдельный экран загрузки — 2026-10-05

По запросу пользователя главная страница сейчас показывает только загрузку по приложенному образцу: чистый чёрный фон, выбранный монолитный C3 (design/assets/cyr3s-monolith-v1.svg), название CYR3S.com, тонкая синяя полоса с серым остатком и LOADING · процент. HTML title обновлён на CYR3S.com. Предыдущая точка входа MVP сохранена в src/mvp.ts, модули сцены остаются в проекте.

- [x] Реализован отдельный адаптивный экран в src/ui/loading-screen.ts и loading-screen.css.
- [x] Проверены типы и production-сборка npm run build; внешний вид проверен в браузере, снимок design/previews/loading-monolith.png (64%).
- [ ] Прогресс связан с реальной загрузкой GLB: сейчас визуальное превью 0–100% за 3.6 секунды, затем экран остаётся на 100%. Компонент предоставляет setLoadingProgress для последующего подключения. При prefers-reduced-motion показывается 100% без анимации.
- [ ] Переход к следующей 3D-сцене после загрузки.

Для проверки фиксированного состояния предусмотрен ?progress=64; обычный маршрут / показывает анимацию превью. Сервер разработки запущен на http://127.0.0.1:5173/.

## Пустое меню First light — 2026-10-05

По приложенному образцу добавлен следующий экран: чёрный фон, 115 редких тусклых звёзд, CYR3S.com слева сверху с коротким RGB-glitch при hover, PROJECTS / CONTACT справа, 01 / FIRST LIGHT и направления компании внизу. Contact ведёт на подтверждённый Instagram. Projects пока disabled-заглушка; проектные сцены ещё не подключены.

- [x] После демонстрационной загрузки экран плавно открывается; при reduced motion переход без анимации. Пока loader открыт, меню inert.
- [x] Проверены сборка и внешний вид в браузере; снимок design/previews/first-light-menu.png.
- [ ] Реальная загрузка GLB и появление главной планеты.

Модули src/ui/empty-menu.ts и empty-menu.css. Прямой просмотр меню: ?view=menu. Основной маршрут / показывает загрузку, затем меню; ?progress=64 сохраняет отдельное превью полосы.

## Обновлённый wordmark и hover — 2026-10-05

По новому референсу текстовый логотип меню CYR3S.com получил жирное начертание (24px desktop / 21px mobile), плотный трекинг, голубое и красное смещение при hover/focus-visible, фрагментарные сдвиги и короткое дрожание длительностью 0.54 секунды. Белый основной текст остаётся поверх цветовых копий. При reduced motion остаётся статический цветовой отклик. Проверены сборка и эффект в браузере через клавиатурный фокус; снимок design/previews/wordmark-glitch.png. Геометрический C3 экрана загрузки не менялся.

Последующее уточнение пользователя заменяет текстовый wordmark: в углу нужен полный графический знак C3 с подписью из приложенного изображения. Картинка сохранена в public/brand/cyr3s-logo.png, размер блока 100px desktop / 84px mobile. Glitch проигрывается один раз за 0.54 секунды; цветовые копии имеют opacity 0 в начале и конце, основной знак возвращается в исходное положение даже при продолжающемся hover/focus. Для reduced motion анимация отключена. Сборка npm run build прошла; повторная визуальная проверка этой правки не завершена из-за тайм-аутов браузерного инструмента. Предыдущий wordmark-glitch.png относится к текстовой версии, не к текущему знаку.

Следующая правка: в экране загрузки теперь используется только C3 из этого же изображения, без подписи CYR3S.com. Символ отображается через inline SVG с ограниченным viewBox, исходный PNG не изменён. Добавлен тот же однократный glitch 0.54 секунды при hover/focus с возвратом к исходному виду; reduced motion отключает движение. Полоса и процент сохранены. Сборка прошла, внешний вид без подписи проверен в браузере: design/previews/loading-symbol.png. Прогресс по-прежнему демонстрационный.

Последняя правка пользователя: в хедере главного меню снова только текст CYR3S.com (жирное начертание 24px / 21px), без графического знака. Однократный hover/focus glitch с возвратом к обычному виду сохранён. В загрузочном экране остаётся C3 без названия. Сборка проверена.

По запросу «вырежь логотип и оставь текст» создан отдельный растр public/brand/cyr3s-wordmark-only.png встроенным ImageGen по приложенному изображению: только CYR3S.com, белые буквы и синяя 3 на чёрном фоне. Это результат редактирования ImageGen, не побитовая обрезка исходника. Промпт: удалить большой C3, сохранить нижнюю надпись, начертание и цвет, оставить чёрный фон. В хедер этот файл ещё не подключён.

Надпись public/brand/cyr3s-wordmark-only.png подключена в хедер меню вместо обычного текста. Чёрные поля изображения скрыты CSS; видимая надпись компактная, синяя 3 сохранена. Hover/focus glitch однократный 0.54 секунды, возвращается к исходному виду. Сборка npm run build прошла; браузерная проверка этой правки не завершена из-за тайм-аута инструмента.

## Звёздная сборка домашней планеты — 2026-10-05

Пользователь выбрал новый референс интро: https://openai.com/index/gpt-6-astra/. Через браузер просмотрено рассеянное звёздное поле и спиральное скопление. Реализована собственная последовательность в src/scene/home-assembly.ts: рассеянные точки → спиральное облако → точки, взятые с реальной геометрии Home V3 → проявление PBR-модели с монолитным C3. Новый запрос заменяет необходимость каменных фрагментов для текущего интро; сами старые фрагменты не обновлены.

- [x] Подключён public/models/home-ridges-v3-20261001-234326/Home_Planet_Ridges_V3.glb. Прогресс loader связан с загрузкой GLB; после разбора начинается интро около 7 секунд.
- [x] Существующий хедер, glitch, редкие фоновые звёзды и Contact сохранены. Drag/touch и стрелки вращают готовую планету. Reduced motion сразу показывает планету; скрытая вкладка приостанавливает цикл, обработана ошибка загрузки и потеря WebGL.
- [x] Проверены production-сборка, звёздная фаза, готовая планета и drag в браузере; проверен узкий viewport 390×844, ошибок консоли не обнаружено.
- [ ] Визуальная оценка пользователем, оптимизация GLB 14.5 MB и измерения производительности на реальном мобильном устройстве.
- [ ] Волны на Home V3, другие планеты, скролл-маршрут и Instagram ещё не подключены.

Оригинальные Blender-файлы и GLB не изменены. Референс использован для характера движения; код и медиа OpenAI не переносились. README актуализирован. UI-превью ?view=menu и ?progress=64 не загружают 3D.

