# Gapura Media — Situs Artikel

<p align="center">
  <img src="https://img.shields.io/badge/Stack-JavaScript-1E293B?style=flat-square&logo=javascript&logoColor=white" alt="Primary Stack: JavaScript" />
  <a href="https://gapuramedia.my.id"><img src="https://img.shields.io/badge/Live-gapuramedia.my.id-0F766E?style=flat-square" alt="Live: gapuramedia.my.id" /></a>
  <img src="https://img.shields.io/badge/License-MIT-475569?style=flat-square" alt="License: MIT" />
</p>

Situs resmi **Gapura Media** di [gapuramedia.my.id](https://gapuramedia.my.id): versi lengkap dan panjang dari setiap berita yang terbit sebagai carousel di Instagram dan Facebook [@gapuramedia](https://www.instagram.com/gapuramedia).

## Table of Contents

- [Stack](#stack)
- [Menambah artikel](#menambah-artikel)

## Stack

Sama seperti landing avenia.my.id: situs statis [DVE](https://www.npmjs.com/package/@neabyte/dve) (Deserve View Engine) + Node, di-build oleh GitHub Actions dan di-deploy ke GitHub Pages setiap push ke `main`.

- `views/` — template DVE (layout, partial, halaman beranda + artikel + arsip + indeks)
- Rute publik: `/` beranda ringkas (utama + 12 terbaru), `/halaman/N/` paginasi seluruh aliran artikel (12 per halaman), `/desk/<slug>/` arsip per desk, `/indeks/` indeks lengkap per desk dan per bulan dengan pencarian, `/artikel/<slug>/` artikel — semua digenerate `scripts/build.mjs` dari `data/articles/*.json` dan masuk sitemap
- `data/site.json` — identitas situs
- `data/articles/<slug>.json` — satu berkas per artikel (sumber kebenaran; beranda, sitemap, dan RSS digenerate dari sini)
- `public/` — aset statis (CSS, favicon, cover) + `CNAME`
- `scripts/build.mjs` — render `dist/`
- `scripts/add-article.mjs` — ubah draf Gapura yang sudah terbit (dari API dashboard) menjadi berkas artikel: `node scripts/add-article.mjs --draft <id>`

## Menambah artikel

Setiap konten Gapura yang terbit otomatis ditambahkan oleh otomatisasi Muse (mengambil draf terbit dari API, menjalankan `add-article.mjs`, lalu push berkas JSON artikelnya ke repo ini). Manual: jalankan perintah di atas lalu commit + push `data/articles/<slug>.json`.

---

## License

Licensed under MIT License. See [LICENSE](LICENSE) for full terms.

---

<p align="center">Maintained by <a href="https://github.com/aryarifki">Arya Rifki</a> · <a href="https://avenia.my.id">avenia.my.id</a></p>
