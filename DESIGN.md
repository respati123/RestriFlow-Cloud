# RestriFlow design system

Aturan visual untuk seluruh produk RestriFlow (portal web `web-new-2` dan desktop). Warna sudah disetujui. `web-new-2/DESIGN_RULES.md` tetap menjadi aturan implementasi yang mengikat di kode, dan dokumen ini menjelaskan angka dan alasannya.

## Font

- Satu keluarga untuk semua: **Inter**, fallback `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.
- Tidak memakai font display terpisah. Heading cukup Inter dengan ketebalan 500.
- Angka di tabel dan metrik memakai `font-variant-numeric: tabular-nums`.

## Skala tipografi

| Token | Ukuran / line-height | Ketebalan | Dipakai untuk |
|---|---|---|---|
| `display` | 32 / 40 | 500 | Judul halaman utama (jarang) |
| `title-2xl` | 24 / 32 | 500 | Judul halaman, angka metrik |
| `title-lg` | 18 / 28 | 500 | Judul dialog, judul issue |
| `title-md` | 16 / 24 | 500 | Judul card, judul section |
| `body` | 14 / 20 | 400 | Teks UI default, label, sel tabel |
| `body-strong` | 14 / 20 | 500 | Nama, judul baris, tombol |
| `body-long` | 14 / 24 | 400 | Paragraf: deskripsi, komentar |
| `caption` | 12 / 16 | 400 | Tanggal, keterangan, label sekunder |

Aturan: hanya ketebalan 400 dan 500. Tidak ada `semibold` atau `bold`. Di luar tabel ini tidak ada ukuran lain.

## Spacing dan padding

- Skala 4px: 4, 8, 12, 16, 24, 32, 48. Tidak ada nilai di luar skala.
- Padding card: 16px.
- Padding dialog: 24px.
- Gutter halaman: minimal 16px di mobile, 24–32px di desktop.
- Jarak antar grup selalu lebih besar daripada jarak di dalam grup.

## Ukuran komponen

| Komponen | Tinggi | Radius |
|---|---|---|
| Tombol kecil | 32px | 6px |
| Tombol default | 36px | 6px |
| Input dan select | 36px | 6px |
| Baris tabel | 40–44px | 0 |
| Card | otomatis | 8px |
| Dialog dan popover | otomatis | 8px |
| Badge dan avatar | pill / lingkaran penuh | full |

## Elevation

- Card dan baris: tanpa shadow, cukup border 1px.
- Pengecualian: card notifikasi memakai `shadow-xs`, naik ke `shadow-sm` saat hover.
- Popover dan select: `shadow-md`.
- Dialog: `shadow-lg`.

## Warna

Palet sudah disetujui:
- Utama: cobalt `#2563eb` (terang), `#60a5fa` (gelap).
- Latar: `#f6f7fb` (terang), `#0b1020` (gelap).
- Teks: `#0f172a` utama, `#475569` muted (terang); `#e2e8f0` utama, `#94a3b8` muted (gelap).
- Garis: `#e2e8f0` (terang), `#1e293b` (gelap).
- Semantik: sukses `#15803d`, bahaya `#dc2626`, peringatan `#b45309` (selalu dengan ikon).
- Tone untuk status, prioritas, tipe, dan role: violet `#7c3aed`, teal `#0f766e`, dan tone lain di `components/ui/tone.ts`.

Warna dipakai untuk arti (status, aksi, peringatan), bukan dekorasi.

## Yang dihindari

- Gradient ungu-ke-biru di hero.
- Semua elemen rata tengah.
- `rounded-lg` di semua tempat. Radius mengikuti peran di tabel di atas.
- Emoji sebagai penanda section.
- Penomoran dekoratif (01, 02, 03) kalau urutannya tidak nyata.
- Accent bar di sisi card yang rounded.
- Shadow di semua card.
- Warna aksen untuk dekorasi.
