import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);

const siteDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://stockdecor.ru';
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Users/Marina/AppData/Local/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-win64/chrome-headless-shell.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].filter(Boolean);
const chrome = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!chrome) throw new Error('Не найден Chrome/Chromium. Укажите CHROME_PATH.');

const dataCode = fs.readFileSync(path.join(siteDir, 'data.js'), 'utf8');
const { products, effects, briz, swatchSets } = new Function(`${dataCode}\nreturn { products, effects, briz, swatchSets };`)();

const rawTemplate = fs.readFileSync(path.join(siteDir, 'index.html'), 'utf8');

function cleanTemplate(html) {
  let t = html;
  t = t.replace(/\r?\n\s*<script>window\.__(?:PAGE_ROUTE|FORCE_SPA)__[\s\S]*?<\/script>/g, '');
  t = t.replace(/<base href="\/">\r?\n?/i, '');
  t = t.replace(/<main id="app"[^>]*>[\s\S]*?<\/main>/i, '<main id="app" tabindex="-1"></main>');
  return t;
}

function escHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
const escAttr = escHtml;
const tidy = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const clip = (s, n) => {
  const t = tidy(s);
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1);
  const at = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf(','), cut.lastIndexOf('.'));
  return (at > n * 0.55 ? cut.slice(0, at) : cut).replace(/[.,;:\s]+$/, '') + '…';
};
const abs = (p) => (/^https?:\/\//i.test(p) ? p : `${BASE}/${String(p).replace(/^\/+/, '')}`);
const productImage = (p) => `assets/products/${p.slug}.webp`;
const effectFile = (e) => `effekt-${e.id}.html`;
const productFile = (p) => `material-${p.slug}.html`;

const breadcrumbs = (items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url }))
});
const graph = (nodes) => ({ '@context': 'https://schema.org', '@graph': nodes });
const itemList = (name, urls) => ({
  '@type': 'ItemList',
  name,
  numberOfItems: urls.length,
  itemListElement: urls.map((u, i) => ({ '@type': 'ListItem', position: i + 1, url: u.url, name: u.name }))
});

const branchesForSchema = [
  {
    '@type': 'HomeAndConstructionBusiness', '@id': `${BASE}/#moscow`,
    name: 'Стокдекор — шоурум декоративных покрытий San Marco и Краски Бриз, Москва',
    url: `${BASE}/showroom.html`, image: `${BASE}/assets/og-cover.jpg`,
    telephone: '+7 495 109-29-77', priceRange: '₽₽',
    address: { '@type': 'PostalAddress', streetAddress: 'ул. Нижняя Сыромятническая, 10, стр. 9, Artplay, помещение 321', addressLocality: 'Москва', addressCountry: 'RU' },
    geo: { '@type': 'GeoCoordinates', latitude: 55.752903, longitude: 37.668277 },
    openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '10:00', closes: '18:00' }],
    areaServed: 'Москва'
  },
  {
    '@type': 'HomeAndConstructionBusiness', '@id': `${BASE}/#kirov`,
    name: 'Стокдекор — шоурум декоративных покрытий, Киров',
    url: `${BASE}/showroom.html#branch-kirov`, image: `${BASE}/assets/og-cover.jpg`,
    telephone: '+7 953 130-77-74', priceRange: '₽₽',
    address: { '@type': 'PostalAddress', streetAddress: 'ул. Ленина, 190', addressLocality: 'Киров', addressCountry: 'RU' },
    geo: { '@type': 'GeoCoordinates', latitude: 58.57172, longitude: 49.685656 },
    openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '10:00', closes: '17:00' }],
    areaServed: 'Киров'
  }
];

const pages = [];

pages.push({
  file: 'index.html', route: { name: 'home' }, hash: '',
  title: 'Стокдекор — декоративные покрытия San Marco и Краски Бриз в Москве',
  description: 'Стокдекор — декоративные покрытия San Marco и Краски Бриз в Москве: 26 эффектов, 16 материалов, выкрасы, технологические карты, колеровка и нанесение. Шоурум в Artplay и филиал в Кирове.',
  image: 'assets/og-cover.jpg', priority: '1.0', robots: 'index,follow',
  jsonLd: graph([
    { '@type': 'WebSite', '@id': `${BASE}/#website`, url: `${BASE}/`, name: 'Стокдекор', inLanguage: 'ru-RU' },
    ...branchesForSchema
  ])
});

const effectsUrl = `${BASE}/effekty.html`;
pages.push({
  file: 'effekty.html', route: { name: 'effects' }, hash: '#/effects',
  title: 'Эффекты декоративных покрытий — San Marco и Краски Бриз | Стокдекор',
  description: 'Эффекты декоративных покрытий в Стокдекоре: 26 фактур San Marco (венецианская штукатурка, камень, шёлк, бархат) и 9 направлений Краски Бриз (арт-бетон, металлы, микроцемент и др.).',
  image: effects[0].gallery?.[0] || effects[0].mainLocal, priority: '0.9', robots: 'index,follow',
  jsonLd: graph([
    breadcrumbs([{ name: 'Главная', url: `${BASE}/` }, { name: 'Эффекты', url: effectsUrl }]),
    {
      '@type': 'CollectionPage', '@id': `${effectsUrl}#page`, url: effectsUrl,
      name: 'Эффекты декоративных покрытий San Marco', inLanguage: 'ru-RU',
      mainEntity: itemList('Эффекты декоративных покрытий San Marco', effects.map((e) => ({ name: e.title, url: `${BASE}/${effectFile(e)}` })))
    }
  ])
});

for (const e of effects) {
  const url = `${BASE}/${effectFile(e)}`;
  const supplies = [...new Set(e.steps.map((s) => s.materialName).filter(Boolean))];
  pages.push({
    file: effectFile(e), route: { name: 'effect', param: e.id }, hash: `#/effect/${encodeURIComponent(e.id)}`,
    title: `${e.title} — декоративное покрытие San Marco: техкарта и материалы | Стокдекор`,
    description: clip(`${e.intro} Технологическая карта, материалы San Marco, фото. Шоурум в Москве (Artplay) и Кирове.`, 190),
    image: e.gallery?.[0] || e.mainLocal, priority: '0.7', robots: 'index,follow',
    jsonLd: graph([
      breadcrumbs([{ name: 'Главная', url: `${BASE}/` }, { name: 'Эффекты', url: effectsUrl }, { name: e.title, url }]),
      {
        '@type': 'HowTo', '@id': `${url}#howto`, name: `${e.title} — техкарта нанесения`, description: tidy(e.intro),
        image: abs(e.mainLocal), url, tool: e.tools, supply: supplies.map((s) => ({ '@type': 'HowToSupply', name: s })),
        step: e.steps.map((s, i) => ({
          '@type': 'HowToStep', position: i + 1, name: s.materialName || `Этап ${i + 1}`,
          text: tidy(s.materialName ? `${s.materialName}: ${s.text}` : s.text)
        }))
      }
    ])
  });
}

const catalogUrl = `${BASE}/materialy.html`;
pages.push({
  file: 'materialy.html', route: { name: 'catalog' }, hash: '#/catalog',
  title: 'Материалы San Marco — купить краски, грунты и штукатурки в Москве | Стокдекор',
  description: '16 материалов San Marco: краски Maggiore и Riviera, грунты Interofis, Cadoro, Cadoro Velvet, Marmorino, Venere и другие. Цены, фасовки, колеровка NCS в шоуруме на Artplay.',
  image: productImage(products[0]), priority: '0.9', robots: 'index,follow',
  jsonLd: graph([
    breadcrumbs([{ name: 'Главная', url: `${BASE}/` }, { name: 'Материалы', url: catalogUrl }]),
    {
      '@type': 'CollectionPage', '@id': `${catalogUrl}#page`, url: catalogUrl,
      name: 'Материалы San Marco', inLanguage: 'ru-RU',
      mainEntity: itemList('Материалы San Marco', products.map((p) => ({ name: p.name, url: `${BASE}/${productFile(p)}` })))
    }
  ])
});

for (const p of products) {
  const url = `${BASE}/${productFile(p)}`;
  const images = [...new Set([...(p.gallery || []), productImage(p)])].map(abs);
  pages.push({
    file: productFile(p), route: { name: 'product', param: p.slug }, hash: `#/product/${encodeURIComponent(p.slug)}`,
    title: `${p.header} — купить в Стокдекоре | Стокдекор`,
    description: clip(`${p.description} Цены, фасовки и колеровка NCS в шоуруме Стокдекор в Москве и Кирове.`, 190),
    image: p.gallery?.[0] || productImage(p), priority: '0.8', robots: 'index,follow',
    jsonLd: graph([
      breadcrumbs([{ name: 'Главная', url: `${BASE}/` }, { name: 'Материалы', url: catalogUrl }, { name: p.name, url }]),
      {
        '@type': 'Product', '@id': `${url}#product`, name: p.name, description: tidy(p.description), sku: p.slug,
        image: images, brand: { '@type': 'Brand', name: 'San Marco' }, category: p.category, url,
        offers: p.prices.map((x) => ({
          '@type': 'Offer', name: `${p.name}, ${x.pack}`, price: x.price, priceCurrency: 'RUB',
          availability: 'https://schema.org/InStock', url
        }))
      }
    ])
  });
}

const sanMarcoUrl = `${BASE}/sanmarco.html`;
pages.push({
  file: 'sanmarco.html', route: { name: 'sanmarco' }, hash: '#/sanmarco',
  title: 'San Marco — декоративные покрытия и краски из Италии | Стокдекор',
  description: 'Декоративные покрытия San Marco в Москве: 26 эффектов, 16 материалов, выкрасы Cadoro, Cadoro Velvet и Marco Polo Luxury, колеровка NCS, нанесение мастерами. Шоурум в Artplay.',
  image: effects[0].gallery?.[0] || effects[0].mainLocal, priority: '0.9', robots: 'index,follow',
  jsonLd: graph([
    breadcrumbs([{ name: 'Главная', url: `${BASE}/` }, { name: 'San Marco', url: sanMarcoUrl }]),
    {
      '@type': 'CollectionPage', '@id': `${sanMarcoUrl}#page`, url: sanMarcoUrl,
      name: 'San Marco — декоративные покрытия и материалы', inLanguage: 'ru-RU',
      mainEntity: itemList('Эффекты San Marco', effects.map((e) => ({ name: e.title, url: `${BASE}/${effectFile(e)}` })))
    }
  ])
});

const brizUrl = `${BASE}/kraski-briz.html`;
pages.push({
  file: 'kraski-briz.html', route: { name: 'briz' }, hash: '#/briz',
  title: 'Краски Бриз — декоративные покрытия в Москве: цены, эффекты | Стокдекор',
  description: 'Краски Бриз: арт-бетон, ржавчина и окислы, металлы, ткани, камень и мрамор, замша, микробетон — 9 направлений. Образцы, колеровка, мастер-классы в Москве.',
  image: briz.groups[0].gallery?.[0], priority: '0.9', robots: 'index,follow',
  jsonLd: graph([
    breadcrumbs([{ name: 'Главная', url: `${BASE}/` }, { name: 'Краски Бриз', url: brizUrl }]),
    {
      '@type': 'CollectionPage', '@id': `${brizUrl}#page`, url: brizUrl,
      name: 'Краски Бриз — декоративные покрытия', inLanguage: 'ru-RU',
      mainEntity: itemList('Направления Краски Бриз', briz.groups.map((g) => ({ name: g.title, url: `${brizUrl}#briz-${g.slug}` })))
    }
  ])
});

const showroomUrl = `${BASE}/showroom.html`;
pages.push({
  file: 'showroom.html', route: { name: 'showroom' }, hash: '#/showroom',
  title: 'Шоурум декоративных покрытий в Москве (Artplay) и Кирове | Стокдекор',
  description: 'Шоурумы Стокдекор: Москва, ул. Нижняя Сыромятническая, 10, стр. 9, Artplay, помещение 321; Киров, ул. Ленина, 190. Адреса, часы работы, телефоны и как добраться.',
  image: 'assets/og-cover.jpg', priority: '0.8', robots: 'index,follow',
  jsonLd: graph([
    breadcrumbs([{ name: 'Главная', url: `${BASE}/` }, { name: 'Шоурум', url: showroomUrl }]),
    ...branchesForSchema
  ])
});

pages.push({
  file: '404.html', route: { name: 'notFound' }, hash: '#/__not_found__',
  title: 'Страница не найдена — Стокдекор',
  description: 'Возможно, ссылка устарела. Вернитесь на главную или откройте каталог.',
  image: 'assets/og-cover.jpg', priority: null, robots: 'noindex,follow', noSitemap: true,
  jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Страница не найдена' }
});

