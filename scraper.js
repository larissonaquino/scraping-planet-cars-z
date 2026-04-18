const { chromium } = require('playwright');
const fs = require('fs-extra');

const BASE_URL = 'https://www.planetcarsz.com';
const YEAR = 2008;
const INITIAL_PAGE = 1;
const MAX_PAGES = 10;

// delay simples (anti-block)
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function scrapeCarPage(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });

  const title = await page.locator('h2.post-header__heading').innerText().catch(() => '');
  console.log(`Título encontrado: ${title}`);

  let year = null;
  let brand = null;
  let model = null;

  const match = title.match(/(\d{4})\s+(.*)/);
  if (match) {
    year = match[1];
    const rest = match[2].split(' ');
    brand = rest[0];
    model = rest.slice(1).join(' ');
  }

  const images = await page.$$eval('img', imgs =>
    imgs
      .map(img => img.src)
      .filter(src => src && src.includes('cars'))
  );

  return { url, year, brand, model, images };
}

async function scrapeWithPagination(page, baseListingUrl, maxPages = 5) {
  const visitedLinks = new Set();
  const results = [];

  for (let p = INITIAL_PAGE; p <= maxPages; p++) {
    const url = `${baseListingUrl}${`/carros-fabricados-em-${YEAR}/`}?p=${p}`;
    console.log(`\n📄 Página ${p}: ${url}`);

    await page.goto(url, { waitUntil: 'domcontentloaded' });

    const links = await page.$$eval('a', anchors =>
      anchors
        .map(a => a.href)
        .filter(href => href.includes('/carros/'))
    );

    console.log(`Links encontrados na página ${p}: ${links.length}`);

    for (const link of links) {
      if (visitedLinks.has(link)) continue;

      visitedLinks.add(link);

      console.log(`🚗 Scraping: ${link}`);

      try {
        const data = await scrapeCarPage(page, link);
        results.push(data);

        // delay anti-bloqueio
        await sleep(1000 + Math.random() * 2000);
      } catch (err) {
        console.log(`❌ Erro em ${link}`, err.message);
      }
    }

    // pequeno delay entre páginas
    await sleep(2000);
  }

  return results;
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const START_URL = `${BASE_URL}`;

  const data = await scrapeWithPagination(page, START_URL, MAX_PAGES);

  await fs.writeJson(`cars-${YEAR}-pages-${INITIAL_PAGE}-${MAX_PAGES}.json`, data, { spaces: 2 });

  console.log(`✅ Scraping finalizado! Total: ${data.length} carros`);

  await browser.close();
})();