// Static site build: renders views/*.dve with DVE into dist/ using data/site.json + data/articles/*.json.
import DVE from '@neabyte/dve'
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const viewsDir = join(root, 'views')
const publicDir = join(root, 'public')
const distDir = join(root, 'dist')
const articlesDir = join(root, 'data', 'articles')

const siteData = JSON.parse(readFileSync(join(root, 'data', 'site.json'), 'utf8'))

export function loadArticles() {
  if (!existsSync(articlesDir)) return []
  return readdirSync(articlesDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(articlesDir, f), 'utf8')))
    .sort((a, b) => String(b.published_at).localeCompare(String(a.published_at)))
}

const dve = new DVE({
  resolveInclude: (path) => readFileSync(join(viewsDir, path), 'utf8'),
  onEmit: (event) => {
    if (event.eventKind === 'view:error') {
      console.error(`[dve] ${event.eventName}:`, event.eventError)
    }
  }
})

const home = dve.compile(readFileSync(join(viewsDir, 'pages', 'home.dve'), 'utf8'), 'home')
dve.validate(home, 'home')
const articlePage = dve.compile(readFileSync(join(viewsDir, 'pages', 'article.dve'), 'utf8'), 'article')
dve.validate(articlePage, 'article')
const privacyPage = dve.compile(readFileSync(join(viewsDir, 'pages', 'privacy.dve'), 'utf8'), 'privacy')
dve.validate(privacyPage, 'privacy')
const archivePage = dve.compile(readFileSync(join(viewsDir, 'pages', 'archive.dve'), 'utf8'), 'archive')
dve.validate(archivePage, 'archive')
const indeksPage = dve.compile(readFileSync(join(viewsDir, 'pages', 'indeks.dve'), 'utf8'), 'indeks')
dve.validate(indeksPage, 'indeks')

const PAGE_SIZE = 12
const HOME_LATEST = 12

const deskSlug = (name) => String(name).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

// Daftar desk diturunkan dari artikel yang benar-benar ada (urutan mengikuti
// site.desks, desk lain seperti "Nasional" menyusul alfabetis) agar navigasi,
// halaman desk, dan indeks selalu sinkron dengan data — termasuk artikel baru
// dari alur add-article.mjs.
export function computeDesks(articles, preferredOrder = []) {
  const byName = new Map()
  for (const a of articles) {
    if (!a.desk) continue
    if (!byName.has(a.desk)) byName.set(a.desk, [])
    byName.get(a.desk).push(a)
  }
  const orderOf = (name) => {
    const i = preferredOrder.indexOf(name)
    return i >= 0 ? i : preferredOrder.length + 1
  }
  return [...byName.entries()]
    .map(([name, items]) => ({ name, slug: deskSlug(name), count: items.length, articles: items }))
    .sort((x, y) => orderOf(x.name) - orderOf(y.name) || x.name.localeCompare(y.name))
}

// Kelompok artikel per bulan (Asia/Jakarta), terbaru dulu — artikel sudah
// terurut menurun berdasarkan published_at sehingga urutan grup mengikuti.
export function computeMonths(articles) {
  const keyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit' })
  const labelFmt = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', month: 'long', year: 'numeric' })
  const groups = new Map()
  for (const a of articles) {
    const d = new Date(a.published_at)
    if (Number.isNaN(d.getTime())) continue
    const key = keyFmt.format(d)
    if (!groups.has(key)) groups.set(key, { key, label: labelFmt.format(d), articles: [] })
    groups.get(key).articles.push(a)
  }
  return [...groups.values()].map((g) => ({ ...g, count: g.articles.length }))
}