const num = (v) => new Intl.NumberFormat('ru-RU').format(Number(v) || 0);
const imgAbs = (src) => `/${String(src || 'assets/og-cover.jpg').replace(/^\/+/, '')}`;
const faqPageNode = (items) => ({
  '@type': 'FAQPage',
  mainEntity: items.map((x) => ({
    '@type': 'Question', name: x.q,
    acceptedAnswer: { '@type': 'Answer', text: x.a }
  }))
});
const faqs = {
  'index.html': [
    { q: 'Где посмотреть выкрасы и образцы декоративных покрытий?', a: 'В шоуруме Стокдекор в Москве: Центр дизайна Artplay, ул. Нижняя Сыромятническая, 10, стр. 9, помещение 321 (пн–сб, 10:00–18:00), и в филиале в Кирове: ул. Ленина, 190 (пн–пт, 10:00–17:00). Образцы можно потрогать, а выкрас по выбранной фактуре и цвету сделаем при вас.' },
    { q: 'Какие бренды декоративных покрытий представлены в Стокдекоре?', a: 'San Marco (Италия) — 26 эффектов и 16 материалов, а также Краски Бриз (Россия) — 9 направлений: арт-бетон, ржавчина и окислы, металлы, ткани и шёлк, камень и мрамор, замша, микробетон и микроцемент, винтаж и мебель.' },
    { q: 'Можно ли заколеровать краску или штукатурку в нужный цвет?', a: 'Да. В шоуруме выполним колеровку по вееру NCS и RAL; для декоративных систем San Marco и Краски Бриз подберём оттенок и рассчитаем количество материала на объект.' },
    { q: 'Выполняете ли вы нанесение декоративной штукатурки?', a: 'Да, в Стокдекоре работают мастера по технологическим картам San Marco и Краски Бриз. Стоимость работ рассчитывается индивидуально после осмотра объекта — позвоните или приезжайте в шоурум.' }
  ],
  'effekty.html': [
    { q: 'Сколько эффектов декоративных покрытий представлено на сайте?', a: 'В каталоге 26 эффектов San Marco в пяти направлениях: венецианские, камень и минералы, фактура и шёлк, авторские, бархат и замша. У каждого — описание, технологическая карта и список материалов.' },
    { q: 'Чем отличаются эффекты между собой?', a: 'Эффекты различаются фактурой, блеском, составом системы и способом нанесения: от венецианской штукатурки и марморино до фактурных и бархатных покрытий. В шоуруме можно сравнить образцы вживую и получить выкрас.' }
  ],
  'materialy.html': [
    { q: 'Как узнать цену и фасовку материала?', a: 'Цена «от» и фасовки указаны в карточке каждого товара. Актуальные цены и наличие уточняйте в шоуруме или по телефону +7 495 109-29-77.' },
    { q: 'Можно ли купить материалы самовывозом?', a: 'Да, материалы можно забрать в шоуруме в Москве (Artplay) или в Кирове; наличие уточняйте заранее по телефону. Возможна помощь с доставкой на объект.' }
  ],
  'kraski-briz.html': [
    { q: 'Что такое Краски Бриз?', a: 'Краски Бриз — российский производитель декоративных материалов с производством в Ростове-на-Дону. В Стокдекоре представлены 9 направлений: арт-бетон, ржавчина и окислы, винтаж и прованс, металлы, ткани и шёлк, камень и мрамор, замша, микробетон и микроцемент, мебель.' },
    { q: 'Сколько стоит микроцемент Краски Бриз?', a: 'Цена на микроцемент — от 2 200 ₽ за м² материала; итог зависит от выбранного варианта и фасовки. Отгиб и трафареты в цену не входят — точный расчёт сделаем после выбора образца.' },
    { q: 'Проводите ли мастер-классы по декоративной штукатурке?', a: 'Да, практические мастер-классы по 3–4 часа стоимостью 4 500 ₽, индивидуальное обучение и запись занятия в Москве. Есть блочная программа подготовки декораторов по программе производителя.' }
  ],
  'sanmarco.html': [
    { q: 'San Marco — что это за бренд?', a: 'San Marco — итальянский производитель декоративных покрытий, основанный в 1962 году. В Стокдекоре представлены 26 эффектов, 16 материалов и выкрасы Cadoro, Cadoro Velvet и Marco Polo Luxury.' },
    { q: 'Можно ли посмотреть выкрасы San Marco в Москве?', a: 'Да, 234 выкраса Cadoro, Cadoro Velvet и Marco Polo Luxury доступны в шоуруме Artplay (Москва, ул. Нижняя Сыромятническая, 10, стр. 9, помещение 321). Также поможем подобрать оттенок по NCS.' },
    { q: 'Делаете ли вы нанесение покрытий San Marco?', a: 'Да, мастера Стокдекора работают по технологическим картам San Marco: подготовка основания, нанесение системы и защитный слой. Стоимость работ рассчитывается после осмотра.' }
  ],
  'showroom.html': [
    { q: 'Нужно ли записываться в шоурум?', a: 'Приходить можно без записи в часы работы: Москва — пн–сб 10:00–18:00 (Artplay, помещение 321), Киров — пн–пт 10:00–17:00 (ул. Ленина, 190). Для мастер-класса и выкраса лучше позвонить заранее.' },
    { q: 'Как добраться до шоурума в Москве?', a: 'Шоурум находится в Центре дизайна Artplay по адресу ул. Нижняя Сыромятническая, 10, стр. 9, помещение 321 — это Москва. На странице шоурума есть карта и кнопка «Построить маршрут» в Яндекс.Картах.' },
    { q: 'В каких городах работают шоурумы Стокдекор?', a: 'Два филиала: Москва (Artplay, ул. Нижняя Сыромятническая, 10, стр. 9, помещение 321) и Киров (ул. Ленина, 190). Телефоны и часы работы указаны на странице и в Яндекс.Картах.' }
  ],
  'ceny.html': [
    { q: 'Сколько стоит декоративная штукатурка за м²?', a: 'В каталоге указаны цены материалов «от»: например, Maggiore bianco — от 2 390 ₽ за 1 л, Marmorino — от 13 690 ₽, микроцемент Краски Бриз — от 2 200 ₽ за м². Точная стоимость зависит от фактуры, расхода на м² и фасовки.' },
    { q: 'Сколько стоят работы по нанесению?', a: 'Стоимость нанесения рассчитывается индивидуально после осмотра объекта: она зависит от площади, состояния стен, выбранной фактуры и количества слоёв. Позвоните в шоурум — сориентируем после уточнения деталей.' }
  ],
  'statiya-dekorativnaya-shtukatura-v-vannoy.html': [
    { q: 'Можно ли делать декоративную штукатурку в ванной?', a: 'Да, но не в зоне прямого душа и только влагостойкими системами с защитным слоем. Для стен ванной подходят краски San Marco Riviera bianco и Maggiore bianco, для бесшовных стен и пола — микроцемент Краски Бриз по гидроизоляции.' },
    { q: 'Какая краска San Marco подходит для ванной?', a: 'Riviera bianco разработана для помещений с высокой влажностью: силоксан, защита от плесени, 1 класс стойкости к мокрому истиранию. Maggiore bianco выдерживает более 10 000 циклов влажной уборки и устойчива к влаге.' },
    { q: 'Сколько стоит микроцемент для ванной?', a: 'В каталоге Стокдекора цена микроцемента Краски Бриз — от 2 200 ₽ за м² материала. Точная стоимость зависит от системы, площади и защитного финиша.' },
    { q: 'Чем защитить декоративную штукатурку в ванной?', a: 'Для влажных зон подбирают защитный состав под конкретную систему San Marco или Краски Бриз, а ухаживают без абразивов. Подбор и выкрас — в шоуруме Стокдекор в Москве и Кирове.' }
  ],
  'statiya-art-beton.html': [
    { q: 'Что такое арт-бетон?', a: 'Арт-бетон — декоративное покрытие, которое имитирует бетонную поверхность: от гладкого бетона до грубой опалубочной фактуры. В Стокдекоре представлено направление «Арт-Бетон» Краски Бриз — 8 вариантов для стен, потолков и фасадов.' },
    { q: 'Сколько стоит арт-бетон за м²?', a: 'В каталоге Стокдекора цена материала «Арт-Бетон» Краски Бриз — от 550 ₽ за м² «от грунта до защиты». Итог зависит от варианта фактуры и фасовки.' },
    { q: 'Можно ли наносить арт-бетон на фасад?', a: 'Да, направление «Арт-Бетон» подходит для интерьера и фасада: стены, потолки, фасадные поверхности. Для улицы подбирают защитный состав под внешние условия.' },
    { q: 'Чем арт-бетон отличается от микроцемента?', a: 'Арт-бетон — декоративная фактура для стен, потолков и фасадов от 550 ₽/м². Микроцемент — бесшовная полимер-цементная система для пола, стен, мебели и столешниц с тремя фракциями, от 2 200 ₽/м².' },
    { q: 'Можно ли колеровать арт-бетон?', a: 'Да, по данным каталога Краски Бриз арт-бетон колеруется в любой оттенок. Подбор цвета и выкрас — в шоуруме Стокдекор.' }
  ],
  'statiya-zamsha-i-nubuk.html': [
    { q: 'Что такое декоративная штукатурка замша?', a: 'Это бархатистое матовое покрытие с эффектом замши или нубука. В каталоге Краски Бриз направление «Замша» включает 7 вариантов с разной глубиной ворса; у San Marco такой эффект дают краски Venere и Cadoro Velvet Argento.' },
    { q: 'Сколько стоит штукатурка под замшу?', a: 'Материал «Замша» Краски Бриз — от 560 ₽ за м². Venere San Marco — от 4 290 ₽ за 1 л, Cadoro Velvet Argento — от 3 990 ₽ за 1 л. Точный расчёт зависит от площади и фактуры.' },
    { q: 'Можно ли мыть покрытие под замшу?', a: 'Поверхность протирают слегка влажной мягкой тканью без абразивов. Для ванных и зон с частой мойкой лучше выбрать другое покрытие.' },
    { q: 'Где уместна замшевая фактура?', a: 'В спальнях, гостиных, гардеробных, лобби и зонах отдыха. Посмотреть выкрасы можно в шоуруме Стокдекор в Москве (Artplay) и Кирове.' }
  ],
  'statiya-kolirovka-po-ncs.html': [
    { q: 'Что такое колеровка по NCS?', a: 'NCS — международная система описания цвета. По вееру NCS в Стокдекоре колеруют материалы San Marco, а Краски Бриз — по веерам NCS и RAL; Cadoro Bianco колеруется в 140 оттенков NCS.' },
    { q: 'Можно ли заколеровать декоративную штукатурку в любой цвет?', a: 'В Стокдекоре для материалов San Marco подбор идёт по вееру NCS, для Краски Бриз доступно более 900 оттенков по веерам NCS и RAL. Микроцемент колеруется по NCS/RAL.' },
    { q: 'Зачем нужен колеруемый грунт Tintofis?', a: 'Tintofis создаёт цветовую подложку в тон финиша, обеспечивает равномерное впитывание и, по данным каталога, снижает расход краски на 30%. Расход: 10 л — до 100 м².' },
    { q: 'Где посмотреть выкрасы в Москве?', a: 'В шоуруме Стокдекор в Центре дизайна Artplay (ул. Нижняя Сыромятническая, 10, стр. 9, помещение 321) доступны 234 выкраса Cadoro, Cadoro Velvet и Marco Polo Luxury. Колеровка NCS/RAL — на месте.' }
  ],
  'statiya-shtukatura-na-potolok.html': [
    { q: 'Можно ли наносить декоративную штукатурку на потолок?', a: 'Да. Для потолка выбирают матовые и минеральные покрытия — Intonachino Minerale, Marmorino, Muratore bianco, арт-бетон. Работы ведут по технологической карте с грунтованием и защитным слоем.' },
    { q: 'Какие материалы подойдут для потолка?', a: 'В Стокдекоре для потолков подходят Intonachino Minerale, Marmorino, Muratore bianco (San Marco) и «Арт-Бетон» Краски Бриз. Ориентиры по цене — от 550 до 13 690 ₽ в зависимости от материала и фасовки.' },
    { q: 'Сколько стоит декоративная штукатурка на потолок?', a: 'Intonachino Minerale 25 кг — 12 890 ₽, Marmorino 25 кг — 13 690 ₽, Muratore bianco 25 кг — 10 590 ₽; арт-бетон Краски Бриз — от 550 ₽/м². Точный расчёт — после выбора фактуры и площади.' },
    { q: 'Нужен ли защитный слой на потолке?', a: 'Да, если выбранная система его предусматривает: финишный состав защищает фактуру и облегчает уход. Подбор — по технологической карте и в шоуруме Стокдекор.' }
  ]
};
const related = {
  'index.html': [['/ceny.html', 'Цены'], ['/mikrotsement.html', 'Микроцемент'], ['/venetsianskaya-shtukatura.html', 'Венецианская штукатурка']],
  'effekty.html': [['/venetsianskaya-shtukatura.html', 'Венецианская штукатурка'], ['/stati/art-beton/', 'Арт-бетон: гид'], ['/ceny.html', 'Цены']],
  'materialy.html': [['/ceny.html', 'Цены'], ['/mikrotsement.html', 'Микроцемент'], ['/stati/kolirovka-po-ncs/', 'Колеровка по NCS']],
  'sanmarco.html': [['/venetsianskaya-shtukatura.html', 'Венецианская штукатурка'], ['/stati/kolirovka-po-ncs/', 'Колеровка по NCS'], ['/ceny.html', 'Цены']],
  'kraski-briz.html': [['/mikrotsement.html', 'Микроцемент'], ['/stati/art-beton/', 'Арт-бетон: гид'], ['/stati/zamsha-i-nubuk/', 'Замша и нубук'], ['/ceny.html', 'Цены']],
  'showroom.html': [['/showroom-moskva.html', 'Шоурум в Москве'], ['/showroom-kirov.html', 'Шоурум в Кирове'], ['/stati/kolirovka-po-ncs/', 'Колеровка по NCS'], ['/ceny.html', 'Цены']],
  'ceny.html': [['/stati/dekorativnaya-shtukatura-v-vannoy/', 'Штукатурка в ванной'], ['/stati/kolirovka-po-ncs/', 'Колеровка по NCS']],
  'mikrotsement.html': [['/stati/art-beton/', 'Арт-бетон: гид'], ['/stati/dekorativnaya-shtukatura-v-vannoy/', 'Штукатурка в ванной']],
  'venetsianskaya-shtukatura.html': [['/stati/shtukatura-na-potolok/', 'Штукатурка на потолок']],
  'statiya-dekorativnaya-shtukatura-v-vannoy.html': [['/ceny.html', 'Цены'], ['/showroom.html', 'Шоурум и выкрасы'], ['/mikrotsement.html', 'Микроцемент Краски Бриз']],
  'statiya-art-beton.html': [['/kraski-briz.html', 'Краски Бриз: все направления'], ['/ceny.html', 'Цены'], ['/showroom.html', 'Шоурум и выкрасы']],
  'statiya-zamsha-i-nubuk.html': [['/kraski-briz.html', 'Краски Бриз: Замша'], ['/ceny.html', 'Цены'], ['/showroom.html', 'Шоурум и выкрасы']],
  'statiya-kolirovka-po-ncs.html': [['/showroom.html', 'Шоурум и выкрасы'], ['/ceny.html', 'Цены'], ['/material-tintofis.html', 'Tintofis']],
  'statiya-shtukatura-na-potolok.html': [['/material-intonachino-minerale.html', 'Intonachino Minerale'], ['/ceny.html', 'Цены'], ['/showroom.html', 'Шоурум и выкрасы']]
};
const relatedHints = {
  '/ceny': 'Стоимость материалов и работ',
  '/mikrotsement': 'Фактуры, цены и применение',
  '/venetsianskaya-shtukatura': 'Эффекты San Marco и расход',
  '/effekty': 'Каталог фактур и брендов',
  '/materialy': 'Составы, фасовки и цены',
  '/kraski-briz': 'Коллекции и направления',
  '/showroom': 'Адреса, карты и мастер-классы',
  '/showroom-moskva': 'Artplay: образцы и выкрасы',
  '/showroom-kirov': 'Филиал в Кирове',
  '/stati': 'Полезные статьи о материалах',
  '/stati/dekorativnaya-shtukatura-v-vannoy': 'Влагостойкие решения для ванной',
  '/stati/art-beton': 'Арт-бетон: фактуры, цены, технология',
  '/stati/zamsha-i-nubuk': 'Замша и нубук в декоре стен',
  '/stati/kolirovka-po-ncs': 'Колеровка по NCS и выкрасы',
  '/stati/shtukatura-na-potolok': 'Декоративная штукатурка на потолок',
  '/stati/karta-mira-iz-dekorativnoy-shtukaturki': 'Карта мира из штукатурки',
  '/stati/podgotovka-sten-pod-dekorativnuyu-shtukaturku': 'Подготовка стен под штукатурку',
  '/stati/instrumenty-dlya-dekorativnoy-shtukaturki-valik-kelmy-i-shpateli': 'Инструменты для штукатурки',
  '/stati/vidy-dekorativnoy-shtukaturki': 'Виды декоративной штукатурки',
  '/stati/pesochnaya-shtukatura': 'Песочная штукатурка',
  '/stati/mazanka': 'Мазанка в интерьере',
  '/stati/tysyacha-liniy': 'Тысяча линий на стене',
  '/stati/rzhavchina-i-okisly': 'Ржавчина и окислы',
  '/stati/metallicheskie-pokrytiya': 'Металлические покрытия',
  '/stati/master-klass-dekorativnaya-shtukatura-moskva': 'Мастер-классы в Москве'
};
const relatedHint = (url) => relatedHints[url.replace(/\.html$/, '').replace(/\/$/, '') || '/'] || 'Открыть раздел';

/* ---- Новые SEO-страницы и локальные страницы ---- */
const micro = briz.groups.find((g) => g.slug === 'microcement');
const venetian = effects.filter((e) => e.family === 'Венецианские');
const miniCard = (e) => `<a class="card reveal" href="/${effectFile(e)}"><div class="card__media"><img src="${imgAbs(e.mainLocal)}" alt="${escHtml(e.title)} — декоративное покрытие San Marco" loading="lazy" decoding="async"></div><div class="card__body"><span class="card__kicker">№${escHtml(e.number)} · ${escHtml(e.family)}</span><h3 class="card__title">${escHtml(e.title)}</h3><p class="card__copy">${escHtml(e.intro)}</p></div></a>`;
const microHtml = `
  <section class="page-head"><div class="container">
    <nav class="breadcrumbs" aria-label="Навигация"><a href="/">Главная</a><span>/</span><a href="/kraski-briz.html">Краски Бриз</a><span>/</span><span>Микроцемент</span></nav>
    <p class="eyebrow">Краски Бриз · Микроцемент</p>
    <h1 class="display">Микроцемент в Москве</h1>
    <p class="lead">Тонкослойное минеральное покрытие для стен, полов, фасадов, мебели и столешниц: матовая фактура, колеровка и защита поверхности. В Стокдекоре — образцы, расчёт материалов и подбор системы.</p>
    <div class="detail-actions"><button class="button button--accent pressable" type="button" data-call>Позвонить</button><a class="button pressable" href="/showroom.html">Приехать в шоурум</a><a class="button pressable" href="/ceny.html">Цены</a></div>
  </div></section>
  <section class="section"><div class="container detail-layout">
    <div class="detail-media"><div class="detail-visual"><img src="${imgAbs(micro.gallery?.[0])}" alt="Микроцемент Краски Бриз — декоративное покрытие для стен, полов и мебели" loading="eager" decoding="async"></div></div>
    <div>
      <p class="detail-kicker">Краски Бриз · микроцемент и микробетон</p>
      <h2 class="h2">Цена и характеристики</h2>
      <div class="price-block"><strong>от ${num(micro.priceFrom)} ₽ / м²</strong><span class="note">материал, от грунта до защитного слоя; зависит от варианта и фасовки</span></div>
      <ul class="spec-list">
        <li><span>Поверхности</span><span>${escHtml(micro.surfaces)}</span></li>
        <li><span>Варианты</span><span>${escHtml(micro.variantsLabel || micro.variants)}</span></li>
        <li><span>Цвет</span><span>${escHtml(micro.palette)}</span></li>
      </ul>
      <p class="detail-copy">${escHtml(micro.description)}</p>
      <ul class="feature-list">${micro.bullets.map((b) => `<li>${escHtml(b)}</li>`).join('')}</ul>
      <div class="tools-row">${micro.effects.map((x) => `<span>${escHtml(x)}</span>`).join('')}</div>
      <div class="tech-map"><p class="eyebrow">Как наносить микроцемент</p>${micro.steps.map((s, i) => `<div class="tech-step"><span class="tech-step__num">${String(i + 1).padStart(2, '0')}</span><div><strong>${escHtml(s.title)}</strong><p>${escHtml(s.text)}</p></div></div>`).join('')}</div>
      <div class="detail-actions"><button class="button button--accent pressable" type="button" data-call>Позвонить</button><a class="button pressable" href="/kraski-briz.html#briz-microcement">Все варианты Краски Бриз</a></div>
    </div>
  </div></section>
  <section class="section section--tight"><div class="container">
    <h2 class="h2">Где применяют микроцемент</h2>
    <p class="lead">Микроцемент подходит для стен и полов, фасадов, кухонных столешниц, мебели и предметов интерьера. Покрытие создаёт бесшовную матовую поверхность с лёгкими переходами тона и выдерживает влажную уборку. В шоуруме покажем образцы, подберём оттенок по NCS/RAL и рассчитаем расход на ваш объект.</p>
    <div class="detail-actions"><a class="button pressable" href="/kraski-briz.html">Краски Бриз — все направления</a><a class="button pressable" href="/showroom-moskva.html">Шоурум в Москве</a><a class="button pressable" href="/showroom-kirov.html">Шоурум в Кирове</a></div>
  </div></section>`;
pages.push({
  file: 'mikrotsement.html', route: { name: 'info' }, hash: '', noCapture: true, content: microHtml,
  title: 'Микроцемент в Москве: для стен, полов и мебели, цена от 2 200 ₽/м² | Стокдекор',
  description: 'Микроцемент Краски Бриз: тонкослойное покрытие для стен, полов, фасадов, мебели и столешниц. Цена от 2 200 ₽/м², образцы и колеровка в шоуруме Стокдекор в Москве и Кирове.',
  image: micro.gallery?.[0] || 'assets/og-cover.jpg', priority: '0.9', robots: 'index,follow',
  jsonLd: graph([
    breadcrumbs([{ name: 'Главная', url: `${BASE}/` }, { name: 'Краски Бриз', url: brizUrl }, { name: 'Микроцемент', url: `${BASE}/mikrotsement.html` }]),
    { '@type': 'WebPage', '@id': `${BASE}/mikrotsement.html#page`, url: `${BASE}/mikrotsement.html`, name: 'Микроцемент в Москве', inLanguage: 'ru-RU', about: 'Микроцемент Краски Бриз' }
  ]),
  faq: faqs['ceny.html'].slice(0, 1)
});

const venetianHtml = `
  <section class="page-head"><div class="container">
    <nav class="breadcrumbs" aria-label="Навигация"><a href="/">Главная</a><span>/</span><a href="/effekty.html">Эффекты</a><span>/</span><span>Венецианская штукатурка</span></nav>
    <p class="eyebrow">San Marco · Венецианские покрытия</p>
    <h1 class="display">Венецианская штукатурка в Москве</h1>
    <p class="lead">Венецианская штукатурка San Marco — покрытия с эффектом полированного мрамора и глубиной цвета: Stucco Veneziano, Marmorino, Marmo Antico. В шоуруме Artplay покажем образцы, подберём фактуру и оттенок, заколеруем по NCS.</p>
    <div class="detail-actions"><button class="button button--accent pressable" type="button" data-call>Позвонить</button><a class="button pressable" href="/showroom.html">Приехать в шоурум</a><a class="button pressable" href="/ceny.html">Цены</a></div>
  </div></section>
  <section class="section"><div class="container">
    <p class="eyebrow">Каталог · ${venetian.length} эффектов</p>
    <h2 class="h2">Виды венецианской штукатурки San Marco</h2>
    <p class="lead">Выберите фактуру по характеру поверхности: классический полированный мрамор, матовый марморино, состаренный мармо антико или сочетания с лессировкой. В каждой карточке — описание, технологическая карта и материалы.</p>
    <div class="grid-3 compact-card-grid">${venetian.map(miniCard).join('')}</div>
    <div class="detail-actions"><a class="button pressable" href="/material-marmorino.html">Материал Marmorino</a><a class="button pressable" href="/material-stucco-veneto.html">Stucco Veneto</a><a class="button pressable" href="/effekty.html">Все 26 эффектов</a></div>
  </div></section>
  <section class="section section--tight"><div class="container">
    <h2 class="h2">Венецианская штукатурка для стен и интерьера</h2>
    <p class="lead">Венецианская штукатурка создаёт на стене эффект мрамора с игрой света и глубиной. Для тёплых нейтральных интерьеров подходят Marmorino и Stucco Veneziano, для выразительных акцентов — Marmo Antico с лессировкой. Покрытие наносят по технологической карте San Marco; мастера Стокдекора выполняют работы под ключ.</p>
    <div class="detail-actions"><a class="button button--accent pressable" type="button" data-call>Позвонить</a><a class="button pressable" href="/sanmarco.html">О San Marco</a><a class="button pressable" href="/kraski-briz.html">Краски Бриз</a></div>
  </div></section>`;
pages.push({
  file: 'venetsianskaya-shtukatura.html', route: { name: 'info' }, hash: '', noCapture: true, content: venetianHtml,
  title: 'Венецианская штукатурка San Marco в Москве: виды, цены, материалы | Стокдекор',
  description: 'Венецианская штукатурка San Marco в Москве: Stucco Veneziano, Marmorino, Marmo Antico — 6 эффектов с техкартами. Выкрасы, колеровка NCS и нанесение мастерами в Artplay.',
  image: venetian[0]?.gallery?.[0] || 'assets/og-cover.jpg', priority: '0.9', robots: 'index,follow',
  jsonLd: graph([
    breadcrumbs([{ name: 'Главная', url: `${BASE}/` }, { name: 'Эффекты', url: effectsUrl }, { name: 'Венецианская штукатурка', url: `${BASE}/venetsianskaya-shtukatura.html` }]),
    { '@type': 'CollectionPage', '@id': `${BASE}/venetsianskaya-shtukatura.html#page`, url: `${BASE}/venetsianskaya-shtukatura.html`, name: 'Венецианская штукатурка San Marco', inLanguage: 'ru-RU', mainEntity: itemList('Венецианские эффекты San Marco', venetian.map((e) => ({ name: e.title, url: `${BASE}/${effectFile(e)}` }))) }
  ])
});

const cenyRows = products.map((p) => `<tr><td><a href="/${productFile(p)}">${escHtml(p.name)}</a><br><span class="note">${escHtml(p.header)}</span></td><td>от ${num(p.priceFrom)} ₽</td><td>${escHtml(p.prices.map((x) => x.pack).join(', '))}</td></tr>`).join('');
const brizRows = briz.groups.map((g) => `<tr><td><a href="/kraski-briz.html#briz-${g.slug}">${escHtml(g.title)}</a><br><span class="note">${escHtml(g.surfaces)}</span></td><td>${g.priceFrom != null ? `от ${num(g.priceFrom)} ₽` : (g.priceLabel || 'по запросу')}${g.unit === 'м²' ? ' / м²' : ''}</td><td>${escHtml(g.priceNote || 'материал, от грунта до защитного слоя')}</td></tr>`).join('');
const cenyHtml = `
  <section class="page-head"><div class="container">
    <nav class="breadcrumbs" aria-label="Навигация"><a href="/">Главная</a><span>/</span><span>Цены</span></nav>
    <p class="eyebrow">Стокдекор · цены</p>
    <h1 class="display">Цены на декоративную штукатурку</h1>
    <p class="lead">Стоимость материалов San Marco и Краски Бриз, фасовки и ориентиры по цене за м². Цены «от» носят информационный характер — актуальные значения и наличие уточняйте в шоуруме или по телефону.</p>
    <div class="detail-actions"><button class="button button--accent pressable" type="button" data-call>Позвонить</button><a class="button pressable" href="/showroom.html">Приехать в шоурум</a></div>
  </div></section>
  <section class="section"><div class="container">
    <h2 class="h2">Материалы San Marco</h2>
    <table class="price-table"><tbody>${cenyRows}</tbody></table>
    <p class="note">Цены указаны за фасовку и перенесены из каталога Стокдекора и каталога San Marco. Колеровка по NCS/RAL — в шоуруме.</p>
  </div></section>
  <section class="section section--tight"><div class="container">
    <h2 class="h2">Краски Бриз: цены по направлениям</h2>
    <table class="price-table"><tbody>${brizRows}</tbody></table>
    <p class="note">Цены Краски Бриз — ориентир за материал на 1 м² «от грунта до защитного слоя»; оттиски и трафареты в цену не входят. Итог зависит от варианта и фасовки.</p>
  </div></section>
  <section class="section section--tight"><div class="container">
    <h2 class="h2">Стоимость работ по нанесению</h2>
    <p class="lead">Нанесение декоративной штукатурки рассчитывается индивидуально: учитываются площадь, состояние основания, выбранная фактура и количество слоёв. Позвоните в шоурум или пришлите размеры — сориентируем по стоимости после уточнения деталей.</p>
    <div class="detail-actions"><a class="button pressable" href="/materialy.html">Весь каталог материалов</a><a class="button pressable" href="/effekty.html">Все эффекты</a><a class="button pressable" href="/kraski-briz.html">Краски Бриз</a></div>
  </div></section>`;
pages.push({
  file: 'ceny.html', route: { name: 'info' }, hash: '', noCapture: true, content: cenyHtml,
  title: 'Цены на декоративную штукатурку и материалы в Москве | Стокдекор',
  description: 'Цены на материалы San Marco и Краски Бриз: краски, грунты, декоративные штукатурки, микроцемент — от 2 200 ₽/м². Фасовки, ориентиры по стоимости и расчёт работ в шоуруме Стокдекор.',
  image: 'assets/og-cover.jpg', priority: '0.9', robots: 'index,follow',
  jsonLd: graph([
    breadcrumbs([{ name: 'Главная', url: `${BASE}/` }, { name: 'Цены', url: `${BASE}/ceny.html` }]),
    { '@type': 'WebPage', '@id': `${BASE}/ceny.html#page`, url: `${BASE}/ceny.html`, name: 'Цены на декоративную штукатурку и материалы', inLanguage: 'ru-RU' }
  ])
});