function escXml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export function build({ quiet = false } = {}) {
  rmSync(distDir, { recursive: true, force: true })
  mkdirSync(distDir, { recursive: true })

  const articles = loadArticles()

  // Sampul lokal: artikel dapat membawa data WebP (base64) pada cover.data_webp.
  // Tulis sebagai berkas nyata dist/img/<slug>.webp agar gambar tampil dari domain
  // situs sendiri (GitHub Pages) dan tidak bergantung pada tunnel server Gapura.
  let imgCount = 0
  for (const article of articles) {
    const b64 = article.cover?.data_webp
    if (!b64) continue
    const imgDir = join(distDir, 'img')
    mkdirSync(imgDir, { recursive: true })
    writeFileSync(join(imgDir, `${article.slug}.webp`), Buffer.from(b64, 'base64'))
    imgCount++
  }
  if (!quiet && imgCount) console.log(`✓ img/ (${imgCount} sampul lokal)`)

  const desks = computeDesks(articles, siteData.site.desks || [])
  const months = computeMonths(articles)
  const shared = { site: siteData.site, socials: siteData.socials, desks }
  const featured = articles[0] || null
  const latest = articles.slice(1, 1 + HOME_LATEST)
  const totalPages = Math.max(1, Math.ceil(articles.length / PAGE_SIZE))

  // Beranda: cerita utama + daftar terbaru terbatas. Seluruh katalog hidup di
  // /halaman/N/, /desk/<slug>/, dan /indeks/ — beranda tidak lagi tanpa ujung.
  const homeHtml = dve.render(home, {
    ...shared,
    articles,
    featured,
    latest,
    totalCount: articles.length,
    totalPages,
    pageDescription: siteData.site.description,
    canonical: `${siteData.site.url}/`,
    ogImage: featured?.cover?.src || '',
    ogType: 'website'
  }, 'home:id')
  writeFileSync(join(distDir, 'index.html'), homeHtml)
  if (!quiet) console.log(`✓ index.html (utama + ${latest.length} terbaru dari ${articles.length} artikel)`)

  // Paginasi seluruh aliran artikel: /halaman/1/ … /halaman/N/
  for (let p = 1; p <= totalPages; p++) {
    const items = articles.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE)
    const pages = Array.from({ length: totalPages }, (_, i) => ({
      n: i + 1,
      url: `/halaman/${i + 1}/`,
      current: i + 1 === p
    }))
    const html = dve.render(archivePage, {
      ...shared,
      pageTitle: `Semua Berita — Halaman ${p}`,
      pageKicker: 'Arsip Berita',
      pageSub: `Halaman ${p} dari ${totalPages} · ${articles.length} artikel terbit, terbaru lebih dulu.`,
      items,
      pagination: {
        pages,
        prev: p > 1 ? `/halaman/${p - 1}/` : null,
        next: p < totalPages ? `/halaman/${p + 1}/` : null
      },
      pageDescription: `Semua berita Gapura Media, halaman ${p} dari ${totalPages} — politik, ekonomi, bursa, hukum, sosial, dan lingkungan.`,
      canonical: `${siteData.site.url}/halaman/${p}/`,
      ogImage: '',
      ogType: 'website'
    }, `halaman:${p}`)
    const dir = join(distDir, 'halaman', String(p))
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'index.html'), html)
  }
  if (!quiet) console.log(`✓ halaman/ (paginasi ${totalPages} halaman × ${PAGE_SIZE})`)

  // Halaman per desk: /desk/<slug>/
  for (const d of desks) {
    const html = dve.render(archivePage, {
      ...shared,
      pageTitle: `Desk ${d.name}`,
      pageKicker: 'Desk Berita',
      pageSub: `${d.count} artikel di desk ${d.name}, terbaru lebih dulu.`,
      items: d.articles,
      pagination: null,
      pageDescription: `Berita desk ${d.name} dari Gapura Media — ${d.count} artikel terbit dengan konteks dan sumber terverifikasi.`,
      canonical: `${siteData.site.url}/desk/${d.slug}/`,
      ogImage: '',
      ogType: 'website'
    }, `desk:${d.slug}`)
    const dir = join(distDir, 'desk', d.slug)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'index.html'), html)
  }
  if (!quiet) console.log(`✓ desk/ (${desks.length} desk: ${desks.map((d) => d.name).join(', ')})`)

  // Indeks artikel: /indeks/ — per desk + per bulan + pencarian klien.
  const indeksHtml = dve.render(indeksPage, {
    ...shared,
    months,
    totalCount: articles.length,
    pageDescription: 'Indeks lengkap artikel Gapura Media — cari dan telusuri semua berita per desk dan per bulan.',
    canonical: `${siteData.site.url}/indeks/`,
    ogImage: '',
    ogType: 'website'
  }, 'indeks:id')
  const indeksDir = join(distDir, 'indeks')
  mkdirSync(indeksDir, { recursive: true })
  writeFileSync(join(indeksDir, 'index.html'), indeksHtml)
  if (!quiet) console.log(`✓ indeks/ (${months.length} bulan, ${articles.length} artikel)`)


  // Halaman artikel
  for (const article of articles) {
    const others = articles.filter((a) => a.slug !== article.slug).slice(0, 3)
    const html = dve.render(articlePage, {
      ...shared,
      article,
      others,
      pageDescription: article.meta_description,
      canonical: `${siteData.site.url}/artikel/${article.slug}/`,
      ogImage: article.cover?.src || '',
      ogType: 'article'
    }, `article:${article.slug}`)
    const dir = join(distDir, 'artikel', article.slug)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'index.html'), html)
    if (!quiet) console.log(`✓ artikel/${article.slug}/`)
  }

  // Halaman Kebijakan Privasi
  const privacyHtml = dve.render(privacyPage, {
    ...shared,
    pageDescription: 'Kebijakan Privasi Gapura Media — standar perlindungan privasi pengunjung, transparansi pemrosesan data, dan tata kelola data di gapuramedia.my.id.',
    canonical: `${siteData.site.url}/privacy/`,
    ogImage: '',
    ogType: 'website'
  }, 'privacy:id')
  const privacyDir = join(distDir, 'privacy')
  mkdirSync(privacyDir, { recursive: true })
  writeFileSync(join(privacyDir, 'index.html'), privacyHtml)
  if (!quiet) console.log('✓ privacy/')

  // Sitemap: beranda, indeks, paginasi, desk, privasi, dan semua artikel.
  const urls = [
    `${siteData.site.url}/`,
    `${siteData.site.url}/indeks/`,
    ...Array.from({ length: totalPages }, (_, i) => `${siteData.site.url}/halaman/${i + 1}/`),
    ...desks.map((d) => `${siteData.site.url}/desk/${d.slug}/`),
    `${siteData.site.url}/privacy/`,
    ...articles.map((a) => `${siteData.site.url}/artikel/${a.slug}/`)
  ]
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${escXml(u)}</loc></url>`).join('\n')}\n</urlset>\n`
  writeFileSync(join(distDir, 'sitemap.xml'), sitemap)

  // RSS
  const items = articles.slice(0, 20).map((a) => `    <item>\n      <title>${escXml(a.headline)}</title>\n      <link>${escXml(`${siteData.site.url}/artikel/${a.slug}/`)}</link>\n      <guid>${escXml(`${siteData.site.url}/artikel/${a.slug}/`)}</guid>\n      <pubDate>${new Date(a.published_at).toUTCString()}</pubDate>\n      <description>${escXml(a.meta_description)}</description>\n    </item>`).join('\n')
  const feed = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel>\n    <title>${escXml(siteData.site.name)}</title>\n    <link>${escXml(siteData.site.url)}/</link>\n    <description>${escXml(siteData.site.description)}</description>\n    <language>id</language>\n${items}\n</channel></rss>\n`
  writeFileSync(join(distDir, 'feed.xml'), feed)

  writeFileSync(join(distDir, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${siteData.site.url}/sitemap.xml\n`)
  writeFileSync(join(distDir, '.nojekyll'), '')

  if (existsSync(publicDir)) cpSync(publicDir, distDir, { recursive: true })
  if (!quiet) console.log('✓ build selesai -> dist/')
  return { articles }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  build()
}