const branchExtra = {
  moscow: {
    file: 'showroom-moskva.html', titleCity: 'Москва',
    h1: 'Шоурум декоративных покрытий в Москве — Artplay',
    lead: 'Шоурум Стокдекор в Центре дизайна Artplay: здесь можно посмотреть и потрогать образцы San Marco и Краски Бриз, заказать выкрас, подобрать цвет по NCS/RAL и забрать материалы со склада.',
    address: 'Москва, ул. Нижняя Сыромятническая, 10, стр. 9, Центр дизайна Artplay, помещение 321',
    hours: 'Пн–сб, 10:00–18:00', phones: ['+7 495 109-29-77', '+7 925 289-55-83'],
    mapUrl: 'https://yandex.ru/maps/org/stokdekor/123768342778/',
    features: ['Выкрасы и образцы поверхностей — можно посмотреть и потрогать', 'Сделаем выкрас при вас — по выбранной фактуре и цвету', 'Подбор покрытия и цвета, колеровка на месте', 'Собственная мастерская и склад — материалы можно забрать сразу']
  },
  kirov: {
    file: 'showroom-kirov.html', titleCity: 'Киров',
    h1: 'Шоурум декоративных покрытий в Кирове',
    lead: 'Шоурум Стокдекор в Кирове: образцы San Marco и Краски Бриз, выкрасы, консультация и расчёт материалов на объект, покупка и самовывоз.',
    address: 'Киров, ул. Ленина, 190',
    hours: 'Пн–пт, 10:00–17:00', phones: ['+7 953 130-77-74', '+7 912 826-88-21'],
    mapUrl: 'https://yandex.ru/maps/?text=Киров%2C%20улица%20Ленина%2C%20190&z=17',
    features: ['Сделаем выкрас при вас — поможем выбрать фактуру и оттенок', 'Консультация и расчёт материалов на объект', 'Образцы San Marco и Краски Бриз в шоуруме', 'Покупка материалов и самовывоз, помощь с доставкой на объект']
  }
};
for (const [cityKey, b] of Object.entries(branchExtra)) {
  const bUrl = `${BASE}/${b.file}`;
  const html = `
  <section class="page-head"><div class="container">
    <nav class="breadcrumbs" aria-label="Навигация"><a href="/">Главная</a><span>/</span><a href="/showroom.html">Шоурум</a><span>/</span><span>${b.titleCity}</span></nav>
    <p class="eyebrow">Шоурум · ${b.titleCity}</p>
    <h1 class="display">${escHtml(b.h1)}</h1>
    <p class="lead">${escHtml(b.lead)}</p>
    <div class="detail-actions">${b.phones.map((ph, i) => `<a class="button pressable${i === 0 ? ' button--accent' : ''}" href="tel:${ph.replace(/[^\d+]/g, '')}">${escHtml(ph)}</a>`).join('')}<a class="button pressable" href="${b.mapUrl}" target="_blank" rel="noopener noreferrer">Построить маршрут</a></div>
  </div></section>
  <section class="section"><div class="container detail-layout">
    <div>
      <h2 class="h2">Адрес и часы работы</h2>
      <ul class="spec-list">
        <li><span>Город</span><span>${b.titleCity}</span></li>
        <li><span>Адрес</span><span>${escHtml(b.address)}</span></li>
        <li><span>Часы работы</span><span>${escHtml(b.hours)}</span></li>
        <li><span>Телефоны</span><span>${b.phones.map((ph) => `<a href="tel:${ph.replace(/[^\d+]/g, '')}">${escHtml(ph)}</a>`).join(', ')}</span></li>
      </ul>
      <p class="detail-copy">Приходите без записи: посмотрите образцы, выберите цвет, закажите колеровку и обсудите ремонт с мастерами. В шоуруме представлены San Marco и Краски Бриз, а также выкрасы для подбора оттенка.</p>
      <div class="detail-actions"><button class="button button--accent pressable" type="button" data-call>Позвонить</button><a class="button pressable" href="/showroom.html">Все шоурумы и карты</a><a class="button pressable" href="/ceny.html">Цены</a></div>
    </div>
    <div>
      <h2 class="h2">Что можно сделать в шоуруме</h2>
      <ul class="feature-list">${b.features.map((f) => `<li>${escHtml(f)}</li>`).join('')}</ul>
      <div class="detail-actions"><a class="button pressable" href="/effekty.html">Каталог эффектов</a><a class="button pressable" href="/materialy.html">Материалы</a><a class="button pressable" href="/kraski-briz.html">Краски Бриз</a></div>
    </div>
  </div></section>`;
  pages.push({
    file: b.file, route: { name: 'info' }, hash: '', noCapture: true, content: html,
    title: `${b.h1} — адрес, часы работы, телефон | Стокдекор`,
    description: `${b.h1}: ${b.address}. Часы работы: ${b.hours}. Телефоны: ${b.phones.join(', ')}. Образцы San Marco и Краски Бриз, выкрасы и колеровка.`,
    image: 'assets/og-cover.jpg', priority: '0.8', robots: 'index,follow',
    jsonLd: graph([
      breadcrumbs([{ name: 'Главная', url: `${BASE}/` }, { name: 'Шоурум', url: showroomUrl }, { name: b.titleCity, url: bUrl }]),
      { '@type': 'HomeAndConstructionBusiness', '@id': cityKey === 'moscow' ? `${BASE}/#moscow` : `${BASE}/#kirov`, name: `Стокдекор — шоурум декоративных покрытий, ${b.titleCity}`, url: bUrl, image: `${BASE}/assets/og-cover.jpg`, telephone: b.phones[0], priceRange: '₽₽', address: { '@type': 'PostalAddress', streetAddress: b.address, addressLocality: b.titleCity, addressCountry: 'RU' }, openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: cityKey === 'moscow' ? ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: cityKey === 'moscow' ? '10:00' : '10:00', closes: cityKey === 'moscow' ? '18:00' : '17:00' }], areaServed: b.titleCity }
    ]),
    related: [['/showroom.html', 'Все шоурумы и карты'], ['/ceny.html', 'Цены']]
  });
}

/* ---- Раздел «Статьи» ---- */
const tessutiImg = briz.groups.find((g) => g.slug === 'tessuti')?.gallery?.[0] || 'assets/og-cover.jpg';
const diyImg = effects[0]?.gallery?.[0] || effects[0]?.mainLocal || 'assets/og-cover.jpg';
const waxImg = briz.groups.find((g) => g.slug === 'vintage')?.gallery?.[0] || 'assets/og-cover.jpg';
const articles = [
  {
    file: 'statiya-mokryy-shelk.html', slug: 'mokryy-shelk', route: { name: 'article', param: 'mokryy-shelk' },
    title: 'Мокрый шёлк: что это, как наносится и чем заменить | Стокдекор',
    h1: 'Мокрый шёлк: что это и как его наносят',
    image: tessutiImg, date: '2026-12-22',
    excerpt: 'Разбираем эффект мокрого шёлка: из чего состоит покрытие, как его наносят пошагово, какие инструменты нужны и чем похожие фактуры представлены в Стокдекоре.',
    body: `
      <p>Мокрый шёлк — декоративное покрытие, которое создаёт на стене эффект мерцающей ткани с перламутровым переливом. Рисунок получается за счёт растяжки двух-трёх близких оттенков: свет меняет восприятие поверхности, и стена выглядит то теплее, то холоднее. Это не отдельная «краска», а система из базового слоя и декоративного финиша с защитой.</p>
      <h2>Где применяют мокрый шёлк</h2>
      <ul class="feature-list">
        <li>Гостиные, спальни, прихожие и кабинеты — там, где нужен мягкий акцент без яркого рисунка.</li>
        <li>Потолки и ниши: покрытие хорошо смотрится при направленном и рассеянном свете.</li>
        <li>Зоны с умеренной влажностью при использовании подходящего защитного слоя; для ванных и кухонь подбирайте влагостойкую систему.</li>
      </ul>
      <h2>Как наносят: пошагово</h2>
      <div class="tech-map">
        <div class="tech-step"><span class="tech-step__num">01</span><div><strong>Подготовка основания</strong><p>Поверхность очищают, выравнивают и грунтуют. Для рыхлых и впитывающих стен используйте укрепляющий грунт, для сложных оснований — подходящую грунтовку по инструкции производителя.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">02</span><div><strong>Базовый слой</strong><p>Базовое покрытие наносят ровным слоем и дают высохнуть. Именно от базы зависит итоговый оттенок и глубина эффекта.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">03</span><div><strong>Декоративный слой</strong><p>Финишную массу распределяют кельмой или шпателем, затем «растягивают» по поверхности в разных направлениях, создавая характерные переливы и волны. Работают небольшими участками, чтобы не было стыков.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">04</span><div><strong>Защита</strong><p>После высыхания наносят защитный состав, подходящий к выбранной системе: он облегчает уход и повышает стойкость к истиранию.</p></div></div>
      </div>
      <h2>Какие инструменты нужны</h2>
      <p>Обычно нужны набор шпателей или кельм, малярная лента, грунтовка, валик для базового слоя и защитный состав. Для сложных переходов мастера используют несколько кельм разной ширины. Расход зависит от фактуры и толщины слоя: точные значения смотрите в карточках материалов и технологических картах.</p>
      <h2>Чем заменить мокрый шёлк в Стокдекоре</h2>
      <p>Похожие переливы дают декоративные краски San Marco Cadoro и Cadoro Velvet: первая создаёт эффект жидкого шёлка с мягким блеском, вторая — бархатистую поверхность с серебристым свечением. В линейке Краски Бриз есть направление «Ткани и шёлк» — фактуры, имитирующие тканое полотно.</p>
      <p>Самый точный способ выбрать — приехать в шоурум в Москве (Artplay) или Кирове и посмотреть выкрасы при разном освещении. Позвоните нам, и мы подберём систему, рассчитаем материалы и при необходимости порекомендуем мастеров.</p>
      <div class="detail-actions"><a class="button button--accent pressable" href="/effekty/kraski-briz/#briz-tessuti">Краски Бриз: Ткани и шёлк</a><a class="button pressable" href="/materialy/cadoro-bianco/">Cadoro Bianco</a><a class="button pressable" href="/materialy/cadoro-velvet-argento/">Cadoro Velvet Argento</a></div>`
  },
  {
    file: 'statiya-dekorativnaya-shtukatura-svoimi-rukami.html', slug: 'dekorativnaya-shtukatura-svoimi-rukami', route: { name: 'article', param: 'dekorativnaya-shtukatura-svoimi-rukami' },
    title: 'Декоративная штукатурка своими руками: пошагово для начинающих | Стокдекор',
    h1: 'Декоративная штукатурка своими руками: пошаговый гид',
    image: diyImg, date: '2026-12-22',
    excerpt: 'Пошаговая инструкция для тех, кто хочет освоить декоративную штукатурку самостоятельно: подготовка стен, инструменты, техника нанесения и типичные ошибки.',
    body: `
      <p>Декоративную штукатурку можно нанести своими руками, если правильно подготовить стены и выбрать простую фактуру. Начинать лучше с небольших участков — например, стены в прихожей или акцентной зоны в гостиной. Ниже — понятный порядок действий и что понадобится.</p>
      <h2>Что понадобится</h2>
      <ul class="feature-list">
        <li>Грунт и материалы выбранной системы: база и декоративный финиш.</li>
        <li>Кельмы и шпатели разных размеров, валик или кисть для грунта, малярная лента и плёнка для защиты пола.</li>
        <li>Ведро для замеса, миксер и средства индивидуальной защиты.</li>
      </ul>
      <h2>Подготовка основания</h2>
      <p>Стена должна быть чистой, сухой и прочной. Трещины и перепады заделывают, старые осыпающиеся покрытия удаляют. Для рыхлых оснований используют укрепляющий грунт, для сильновпитывающих — грунт с подходящим расходом. Не забывайте выдерживать время сушки между слоями — это важно не меньше, чем сама техника.</p>
      <h2>Техника нанесения</h2>
      <div class="tech-map">
        <div class="tech-step"><span class="tech-step__num">01</span><div><strong>Базовый слой</strong><p>Базовый состав наносят валиком или кельмой равномерно, без пропусков, и дают высохнуть.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">02</span><div><strong>Фактурный слой</strong><p>Массу наносят небольшими участками и формируют рисунок кельмой, шпателем или валиком. Не разводите один участок дольше 5–10 минут — иначе появятся стыки.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">03</span><div><strong>Финиш и защита</strong><p>После полного высыхания поверхность при необходимости акцентируют лессировкой или покрывают защитным составом.</p></div></div>
      </div>
      <h2>Типичные ошибки новичков</h2>
      <ul class="feature-list">
        <li>Работа без грунта или по непросохшему основанию — покрытие может отслоиться.</li>
        <li>Попытка сделать сложную венецианскую фактуру с первого раза — лучше начать с простых текстур.</li>
        <li>Разные замесы на одном участке — цвет и фактура могут отличаться; замешивайте объём с запасом.</li>
        <li>Отсутствие защитного слоя — поверхность быстрее собирает загрязнения.</li>
      </ul>
      <h2>С чего начать в Стокдекоре</h2>
      <p>В каталоге представлены 26 эффектов San Marco с технологическими картами и 16 материалов, а Краски Бриз предлагают простые в работе системы: арт-бетон, винтаж, металлы и микроцемент. В шоуруме в Artplay можно взять образцы и потренироваться на выкрасе, а на практических мастер-классах (3–4 часа, 4 500 ₽) мы показываем технику нанесения и отвечаем на вопросы. Если сомневаетесь в своих силах, наши мастера выполнят работу под ключ.</p>
      <div class="detail-actions"><a class="button button--accent pressable" href="/effekty/">Все эффекты</a><a class="button pressable" href="/materialy/">Материалы</a><a class="button pressable" href="/showroom/">Шоурум и мастер-классы</a></div>`
  },
  {
    file: 'statiya-lak-i-vosk.html', slug: 'lak-i-vosk', route: { name: 'article', param: 'lak-i-vosk' },
    title: 'Лак и воск для декоративной штукатурки: зачем и как выбрать | Стокдекор',
    h1: 'Лак и воск для декоративной штукатурки',
    image: waxImg, date: '2026-12-22',
    excerpt: 'Зачем защищать декоративную штукатурку лаком или воском, чем отличаются матовые и глянцевые составы, как выбрать защиту для стен в разных помещениях.',
    body: `
      <p>Декоративная штукатурка — это не только фактура, но и поверхность, которая ежедневно контактирует с руками, мебелью, влагой и бытовой химией. Защитный слой — лак, воск или специальный финиш — продлевает срок службы покрытия и меняет его восприятие: делает цвет глубже, а фактуру — более выразительной или, наоборот, матовой.</p>
      <h2>Зачем нужна защита</h2>
      <ul class="feature-list">
        <li>Снижает истирание и риск появления пятен в местах частого контакта.</li>
        <li>Упрощает уход: большинство загрязнений удаляются мягкой влажной тряпкой.</li>
        <li>Позволяет регулировать блеск: от глубокого мата до лёгкого перламутрового сияния.</li>
      </ul>
      <h2>Воск или лак?</h2>
      <p><strong>Воск</strong> даёт мягкий бархатистый эффект, хорошо подходит для «тёплых» фактур и интерьеров, где важна тактильность. Он обычно требует периодического обновления в зонах активного контакта.</p>
      <p><strong>Лак</strong> образует более прочную плёнку, бывает матовым, полуматовым и глянцевым. Для прихожих, кухонь и общественных зон чаще выбирают износостойкие матовые составы; для декоративных акцентов — глянцевые или с эффектом мокрого камня.</p>
      <h2>Как выбрать</h2>
      <ol class="feature-list">
        <li>Учитывайте помещение: влажные зоны требуют влагостойкой системы, зоны с интенсивным движением — повышенной износостойкости.</li>
        <li>Сочетайте с фактурой: венецианскую штукатурку и марморино часто подчёркивают блеском, а фактурные и матовые покрытия — матовым финишем.</li>
        <li>Тестируйте на выкрасе: нанесите выбранный состав на небольшой образец и посмотрите при дневном и тёплом свете.</li>
      </ol>
      <h2>Уход</h2>
      <p>Не используйте абразивные губки и агрессивные растворители. Достаточно мягкой влажной уборки. Если защитный слой со временем потерял вид, его можно обновить локально или по всей площади — уточните совместимость составов у продавца.</p>
      <p>В Стокдекоре подберут защитный состав под выбранную систему San Marco или Краски Бриз и покажут образцы в шоуруме. Не уверены, что подойдёт именно вашему покрытию? Позвоните или приезжайте с фото — поможем.</p>
      <div class="detail-actions"><a class="button button--accent pressable" href="/materialy/">Материалы</a><a class="button pressable" href="/effekty/">Эффекты</a><a class="button pressable" href="/showroom/">Шоурум</a></div>`
  },
  {
    file: 'statiya-dekorativnaya-shtukatura-v-vannoy.html', slug: 'dekorativnaya-shtukatura-v-vannoy', route: { name: 'article', param: 'dekorativnaya-shtukatura-v-vannoy' },
    title: 'Декоративная штукатурка в ванной: влагостойкие решения и материалы | Стокдекор',
    h1: 'Декоративная штукатурка в ванной: что подойдёт и как защитить',
    image: 'assets/stati/vannaya/cover.webp', date: '2026-12-27',
    excerpt: 'Декоративная штукатурка в ванной: какие влагостойкие краски и покрытия San Marco и Краски Бриз подойдут, как подготовить стены и защитить отделку от влаги.',
    body: `
      <p>Декоративная штукатурка в ванной возможна, если выбрать систему для влажных помещений и защитить её. Для стен вне прямого душа подойдут супермоющиеся краски San Marco Riviera bianco и Maggiore bianco, для душевой зоны и пола — бесшовный микроцемент по гидроизоляции. Покрытие не заменяет гидроизоляцию, а работает поверх неё.</p>
      <div class="article-summary">
        <strong>Коротко</strong>
        <ul>
          <li>Для ванной выбирают влагостойкую систему и защитный слой, а не только красивую фактуру.</li>
          <li>Riviera bianco — супермоющаяся краска San Marco для влажных помещений: силоксан, защита от плесени, 1 класс стойкости к мокрому истиранию.</li>
          <li>Микроцемент Краски Бриз — бесшовное полимер-цементное покрытие для стен и пола, от 2 200 ₽/м².</li>
          <li>Зону прямого душа лучше закрыть плиткой, керамогранитом или микроцементом по гидроизоляции.</li>
        </ul>
      </div>
      <figure class="article-figure"><img src="/assets/stati/vannaya/cover.webp" srcset="/assets/stati/vannaya/cover-800.webp 800w, /assets/stati/vannaya/cover.webp 1600w" sizes="(max-width: 780px) 100vw, 780px" width="1600" height="904" alt="Ванная комната с декоративной штукатуркой тёплого серо-бежевого оттенка на стенах" loading="eager" decoding="async"><figcaption>Ванная с декоративной штукатуркой: тёплая фактура на стенах и латунная фурнитура.</figcaption></figure>
      <h2>Что выбрать для ванной</h2>
      <p>В Стокдекоре представлены покрытия San Marco и Краски Бриз для влажных зон. Ориентиры по назначению и цене:</p>
      <div class="table-wrap">
        <table class="price-table">
          <thead><tr><th>Материал</th><th>Где применять</th><th>Цена «от»</th></tr></thead>
          <tbody>
            <tr><td><a href="/materialy/riviera-bianco/">Riviera bianco</a></td><td>Краска для помещений с высокой влажностью: ванные, кухни, бассейны</td><td>2 490 ₽ / 1 л</td></tr>
            <tr><td><a href="/materialy/maggiore-bianco/">Maggiore bianco</a></td><td>Стойкая краска для стен и потолков</td><td>2 390 ₽ / 1 л</td></tr>
            <tr><td><a href="/effekty/kraski-briz/mikrotsement/">Микроцемент</a></td><td>Бесшовные стены, полы и столешницы</td><td>2 200 ₽ / м²</td></tr>
          </tbody>
        </table>
      </div>
      <p class="note">Цены — из каталога Стокдекора, «от». Стоимость зависит от фасовки, расхода и выбранной системы; актуальные значения уточняйте в шоуруме.</p>
      <h2>Краски San Marco для влажных стен</h2>
      <p><strong>Riviera bianco</strong> разработана для помещений с высоким уровнем влажности: в составе силоксан и защита от плесени, 1 класс стойкости к мокрому истиранию, расход — 8–10 м² на литр. Её наносят на стены и потолки вне зоны прямого душа.</p>
      <figure class="article-figure"><img src="/assets/products/riviera-bianco.webp" alt="Краска Riviera bianco San Marco для влажных помещений, ведро 10 л" loading="lazy" decoding="async"><figcaption>Riviera bianco — краска San Marco для ванных, кухонь и бассейнов.</figcaption></figure>
      <p><strong>Maggiore bianco</strong> — суперстойкая акриловая краска для нагруженных поверхностей: выдерживает более 10 000 циклов влажной уборки, устойчива к влаге и перепадам температур.</p>
      <h2>Штукатурка и микроцемент</h2>
      <p>Для стен ванной вне зоны душа подходят паропроницаемые минеральные системы San Marco — <a href="/materialy/intonachino-minerale/">Intonachino Minerale</a> и <a href="/materialy/marmorino/">Marmorino</a>. Они «дышат» и регулируют влажность, но им также нужен защитный финиш, а решение принимают после осмотра основания.</p>
      <p>Бесшовную поверхность даёт <a href="/effekty/kraski-briz/mikrotsement/">микроцемент Краски Бриз</a>: полимер-цементные системы применяют для стен, пола и столешниц. В ванной их укладывают по гидроизоляции и закрывают защитным финишем под нагрузку.</p>
      <figure class="article-figure"><img src="/assets/briz/microcement/photo-1.webp" alt="Ванная комната, отделанная микроцементом Краски Бриз" loading="lazy" decoding="async"><figcaption>Микроцемент даёт бесшовную поверхность без швов и стыков.</figcaption></figure>
      <figure class="article-figure"><img src="/assets/briz/microcement/photo-2.webp" alt="Столешница с раковиной под микроцементом в ванной" loading="lazy" decoding="async"><figcaption>Микроцемент подходит и для столешниц у раковины.</figcaption></figure>
      <h2>Как подготовить стены</h2>
      <div class="tech-map">
        <div class="tech-step"><span class="tech-step__num">01</span><div><strong>Осмотр и гидроизоляция</strong><p>Проверяют основание и заделывают трещины. В зоне душа и на полу сначала выполняют гидроизоляцию — декоративное покрытие её не заменяет.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">02</span><div><strong>Грунтование</strong><p>Рыхлые и впитывающие стены укрепляют грунтом <a href="/materialy/interofis-1-2/">Interofis 1:2</a>: концентрат разводят водой в пропорции 1:2. Под фактурные покрытия берут кварцевый грунт <a href="/materialy/colorquarzprimer/">ColorQuarzPrimer</a>.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">03</span><div><strong>Декоративный слой</strong><p>Краску наносят в два слоя по инструкции производителя, штукатурку — по технологической карте выбранного эффекта.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">04</span><div><strong>Защита и уход</strong><p>Для влажных зон подбирают защитный состав и моющее средство без абразивов. Загрязнения удаляют мягкой губкой.</p></div></div>
      </div>
      <h2>Частые ошибки</h2>
      <ul class="feature-list">
        <li>Наносить обычную штукатурку в душевую зону без гидроизоляции и защитного слоя.</li>
        <li>Экономить на грунте: без него сцепление хуже, а расход краски выше.</li>
        <li>Выбирать цвет по каталогу без выкраса: при влажном воздухе и тёплом свете оттенок выглядит иначе.</li>
      </ul>
      <h2>Где посмотреть материалы вживую</h2>
      <p>Приезжайте в шоурум Стокдекор в Москве (Центр дизайна Artplay, ул. Нижняя Сыромятническая, 10, стр. 9, помещение 321; пн–сб 10:00–18:00) или в Киров (ул. Ленина, 190; пн–пт 10:00–17:00). Покажем образцы, сделаем выкрас и рассчитаем материалы. Телефон в Москве — +7 495 109-29-77.</p>
      <div class="detail-actions"><button class="button button--accent pressable" type="button" data-call>Позвонить</button><a class="button pressable" href="/showroom/">Приехать в шоурум</a><a class="button pressable" href="/ceny/">Цены</a></div>
      <p class="article-meta">Автор: команда Стокдекор — шоурум декоративных покрытий San Marco и Краски Бриз в Москве и Кирове. Опубликовано: 27.12.2026 · Обновлено: 27.12.2026.</p>`
  },
  {
    file: 'statiya-art-beton.html', slug: 'art-beton', route: { name: 'article', param: 'art-beton' },
    title: 'Арт-бетон: что это, как наносят и где применяют | Стокдекор',
    h1: 'Арт-бетон: что это такое и как его наносят',
    image: 'assets/stati/art-beton/cover.webp', date: '2026-12-27',
    excerpt: 'Что такое арт-бетон и декоративная штукатурка под бетон: фактуры Краски Бриз, пошаговая технология нанесения, цены от 550 ₽/м² и примеры в интерьере.',
    howto: {
      name: 'Как нанести арт-бетон',
      steps: [
        { n: 'Основание', t: 'Очистка, выравнивание и грунт глубокого проникновения.' },
        { n: 'Декоративный слой', t: 'Нанесение бетонной массы кельмой или шпателем в один-два слоя с проработкой фактуры.' },
        { n: 'Защита', t: 'Финишный защитный состав под выбранную степень блеска.' }
      ]
    },
    body: `
      <p>Арт-бетон — декоративное покрытие, которое имитирует бетонную поверхность: с порами, следами кельмы или мягкими цветовыми переливами. В каталоге Стокдекора это направление «Арт-Бетон» Краски Бриз: 8 вариантов фактуры и степени глянца для стен, потолков и фасадов, цена материала — от 550 ₽/м².</p>
      <div class="article-summary">
        <strong>Коротко</strong>
        <ul>
          <li>Арт-бетон — декоративная имитация бетона: от гладкой поверхности до грубой опалубочной фактуры.</li>
          <li>Краски Бриз: 8 вариантов, поверхности — интерьер и фасад, колеровка в любой оттенок.</li>
          <li>Цена материала — от 550 ₽/м² «от грунта до защиты».</li>
          <li>Нанесение состоит из трёх этапов: основание → декоративный слой → защита.</li>
        </ul>
      </div>
      <figure class="article-figure"><img src="/assets/stati/art-beton/cover.webp" srcset="/assets/stati/art-beton/cover-800.webp 800w, /assets/stati/art-beton/cover.webp 1600w" sizes="(max-width: 780px) 100vw, 780px" width="1600" height="904" alt="Гостиная в стиле лофт с акцентной стеной из арт-бетона" loading="eager" decoding="async"><figcaption>Бетонная стена в гостиной: сочетание с тёплым деревом и мягким светом.</figcaption></figure>
      <h2>Арт-бетон Краски Бриз: факты</h2>
      <div class="table-wrap">
        <table class="price-table">
          <tbody>
            <tr><td>Направление</td><td>Арт-Бетон, Краски Бриз</td></tr>
            <tr><td>Вариантов фактуры</td><td>8</td></tr>
            <tr><td>Поверхности</td><td>Стены, потолки, фасад</td></tr>
            <tr><td>Цена материала</td><td>от 550 ₽ / м²</td></tr>
            <tr><td>Колеровка</td><td>В любой оттенок</td></tr>
          </tbody>
        </table>
      </div>
      <p class="note">Цена указана за материал «от грунта до защитного слоя»; итог зависит от варианта и фасовки.</p>
      <h2>Чем арт-бетон отличается от микроцемента</h2>
      <p>В каталоге Краски Бриз к бетонной теме относятся два направления. <a href="/effekty/kraski-briz/#briz-art-beton">«Арт-Бетон»</a> — декоративная фактура для стен, потолков и фасадов: гладкий бетон, грубый бетон, бетон с полуглянцем. <a href="/effekty/kraski-briz/mikrotsement/">«Микробетон и микроцемент»</a> — бесшовные полимер-цементные системы для пола, стен, мебели и столешниц с тремя фракциями, от 2 200 ₽/м². Для выразительной стены под бетон чаще берут арт-бетон, для бесшовного пола и столешницы — микроцемент.</p>
      <h2>Как наносят арт-бетон</h2>
      <div class="tech-map">
        <div class="tech-step"><span class="tech-step__num">01</span><div><strong>Основание</strong><p>Очистка, выравнивание и грунт глубокого проникновения.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">02</span><div><strong>Декоративный слой</strong><p>Нанесение бетонной массы кельмой или шпателем в один-два слоя с проработкой фактуры.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">03</span><div><strong>Защита</strong><p>Финишный защитный состав под выбранную степень блеска.</p></div></div>
      </div>
      <figure class="article-figure"><img src="/assets/briz/art-beton/photo-1.webp" alt="Фактура арт-бетона Краски Бриз: серый бетон с порами и неоднородным тоном" loading="lazy" decoding="async"><figcaption>Фактура арт-бетона с лёгкой неоднородностью тона.</figcaption></figure>
      <figure class="article-figure"><img src="/assets/briz/art-beton/photo-2.webp" alt="Зона отдыха с бетонной стеной арт-бетон, розовым креслом и постером" loading="lazy" decoding="async"><figcaption>Арт-бетон в интерьере: цементная стена и цветные акценты.</figcaption></figure>
      <h2>Где применяют арт-бетон</h2>
      <p>Покрытие выбирают для интерьеров в стиле лофт и минимализм, акцентных стен гостиных, кабинетов, кафе и витрин, а также для фасадов. Бетонная фактура хорошо сочетается с деревом, металлом, кожей и тёплым светом.</p>
      <h2>Похожие решения San Marco</h2>
      <p>В линейке San Marco бетонная тема раскрыта в эффектах с Concret Art: <a href="/effekty/sm-297-297-concret-art-c140---baza/">297 Concret Art C140 + база</a> и <a href="/effekty/sm-298-298-marcopolo-luxury-oro-zecchino--concret-art-c124---s120/">298 Marcopolo Luxury + Concret Art</a>. Основание для них — кварцевый грунт <a href="/materialy/colorquarzprimer/">ColorQuarzPrimer</a>.</p>
      <figure class="article-figure"><img src="/assets/effects/sm-297-297-concret-art-c140---baza/interior-1.webp" alt="Эффект Concret Art San Marco: бетонная стена в гостиной с серым диваном" loading="lazy" decoding="async"><figcaption>Concret Art San Marco в гостиной.</figcaption></figure>
      <h2>Где посмотреть фактуры</h2>
      <p>Приезжайте в шоурум Стокдекор в Москве (Artplay, ул. Нижняя Сыромятническая, 10, стр. 9, помещение 321; пн–сб 10:00–18:00) или в Киров (ул. Ленина, 190; пн–пт 10:00–17:00). Покажем образцы, сделаем выкрас и рассчитаем материалы. Телефон в Москве — +7 495 109-29-77.</p>
      <div class="detail-actions"><button class="button button--accent pressable" type="button" data-call>Позвонить</button><a class="button pressable" href="/showroom/">Приехать в шоурум</a><a class="button pressable" href="/ceny/">Цены</a></div>
      <p class="article-meta">Автор: команда Стокдекор — шоурум декоративных покрытий San Marco и Краски Бриз в Москве и Кирове. Опубликовано: 27.12.2026 · Обновлено: 27.12.2026.</p>`
  },
  {
    file: 'statiya-zamsha-i-nubuk.html', slug: 'zamsha-i-nubuk', route: { name: 'article', param: 'zamsha-i-nubuk' },
    title: 'Замша и нубук в декоре стен: фактуры, уход и цены | Стокдекор',
    h1: 'Замша и нубук в декоре стен: что это и как ухаживать',
    image: 'assets/stati/zamsha/cover.webp', date: '2026-12-27',
    excerpt: 'Декоративная штукатурка под замшу и нубук: фактуры Краски Бриз и San Marco, цены от 560 ₽/м², технология нанесения, правила ухода и где посмотреть выкрасы.',
    body: `
      <p>Замша и нубук в декоре стен — это бархатистые матовые покрытия с мягкой игрой света. В Стокдекоре это направление «Замша» Краски Бриз: 7 вариантов с разной глубиной ворса и оттенка, от 560 ₽/м², а также краски San Marco Venere и Cadoro Velvet Argento для такого же эффекта.</p>
      <div class="article-summary">
        <strong>Коротко</strong>
        <ul>
          <li>Замша и нубук — матовые бархатистые фактуры, которые создают ощущение мягкой ткани на стене.</li>
          <li>Краски Бриз «Замша»: 7 вариантов, любая цветовая гамма, цена материала — от 560 ₽/м².</li>
          <li>San Marco Venere — краска с эффектом замши; Cadoro Velvet Argento — вельвет с серебристым свечением.</li>
          <li>Фактура подходит для спален, гостиных, гардеробных и лобби, но не для влажных зон.</li>
        </ul>
      </div>
      <figure class="article-figure"><img src="/assets/stati/zamsha/cover.webp" srcset="/assets/stati/zamsha/cover-800.webp 800w, /assets/stati/zamsha/cover.webp 1600w" sizes="(max-width: 780px) 100vw, 780px" width="1600" height="904" alt="Спальня со стеной, отделанной декоративной штукатуркой под замшу" loading="eager" decoding="async"><figcaption>Замшевая фактура за изголовьем кровати: мягкий матовый оттенок и тёплый свет.</figcaption></figure>
      <h2>Замша или нубук: в чём разница</h2>
      <p>В отделке эти слова часто используют как синонимы: оба обозначают бархатистую матовую поверхность. В каталоге Краски Бриз направление так и называется — «Замша»: семь вариантов одного эффекта различаются глубиной ворса и оттенком. Выбор лучше делать по выкрасу при дневном и тёплом свете.</p>
      <h2>Материалы и цены</h2>
      <div class="table-wrap">
        <table class="price-table">
          <thead><tr><th>Покрытие</th><th>Особенность</th><th>Цена «от»</th></tr></thead>
          <tbody>
            <tr><td><a href="/effekty/kraski-briz/#briz-alcantara">Краски Бриз «Замша»</a></td><td>7 вариантов, интерьер, любая цветовая гамма</td><td>560 ₽ / м²</td></tr>
            <tr><td><a href="/materialy/venere/">Venere San Marco</a></td><td>Эффект замши, матовая бархатистая поверхность</td><td>4 290 ₽ / 1 л</td></tr>
            <tr><td><a href="/materialy/cadoro-velvet-argento/">Cadoro Velvet Argento</a></td><td>Вельвет с деликатным серебристым свечением</td><td>3 990 ₽ / 1 л</td></tr>
          </tbody>
        </table>
      </div>
      <p class="note">Цены — из каталога Стокдекора, «от»; расход и итог зависят от фактуры, основания и фасовки.</p>
      <h2>Как наносят</h2>
      <div class="tech-map">
        <div class="tech-step"><span class="tech-step__num">01</span><div><strong>Основание</strong><p>Ровная плоскость и грунт в тон будущего покрытия.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">02</span><div><strong>Замшевый слой</strong><p>Нанесение декоративного состава и распределение ворса.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">03</span><div><strong>Защита</strong><p>Мягкая фиксация без потери бархатистости.</p></div></div>
      </div>
      <figure class="article-figure"><img src="/assets/briz/alcantara/photo-1.webp" alt="Фактура штукатурки под замшу: пыльно-розовый бархатистый оттенок" loading="lazy" decoding="async"><figcaption>Замшевая фактура Краски Бриз в оттенке пыльной розы.</figcaption></figure>
      <figure class="article-figure"><img src="/assets/briz/alcantara/photo-2.webp" alt="Фактура штукатурки под нубук: тёмно-серый бархатистый оттенок" loading="lazy" decoding="async"><figcaption>Тот же эффект с другой глубиной ворса и оттенком.</figcaption></figure>
      <h2>Где уместна замша</h2>
      <p>Покрытие выбирают для спален, гостиных, гардеробных, лобби и зон отдыха — там, где важна тактильность и мягкий свет. В ванных и на кухнях, где поверхность часто моют, лучше выбрать другое покрытие.</p>
      <h2>Уход</h2>
      <p>Достаточно сухой или слегка влажной мягкой ткани без абразивов и агрессивной химии. Не трите поверхность щёткой и не используйте растворители.</p>
      <figure class="article-figure"><img src="/assets/products/venere.webp" alt="Краска Venere San Marco с эффектом замши, упаковка 1 л" loading="lazy" decoding="async"><figcaption>Venere — краска San Marco с матовым эффектом замши.</figcaption></figure>
      <h2>Похожие эффекты San Marco</h2>
      <p>Бархатистые системы собраны в направлениях <a href="/effekty/sm-293-293-marmo-antico---cadoro-velvet-baza/">293 Marmo Antico + Cadoro Velvet</a> и <a href="/effekty/sm-095-dekorativniy-effekt-095-cadoro-cadoro-velvet/">095 Cadoro + Cadoro Velvet</a>. Посмотреть образцы можно в шоуруме в Москве (Artplay, ул. Нижняя Сыромятническая, 10, стр. 9, помещение 321; пн–сб 10:00–18:00) и в Кирове (ул. Ленина, 190; пн–пт 10:00–17:00). Телефон в Москве — +7 495 109-29-77.</p>
      <figure class="article-figure"><img src="/assets/effects/sm-293-293-marmo-antico---cadoro-velvet-baza/extra-1.webp" alt="Интерьер с отделкой по системе Marmo Antico и Cadoro Velvet" loading="lazy" decoding="async"><figcaption>Бархатистая система Marmo Antico + Cadoro Velvet в интерьере.</figcaption></figure>
      <div class="detail-actions"><button class="button button--accent pressable" type="button" data-call>Позвонить</button><a class="button pressable" href="/showroom/">Приехать в шоурум</a><a class="button pressable" href="/ceny/">Цены</a></div>
      <p class="article-meta">Автор: команда Стокдекор — шоурум декоративных покрытий San Marco и Краски Бриз в Москве и Кирове. Опубликовано: 27.12.2026 · Обновлено: 27.12.2026.</p>`
  },
  {
    file: 'statiya-kolirovka-po-ncs.html', slug: 'kolirovka-po-ncs', route: { name: 'article', param: 'kolirovka-po-ncs' },
    title: 'Колеровка декоративной штукатурки по NCS: как подобрать цвет | Стокдекор',
    h1: 'Колеровка декоративной штукатурки по NCS',
    image: 'assets/stati/kolirovka/cover.webp', date: '2026-12-27',
    excerpt: 'Как заколеровать декоративную штукатурку по вееру NCS: какие материалы колеруются, зачем нужен колеруемый грунт Tintofis и как проверить цвет на выкрасе в шоуруме.',
    body: `
      <p>Колеровка декоративной штукатурки по NCS позволяет получить нужный оттенок и предсказуемый результат на стене. В Стокдекоре материалы San Marco колеруют по вееру NCS, Краски Бриз — по веерам NCS и RAL; для точного попадания в цвет берут выкрас и колеруемый грунт в тон финиша.</p>
      <div class="article-summary">
        <strong>Коротко</strong>
        <ul>
          <li>NCS — международная система описания цвета; по ней колеруют краски и штукатурки San Marco и Краски Бриз.</li>
          <li>Cadoro Bianco колеруется в 140 оттенков по NCS; у Краски Бриз — более 900 оттенков по веерам NCS и RAL.</li>
          <li>Tintofis — колеруемый грунт: создаёт цветовую подложку и снижает расход краски на 30%.</li>
          <li>Перед заказом объёма сделайте выкрас и посмотрите его при дневном и тёплом свете.</li>
        </ul>
      </div>
      <figure class="article-figure"><img src="/assets/stati/kolirovka/cover.webp" srcset="/assets/stati/kolirovka/cover-800.webp 800w, /assets/stati/kolirovka/cover.webp 1600w" sizes="(max-width: 780px) 100vw, 780px" width="1600" height="904" alt="Веер цветовых оттенков и образцы выкрасов декоративных покрытий на столе" loading="eager" decoding="async"><figcaption>Подбор цвета: веер оттенков и образцы фактур на столе дизайнера.</figcaption></figure>
      <h2>Что колеруется по NCS</h2>
      <div class="table-wrap">
        <table class="price-table">
          <thead><tr><th>Материал</th><th>Колеровка</th><th>Цена «от»</th></tr></thead>
          <tbody>
            <tr><td><a href="/materialy/cadoro-bianco/">Cadoro Bianco</a></td><td>140 оттенков по NCS</td><td>6 390 ₽ / 1 л</td></tr>
            <tr><td><a href="/materialy/tintofis/">Tintofis</a></td><td>Колеруемый грунт, любой оттенок NCS</td><td>1 490 ₽ / 1 л</td></tr>
            <tr><td><a href="/materialy/colorquarzprimer/">ColorQuarzPrimer</a></td><td>Кварцевый грунт, колеровка по NCS</td><td>990 ₽ / 1 л</td></tr>
            <tr><td><a href="/effekty/kraski-briz/mikrotsement/">Микроцемент Краски Бриз</a></td><td>Колеровка по NCS/RAL</td><td>2 200 ₽ / м²</td></tr>
          </tbody>
        </table>
      </div>
      <p class="note">Цены — из каталога Стокдекора, «от»; уточняйте фасовку и наличие в шоуруме.</p>
      <h2>Зачем нужен колеруемый грунт</h2>
      <p><strong>Tintofis</strong> готовит поверхность под декоративные покрытия, создавая идеальную цветовую подложку: обеспечивает равномерное впитывание краски и позволяет сэкономить дорогостоящий декоративный материал. Грунт колеруют в любой цвет по вееру NCS. Расход: 10 л — до 100 м², 4 л — до 40 м², 1 л — до 10 м².</p>
      <p><strong>ColorQuarzPrimer</strong> — колеруемый грунт с кварцевым наполнителем. Он создаёт шероховатую поверхность, которая улучшает сцепление фактурных покрытий. Расход: 10 л — до 60 м², 4 л — до 25 м², 1 л — до 10 м².</p>
      <figure class="article-figure"><img src="/assets/products/tintofis.webp" alt="Колеруемый грунт Tintofis San Marco, ведро 10 л" loading="lazy" decoding="async"><figcaption>Tintofis колеруется в любой цвет по вееру NCS.</figcaption></figure>
      <figure class="article-figure"><img src="/assets/swatches/cadoro/007-m401-m401.webp" alt="Выкрас Cadoro M401: тёплый бежевый оттенок с перламутровым переливом" loading="lazy" decoding="async"><figcaption>Выкрас Cadoro M401 из коллекции 95 выкрасов Cadoro.</figcaption></figure>
      <figure class="article-figure"><img src="/assets/swatches/cadoro-velvet/003-m601-m601.webp" alt="Выкрас Cadoro Velvet M601: светлый бежевый бархатистый оттенок" loading="lazy" decoding="async"><figcaption>Выкрас Cadoro Velvet M601: бархатистая фактура и мягкий оттенок.</figcaption></figure>
      <h2>Как подобрать цвет: 5 шагов</h2>
      <ol class="feature-list">
        <li>Определите желаемый оттенок по вееру NCS или покажите референс.</li>
        <li>Уточните, под каким освещением будет поверхность: дневной свет и тёплые лампы меняют восприятие цвета.</li>
        <li>Закажите выкрас на образце и посмотрите его в интерьере.</li>
        <li>Заколеруйте грунт в тон финиша — он даёт равномерное впитывание и экономит декоративный материал.</li>
        <li>Заказывайте материал одним замесом на весь объём: разные партии могут отличаться оттенком.</li>
      </ol>
      <h2>Где заколеровать и посмотреть выкрасы</h2>
      <p>В шоуруме Стокдекор в Москве (Artplay, ул. Нижняя Сыромятническая, 10, стр. 9, помещение 321; пн–сб 10:00–18:00) доступны 234 выкраса Cadoro, Cadoro Velvet и Marco Polo Luxury. Колеровку по NCS и RAL выполняем на месте; филиал в Кирове — ул. Ленина, 190 (пн–пт 10:00–17:00). Телефон в Москве — +7 495 109-29-77.</p>
      <div class="detail-actions"><button class="button button--accent pressable" type="button" data-call>Позвонить</button><a class="button pressable" href="/showroom/">Приехать в шоурум</a><a class="button pressable" href="/ceny/">Цены</a></div>
      <p class="article-meta">Автор: команда Стокдекор — шоурум декоративных покрытий San Marco и Краски Бриз в Москве и Кирове. Опубликовано: 27.12.2026 · Обновлено: 27.12.2026.</p>`
  },
  {
    file: 'statiya-shtukatura-na-potolok.html', slug: 'shtukatura-na-potolok', route: { name: 'article', param: 'shtukatura-na-potolok' },
    title: 'Декоративная штукатурка на потолок: идеи, материалы, технология | Стокдекор',
    h1: 'Декоративная штукатурка на потолок: идеи и технология',
    image: 'assets/stati/potolok/cover.webp', date: '2026-12-27',
    excerpt: 'Декоративная штукатурка на потолке: какие фактуры и материалы подойдут, как подготовить основание, почему важны светлые матовые оттенки и защитный слой.',
    howto: {
      name: 'Как нанести декоративную штукатурку на потолок',
      steps: [
        { n: 'Подготовка основания', t: 'Очистка, выравнивание, заделка трещин и защита пола и мебели плёнкой.' },
        { n: 'Грунтование', t: 'Укрепление основания и создание адгезии грунтом, подходящим под выбранную систему.' },
        { n: 'Декоративный слой', t: 'Нанесение в два слоя по технологической карте производителя.' },
        { n: 'Защита и лессировка', t: 'Финишный защитный или лессирующий состав, если он предусмотрен системой.' }
      ]
    },
    body: `
      <p>Декоративная штукатурка на потолке создаёт фактурную поверхность и скрывает мелкие неровности основания. Для потолков чаще выбирают светлые матовые составы — Intonachino Minerale, Marmorino, Muratore bianco или арт-бетон Краски Бриз; работы ведут по технологической карте производителя с обязательным грунтованием и защитным слоем.</p>
      <div class="article-summary">
        <strong>Коротко</strong>
        <ul>
          <li>Для потолка подходят матовые минеральные и бетонные фактуры: Intonachino Minerale, Marmorino, Muratore bianco, арт-бетон.</li>
          <li>Светлые оттенки визуально поднимают потолок, а матовая фактура мягко рассеивает свет.</li>
          <li>Цены материалов: от 550 ₽/м² за арт-бетон до 13 690 ₽ за 25 кг Marmorino.</li>
          <li>Технология: подготовка и грунт → декоративный слой в 2 слоя → защита по техкарте.</li>
        </ul>
      </div>
      <figure class="article-figure"><img src="/assets/stati/potolok/cover.webp" srcset="/assets/stati/potolok/cover-800.webp 800w, /assets/stati/potolok/cover.webp 1600w" sizes="(max-width: 780px) 100vw, 780px" width="1600" height="904" alt="Гостиная с потолком, отделанным декоративной штукатуркой светлого песочного оттенка" loading="eager" decoding="async"><figcaption>Светлый фактурный потолок в гостиной с тёплым вечерним светом.</figcaption></figure>
      <h2>Какие фактуры подходят для потолка</h2>
      <p>Для потолка лучше подходят матовые и минеральные покрытия: они мягко рассеивают свет и не дают резких бликов. Глянцевые системы, например венецианская штукатурка, на потолке отражают источники света — их выбирают осознанно и обязательно смотрят выкрас при направленном освещении.</p>
      <h2>Материалы и цены</h2>
      <div class="table-wrap">
        <table class="price-table">
          <thead><tr><th>Материал</th><th>Цена «от»</th><th>Расход</th></tr></thead>
          <tbody>
            <tr><td><a href="/materialy/intonachino-minerale/">Intonachino Minerale</a></td><td>25 кг — 12 890 ₽</td><td>до 18 м² в два слоя</td></tr>
            <tr><td><a href="/materialy/marmorino/">Marmorino</a></td><td>25 кг — 13 690 ₽</td><td>до 20 м² в два слоя</td></tr>
            <tr><td><a href="/materialy/muratore-bianco/">Muratore bianco</a></td><td>25 кг — 10 590 ₽; 1 кг — 1 190 ₽</td><td>до 20 м² (25 кг)</td></tr>
            <tr><td><a href="/effekty/kraski-briz/#briz-art-beton">Арт-Бетон Краски Бриз</a></td><td>от 550 ₽ / м²</td><td>зависит от варианта</td></tr>
          </tbody>
        </table>
      </div>
      <p class="note">Цены — из каталога Стокдекора, «от»; точный расчёт зависит от фактуры, площади и фасовки.</p>
      <h2>Технология нанесения на потолок</h2>
      <div class="tech-map">
        <div class="tech-step"><span class="tech-step__num">01</span><div><strong>Подготовка основания</strong><p>Потолок очищают, выравнивают, заделывают трещины; пол и мебель закрывают плёнкой.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">02</span><div><strong>Грунтование</strong><p>Основание укрепляют грунтом, подходящим под выбранную систему; под фактурные покрытия подойдёт кварцевый грунт <a href="/materialy/colorquarzprimer/">ColorQuarzPrimer</a>.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">03</span><div><strong>Декоративный слой</strong><p>Материал наносят в два слоя по технологической карте производителя, работая небольшими участками.</p></div></div>
        <div class="tech-step"><span class="tech-step__num">04</span><div><strong>Защита и лессировка</strong><p>Если система предусматривает финиш, наносят защитный или лессирующий состав — например, Velature.</p></div></div>
      </div>
      <figure class="article-figure"><img src="/assets/effects/sm-304-304-marmorino-classico-t505---marmorino-classico-t505-90---velature-baza/interior-1.webp" alt="Гостиная со стенами, отделанными штукатуркой Marmorino Classico" loading="lazy" decoding="async"><figcaption>Marmorino Classico в интерьере: минеральная фактура с мягким переливом.</figcaption></figure>
      <figure class="article-figure"><img src="/assets/effects/sm-301-dekorativniy-effekt-301-intonachino-minerale-t511-velature-a642-70/interior-1.webp" alt="Гостиная с фактурными стенами Intonachino Minerale" loading="lazy" decoding="async"><figcaption>Intonachino Minerale — минеральная фактура для стен и потолков.</figcaption></figure>
      <h2>Что учесть в работе</h2>
      <ul class="feature-list">
        <li>Свет: направленные светильники подчёркивают фактуру — смотрите выкрас под тем же светом, что будет в комнате.</li>
        <li>Основание: трещины и перепады заделывают до грунтования; для работы с потолком используйте устойчивую стремянку и защитите пол и мебель плёнкой.</li>
        <li>Температура и влажность: соблюдайте рекомендации производителя к условиям нанесения и сушке слоёв.</li>
      </ul>
      <h2>Где подобрать покрытие</h2>
      <p>В шоуруме Стокдекор в Москве (Artplay, ул. Нижняя Сыромятническая, 10, стр. 9, помещение 321; пн–сб 10:00–18:00) и в Кирове (ул. Ленина, 190; пн–пт 10:00–17:00) покажем образцы, сделаем выкрас и рассчитаем материалы. Для самостоятельной работы есть мастер-классы: 3–4 часа, 4 500 ₽. Телефон в Москве — +7 495 109-29-77.</p>
      <div class="detail-actions"><button class="button button--accent pressable" type="button" data-call>Позвонить</button><a class="button pressable" href="/showroom/">Приехать в шоурум</a><a class="button pressable" href="/ceny/">Цены</a></div>
      <p class="article-meta">Автор: команда Стокдекор — шоурум декоративных покрытий San Marco и Краски Бриз в Москве и Кирове. Опубликовано: 27.12.2026 · Обновлено: 27.12.2026.</p>`
  }
];

/* Статьи второй партии: JSON-файлы из scripts/articles-batch2 */
const batch2Dir = path.join(siteDir, 'scripts', 'articles-batch2');
if (fs.existsSync(batch2Dir)) {
  const batch2Files = fs.readdirSync(batch2Dir).filter((f) => f.endsWith('.json')).sort();
  for (const f of batch2Files) {
    const a = JSON.parse(fs.readFileSync(path.join(batch2Dir, f), 'utf8'));
    articles.push({
      file: a.file, slug: a.slug, route: { name: 'article', param: a.slug },
      title: a.title, h1: a.h1, image: a.image, date: a.date, excerpt: a.excerpt,
      body: a.body, howto: a.howto || null
    });
    if (a.faq) faqs[a.file] = a.faq;
    if (a.related) related[a.file] = a.related;
  }
}

const articleCard = (a) => `<a class="card reveal pressable" href="/stati/${a.file.replace(/^statiya-/, '').replace(/\.html$/, '')}/">
  <div class="card__media"><img src="${imgAbs(a.image)}" alt="${escHtml(a.h1)}" loading="lazy" decoding="async"></div>
  <div class="card__body"><span class="card__kicker">Статья · Стокдекор</span><h3 class="card__title">${escHtml(a.h1)}</h3><p class="card__copy">${escHtml(a.excerpt)}</p><div class="card__foot"><span class="note">Читать статью</span><span class="card__arrow" aria-hidden="true">→</span></div></div>
</a>`;

pages.push({
  file: 'stati.html', route: { name: 'articles' }, hash: '', noCapture: true,
  content: `<section class="page-head"><div class="container">
    <nav class="breadcrumbs" aria-label="Навигация"><a href="/">Главная</a><span>/</span><span>Статьи</span></nav>
    <p class="eyebrow">Журнал Стокдекор</p>
    <h1 class="display">Статьи о декоративных покрытиях</h1>
    <p class="lead">Понятные гиды по фактурам, материалам и уходу: как выбрать декоративную штукатурку, чем отличаются эффекты, как подготовить стены и не ошибиться с исполнением. Пишем то, что спрашивают в шоуруме.</p>
  </div></section>
  <section class="section"><div class="container"><div class="grid-3 compact-card-grid article-cards">${articles.map(articleCard).join('')}</div>
    <div class="detail-actions"><a class="button button--accent pressable" href="/effekty/">Подобрать эффект</a><a class="button pressable" href="/showroom/">Приехать в шоурум</a><a class="button pressable" href="/ceny/">Цены</a></div>
  </div></section>`,
  title: 'Статьи о декоративных покрытиях и штукатурке | Стокдекор',
  description: 'Статьи Стокдекора о декоративных покрытиях: подготовка стен, инструменты, виды штукатурки, карта мира, мазанка, песочная фактура, ржавчина и металлы, мастер-классы. Практические советы мастеров из Artplay.',
  image: tessutiImg, priority: '0.7', robots: 'index,follow',
  jsonLd: graph([
    breadcrumbs([{ name: 'Главная', url: `${BASE}/` }, { name: 'Статьи', url: `${BASE}/stati.html` }]),
    { '@type': 'CollectionPage', '@id': `${BASE}/stati.html#page`, url: `${BASE}/stati.html`, name: 'Статьи о декоративных покрытиях', inLanguage: 'ru-RU', mainEntity: itemList('Статьи Стокдекора', articles.map((a) => ({ name: a.h1, url: `${BASE}/${a.file}` }))) }
  ]),
  faq: [{ q: 'О чём статьи Стокдекора?', a: 'О декоративных покрытиях простыми словами: как выбрать фактуру и цвет, как наносят мокрый шёлк и другие эффекты, что нужно для самостоятельной работы, зачем защищать штукатурку лаком или воском.' }],
  related: [['/effekty/', 'Все эффекты'], ['/materialy/', 'Материалы'], ['/showroom/', 'Шоурум']]
});

/* Размеры WebP/JPEG-файлов для width/height (убирают сдвиг вёрстки на мобильных) */
function imageFileSize(rel) {
  try {
    const p = path.join(siteDir, String(rel).replace(/^\/+/, ''));
    const b = fs.readFileSync(p);
    if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
      const fmt = b.toString('ascii', 12, 16);
      if (fmt === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
      if (fmt === 'VP8L') { const v = b.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }; }
      if (fmt === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
    }
    if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(m)) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
  } catch (e) {}
  return null;
}
function addImgDims(html) {
  return String(html).replace(/<img\b[^>]*>/g, (tag) => {
    if (/\swidth="\d+"/.test(tag) && /\sheight="\d+"/.test(tag)) return tag;
    const src = (tag.match(/\ssrc="([^"]+)"/) || [])[1];
    if (!src || /^(https?:|data:)/.test(src)) return tag;
    const size = imageFileSize(src);
    if (!size) return tag;
    return tag.replace(/<img\b/, `<img width="${size.w}" height="${size.h}"`);
  });
}
function mobileTableHtml(html) {
  return String(html).replace(/<table\b[^>]*class="price-table"[^>]*>[\s\S]*?<\/table>/g, (table) => {
    const ths = [...table.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
    if (!ths.length) return table.replace(/class="price-table"/, 'class="price-table price-table--kv"');
    let i = 0;
    return table.replace(/<td\b([^>]*)>/g, (full, attrs) => {
      const label = ths[i % ths.length].replace(/"/g, '&quot;');
      i += 1;
      return `<td data-label="${label}"${attrs}>`;
    });
  });
}
function prepareArticleBody(body, image, h1) {
  const coverRel = String(image || '').replace(/^\/+/, '');
  let cleanBody = String(body || '');
  let coverFigure = null;
  const re = /<figure\b[^>]*class="article-figure"[^>]*>[\s\S]*?<\/figure>/g;
  for (const m of cleanBody.matchAll(re)) {
    const src = (m[0].match(/<img\b[^>]*\ssrc="([^"]+)"/) || [])[1] || '';
    if (src.replace(/^\/+/, '') === coverRel) { coverFigure = m[0]; cleanBody = cleanBody.replace(m[0], ''); break; }
  }
  if (!coverFigure) {
    coverFigure = `<figure class="article-figure"><img src="/${coverRel}" alt="${escHtml(h1)}" loading="eager" decoding="async"></figure>`;
  }
  coverFigure = addImgDims(coverFigure);
  if (!/\sloading=/.test(coverFigure)) coverFigure = coverFigure.replace(/<img\b/, '<img loading="eager"');
  if (!/fetchpriority=/.test(coverFigure)) coverFigure = coverFigure.replace(/<img\b/, '<img fetchpriority="high"');
  cleanBody = addImgDims(mobileTableHtml(cleanBody));
  return { body: cleanBody, coverFigure };
}

for (const a of articles) {
  const { body: articleBody, coverFigure } = prepareArticleBody(a.body, a.image, a.h1);
  pages.push({
    file: a.file, route: a.route, hash: '', noCapture: true,
    content: `<section class="page-head page-head--article"><div class="container">
      <nav class="breadcrumbs" aria-label="Навигация"><a href="/">Главная</a><span>/</span><a href="/stati/">Статьи</a><span>/</span><span>${escHtml(a.h1)}</span></nav>
      <p class="eyebrow">Статья · Стокдекор</p>
      <h1 class="display">${escHtml(a.h1)}</h1>
      <p class="lead">${escHtml(a.excerpt)}</p>
      <div class="page-head__cover">${coverFigure}</div>
    </div></section>
    <section class="section"><div class="container article-content">${articleBody}
      <div class="detail-actions"><a class="button button--accent pressable" href="/showroom/">Приехать в шоурум</a><a class="button pressable" href="/stati/">Все статьи</a></div>
    </div></section>`,
    title: a.title,
    description: a.excerpt,
    image: a.image, priority: '0.7', robots: 'index,follow',
    jsonLd: graph([
      breadcrumbs([{ name: 'Главная', url: `${BASE}/` }, { name: 'Статьи', url: `${BASE}/stati.html` }, { name: a.h1, url: `${BASE}/${a.file}` }]),
      { '@type': 'Article', '@id': `${BASE}/${a.file}#article`, headline: a.h1, description: a.excerpt, image: `${BASE}/${String(a.image).replace(/^\/+/, '')}`, datePublished: a.date, dateModified: a.date, inLanguage: 'ru-RU', author: { '@type': 'Organization', name: 'Стокдекор', url: `${BASE}/` }, publisher: { '@type': 'Organization', name: 'Стокдекор', url: `${BASE}/` }, mainEntityOfPage: `${BASE}/${a.file}` },
      ...(a.howto ? [{ '@type': 'HowTo', '@id': `${BASE}/${a.file}#howto`, name: a.howto.name, inLanguage: 'ru-RU', step: a.howto.steps.map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: s.n, text: s.t })) }] : [])
    ])
  });
}

for (const page of pages) {
  if (faqs[page.file]) page.faq = faqs[page.file];
  if (related[page.file]) page.related = related[page.file];
}

const template = cleanTemplate(rawTemplate);
const captureShell = template
  .replace(/<main id="app"[^>]*>[\s\S]*?<\/main>/i, '<main id="app" tabindex="-1"></main>')
  .replace(/<script src="\/?app\.js"><\/script>/, '<script>window.__FORCE_SPA__ = true;</script>\n  <script src="/app.js"></script>');
if (!captureShell.includes('window.__FORCE_SPA__')) throw new Error('Не удалось собрать _capture.html');

const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};
const server = http.createServer((req, res) => {
  try {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname === '/_capture.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(captureShell);
      return;
    }
    let rel = decodeURIComponent(u.pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.resolve(siteDir, '.' + rel);
    if (!file.startsWith(path.resolve(siteDir)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  } catch (err) {
    res.writeHead(500); res.end(String(err));
  }
});

function rewriteHashHrefs(html) {
  return html.replace(/href="#\/([^"]*)"/g, (full, rest) => {
    const clean = rest.replace(/&amp;/g, '&');
    const [pathPart, anchor = ''] = clean.split('#');
    const [rawPath, query = ''] = pathPart.split('?');
    const parts = rawPath.split('/').filter(Boolean);
    const name = parts[0] || 'home';
    const param = parts[1] ? decodeURIComponent(parts[1]) : '';
    const suffix = anchor ? `#${anchor}` : '';
    switch (name) {
      case 'home': return 'href="/"';
      case 'effects': case 'solutions': return 'href="/effekty.html"';
      case 'catalog': return 'href="/materialy.html"';
      case 'sanmarco': return 'href="/sanmarco.html"';
      case 'briz': return `href="/kraski-briz.html${suffix}"`;
      case 'showroom': return 'href="/showroom.html"';
      case 'product': {
        const p = products.find((x) => x.slug === param);
        return p ? `href="/${productFile(p)}"` : full;
      }
      case 'effect': case 'solution': {
        const e = effects.find((x) => x.id === param || x.number === param);
        return e ? `href="/${effectFile(e)}"` : full;
      }
      default: return full;
    }
  });
}

function makePage(page, content) {
  let html = template;
  const absUrl = `${BASE}/${page.file === 'index.html' ? '' : page.file}`;
  const img = abs(page.image);
  const clean = (re, value, label) => {
    if (!re.test(html)) throw new Error(`В шаблоне не найден тег: ${label}`);
    html = html.replace(re, () => value);
  };
  clean(/<title>[\s\S]*?<\/title>/i, `<title>${escHtml(page.title)}</title>`, 'title');
  clean(/<meta name="description" content="[^"]*">/i, `<meta name="description" content="${escAttr(page.description)}">`, 'description');
  clean(/<meta name="robots"[^>]*>/i, `<meta name="robots" content="${page.robots || 'index,follow'}" data-robots>`, 'robots');
  clean(/<link rel="canonical" href="[^"]*">/i, `<link rel="canonical" href="${absUrl}">`, 'canonical');
  clean(/<meta property="og:type" content="[^"]*">/i, '<meta property="og:type" content="website">', 'og:type');
  clean(/<meta property="og:title" content="[^"]*">/i, `<meta property="og:title" content="${escAttr(page.title)}">`, 'og:title');
  clean(/<meta property="og:description" content="[^"]*">/i, `<meta property="og:description" content="${escAttr(page.description)}">`, 'og:description');
  clean(/<meta property="og:url" content="[^"]*">/i, `<meta property="og:url" content="${absUrl}">`, 'og:url');
  clean(/<meta property="og:image" content="[^"]*">/i, `<meta property="og:image" content="${img}">`, 'og:image');
  clean(/<meta property="og:image:alt" content="[^"]*">/i, `<meta property="og:image:alt" content="${escAttr(page.title)}">`, 'og:image:alt');
  clean(/<meta name="twitter:title" content="[^"]*">/i, `<meta name="twitter:title" content="${escAttr(page.title)}">`, 'twitter:title');
  clean(/<meta name="twitter:description" content="[^"]*">/i, `<meta name="twitter:description" content="${escAttr(page.description)}">`, 'twitter:description');
  clean(/<meta name="twitter:image" content="[^"]*">/i, `<meta name="twitter:image" content="${img}">`, 'twitter:image');
  let jsonLd = page.jsonLd;
  if (page.faq) {
    const faqNode = faqPageNode(page.faq);
    jsonLd = jsonLd && jsonLd['@graph']
      ? { ...jsonLd, '@graph': [...jsonLd['@graph'], faqNode] }
      : { '@context': 'https://schema.org', '@graph': [jsonLd, faqNode] };
  }
  const ld = JSON.stringify(jsonLd, null, 2).replace(/</g, '\\u003c');
  clean(/<script type="application\/ld\+json">[\s\S]*?<\/script>/i, `<script type="application/ld+json">\n${ld}\n  </script>`, 'json-ld');
  const relatedHtml = page.related
    ? `<div class="related-links"><p class="related-links__title">Полезные разделы</p><nav class="related-links__grid" aria-label="Полезные разделы">${page.related.map(([url, label]) => `<a class="related-card pressable" href="${url}"><span class="related-card__title">${escHtml(label)}</span><span class="related-card__hint">${escHtml(relatedHint(url))}</span></a>`).join('')}</nav></div>`
    : '';
  let extras = '';
  if (page.faq) {
    extras += `<section class="section section--tight"><div class="container"><p class="eyebrow">Вопросы и ответы</p><h2 class="h2">Частые вопросы</h2><div class="faq-list">${page.faq.map((x) => `<details class="faq-item"><summary>${escHtml(x.q)}</summary><p>${escHtml(x.a)}</p></details>`).join('')}</div>${relatedHtml}</div></section>`;
  } else if (relatedHtml) {
    extras += `<section class="section section--tight"><div class="container">${relatedHtml}</div></section>`;
  }
  const safeContent = rewriteHashHrefs(content + extras);
  html = html.replace(/<main id="app"[^>]*>[\s\S]*?<\/main>/i, () => `<main id="app" tabindex="-1">${safeContent}</main>`);
  const routeScript = `<script>window.__PAGE_ROUTE__ = ${JSON.stringify(page.route)};</script>`;
  html = html.replace(/<script src="\/?app\.js"><\/script>/, () => `${routeScript}\n  <script src="/app.js"></script>`);
  if (page.file === '404.html') html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  <base href="/">');
  return html;
}

async function dump(hash) {
  const url = `http://127.0.0.1:${port}/_capture.html${hash}`;
  const { stdout: out } = await execFileAsync(chrome, [
    '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--disable-dev-shm-usage',
    '--window-size=1280,900', '--virtual-time-budget=3000', '--dump-dom', url
  ], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 90000, windowsHide: true });
  const match = out.match(/<main id="app"[^>]*>([\s\S]*?)<\/main>/i);
  if (!match) throw new Error(`Не удалось извлечь #app для ${hash || '(home)'}`);
  const content = match[1];
  if (!content.trim()) throw new Error(`Пустой #app для ${hash || '(home)'}`);
  return content;
}

let port = 0;
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;

  const generated = [];
  for (const page of pages) {
    const content = page.noCapture ? page.content : await dump(page.hash);
    if (!page.noCapture && page.file === 'effekty.html' && !content.includes(effects[effects.length - 1].title) && content.includes('data-effect-grid')) {
      console.warn('Внимание: на странице эффектов может быть неполный список');
    }
    let html = makePage(page, content);
    if (/href="#\//.test(html)) throw new Error(`Остались hash-ссылки в ${page.file}`);
    fs.writeFileSync(path.join(siteDir, page.file), html, 'utf8');
    generated.push(page.file);
    console.log(`✓ ${page.file} (${html.length} байт)`);
  }

  const lastmod = new Date().toISOString().slice(0, 10);
  const sitemapPages = pages.filter((p) => !p.noSitemap);
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapPages.map((p) => {
    const loc = `${BASE}/${p.file === 'index.html' ? '' : p.file}`;
    return `  <url>\n    <loc>${loc.replace(/&/g, '&amp;')}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <priority>${p.priority}</priority>\n  </url>`;
  }).join('\n')}\n</urlset>\n`;
  fs.writeFileSync(path.join(siteDir, 'sitemap.xml'), sitemap, 'utf8');
  console.log(`✓ sitemap.xml (${sitemapPages.length} URL)`);
  const llms = `# Стокдекор — декоративные покрытия San Marco и Краски Бриз

> Стокдекор — шоурум и мастерская декоративных покрытий в Москве (Центр дизайна Artplay, ул. Нижняя Сыромятническая, 10, стр. 9, помещение 321) и Кирове (ул. Ленина, 190). San Marco (Италия): 26 эффектов, 16 материалов, выкрасы Cadoro, Cadoro Velvet и Marco Polo Luxury. Краски Бриз (Россия): 9 направлений, включая арт-бетон, ржавчину и окислы, металлы, ткани и шёлк, камень и мрамор, замшу, микробетон и микроцемент.

## Ключевые страницы
- Главная: https://stockdecor.ru/ — декоративные покрытия San Marco и Краски Бриз, Москва и Киров
- Эффекты (26): https://stockdecor.ru/effekty.html
- Венецианская штукатурка: https://stockdecor.ru/venetsianskaya-shtukatura.html
- Материалы (16): https://stockdecor.ru/materialy.html
- San Marco: https://stockdecor.ru/sanmarco.html
- Краски Бриз: https://stockdecor.ru/kraski-briz.html
- Микроцемент: https://stockdecor.ru/mikrotsement.html
- Цены: https://stockdecor.ru/ceny.html
- Шоурум: https://stockdecor.ru/showroom.html
- Шоурум в Москве (Artplay): https://stockdecor.ru/showroom-moskva.html
- Шоурум в Кирове: https://stockdecor.ru/showroom-kirov.html

## Статьи
${articles.map((a) => `- ${a.h1}: ${BASE}/${a.file}`).join('\n')}

## Контакты
- Москва, Artplay: +7 495 109-29-77, +7 925 289-55-83; пн–сб 10:00–18:00
- Киров, ул. Ленина, 190: +7 953 130-77-74, +7 912 826-88-21; пн–пт 10:00–17:00
- Карта сайта: https://stockdecor.ru/sitemap.xml
`;
  fs.writeFileSync(path.join(siteDir, 'llms.txt'), llms, 'utf8');
  console.log('✓ llms.txt');
  console.log(`Готово: ${generated.length} HTML-файлов, ${sitemapPages.length} страниц в sitemap + 404.`);
} finally {
  server.close();
}
