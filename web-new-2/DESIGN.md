# Design specification: Company directory & filterable card workspace

> Catatan proyek: `DESIGN_RULES.md` tetap menjadi aturan antarmuka yang mengikat untuk implementasi `web-new-2` saat ini. Dokumen ini mendokumentasikan bahasa visual dari screenshot referensi yang diberikan.

## Overview

Referensi menampilkan portal direktori perusahaan dengan kepadatan informasi sedang-tinggi di dalam bingkai aplikasi terang yang dipasangkan dengan rel navigasi vertikal gelap di sisi kiri. Alur baca bergerak dari header halaman dan pencarian global, ke panel filter multi-kriteria di kiri, lalu ke toolbar dan grid kartu 3 kolom di kanan. Permukaan putih bersih, kanvas abu-abu sejuk, aksen biru elektrik untuk aksi utama/status aktif, serta pill status hijau dan amber menjaga banyak metrik tetap mudah dipindai. Dokumen ini hanya mencatat area UI aplikasi di dalam kartu presentasi; chrome browser dan frame modal Pinterest di sekelilingnya dikeluarkan.

## Sources and evidence

| Source | State / viewport | Method | Limits |
| --- | --- | --- | --- |
| `uploaded_media_1795746347286.jpg` (diberikan 2026-11-27) | Screenshot desktop tunggal (tampilan default tab *Company List* dengan tombol kartu pertama tampak dalam state aksen biru) | Inspeksi visual | DOM dan CSS tidak diperiksa; UI berada di dalam frame presentasi yang diskalakan pada halaman Pinterest; ukuran viewport CSS asli, state responsif/mobile, fokus, loading, dan animasi tidak diketahui |

Evidence labels: **Measured**, **Observed**, **Estimated**, **Unknown**. Values in CSS px and image pixels are distinguished. Estimates are candidates, not verified source values.

## Colors

| Semantic token | Value / candidate | Role / element | Evidence / source |
| --- | --- | --- | --- |
| `color.surface.rail` | ≈ `#1C174A` | Rel navigasi kiri penuh tinggi | **Estimated**, screenshot referensi; tampak biru-indigo gelap |
| `color.surface.canvas` | ≈ `#F5F7FB` | Latar area kerja utama di belakang grid kartu | **Estimated**, screenshot referensi; abu-abu kebiruan terang |
| `color.surface.card` | ≈ `#FFFFFF` | Header atas, panel filter kiri, dan kartu direktori | **Observed**, screenshot referensi; putih solid |
| `color.surface.subtle` | ≈ `#F8FAFC` | Latar tombol sekunder/default (*Visit Company*) dan input | **Estimated**, screenshot referensi |
| `color.text.primary` | ≈ `#1E293B` | Judul halaman, nama kartu, nilai metrik, label aktif | **Estimated**, screenshot referensi; tinta gelap netral |
| `color.text.secondary` | ≈ `#64748B` | Subjudul lokasi, kategori kartu, label metadata, tab non-aktif | **Estimated**, screenshot referensi; abu-abu sedang |
| `color.border.subtle` | ≈ `#E2E8F0` | Garis pemisah header, panel filter, kartu, dan tombol outline | **Estimated**, screenshot referensi; garis tipis 1px |
| `color.action.primary` | ≈ `#3B66F5` | Tombol `+ Add new company`, tombol kartu aktif (`Visit Company`), item rail aktif, tab aktif, checkbox tercentang, slider range | **Estimated**, screenshot referensi; biru elektrik terang |
| `color.status.success.bg` / `.text` | ≈ `#DCFCE7` / ≈ `#15803D` | Pill status *All updated* | **Estimated**, screenshot referensi; hijau lembut dengan teks hijau tua |
| `color.status.warning.bg` / `.text` | ≈ `#FEF3C7` / ≈ `#D97706` | Pill status *Task pending* | **Estimated**, screenshot referensi; amber lembut dengan teks oranye/amber |
| `color.avatar.overflow` | ≈ `#1E293B` dengan teks `#FFFFFF` | Lingkaran `+20` pada tumpukan avatar kartu | **Estimated**, screenshot referensi |

Nilai warna di atas adalah kandidat visual dari gambar terkompresi (JPEG), bukan token CSS terukur atau hasil uji kontras WCAG.

## Typography

| Role | Family / stack / candidate | Size / weight / line height | Evidence / source |
| --- | --- | --- | --- |
| Page title (`Company Page`) | Geometric/humanist sans-serif (kandidat: Inter / Plus Jakarta Sans; keluarga tepat **Unknown**) | ≈ 18–20px (estimasi skala desktop), weight 600–700 | **Estimated**, screenshot referensi |
| Page subtitle & metadata | Sans-serif yang sama | ≈ 11–12px, weight 400 | **Estimated**, screenshot referensi |
| Section & card title (`Filter Companies`, nama perusahaan) | Sans-serif yang sama | ≈ 14–15px, weight 600 | **Estimated**, screenshot referensi |
| Body, filter labels, table/row values | Sans-serif yang sama | ≈ 12–13px, weight 400–500 | **Estimated**, screenshot referensi |
| Status pill & badge (`All updated`, `+20`) | Sans-serif yang sama | ≈ 11px, weight 500 | **Estimated**, screenshot referensi |
| Monospace / code | Tidak terlihat | **Unknown** | Tidak ada elemen kode pada screenshot |

Ukuran dan bobot di atas bersifat perkiraan visual; font stack terpasang tidak diperiksa dari CSS.

## Layout and spacing

Struktur shell menggunakan **3 wilayah tetap/terpisah**:
1. **Left icon rail** (lebar estimasi ≈ 56–64px): vertikal penuh dari atas ke bawah, ikon tersusun rata tengah secara horizontal dengan grup utama di atas dan utilitas akun di bawah.
2. **Top bar** (tinggi estimasi ≈ 64–72px): membentang di sebelah kanan rail, berisi judul + subjudul di kiri, search bar di tengah, serta ikon notifikasi, pesan, dan profil pengguna di kanan.
3. **Workspace body** (terbagi 2 kolom di bawah top bar):
   - **Filter sidebar** (lebar estimasi ≈ 220–250px): menempel di kiri dengan batas garis vertikal tipis, berisi 5 grup filter bertumpuk vertikal dengan pemisah horizontal.
   - **Main content area** (fleksibel memenuhi sisa lebar): padding luar estimasi ≈ 20–24px, berisi bar tab horizontal, toolbar kontrol + CTA, teks jumlah hasil, lalu grid 3 kolom dengan celah antar kartu estimasi ≈ 16px.

| Token / rule | Value / candidate | Applies to | Evidence / source |
| --- | --- | --- | --- |
| `layout.rail.width` | ≈ 56–64px | Left icon rail | **Estimated**, screenshot referensi |
| `layout.filter.width` | ≈ 220–250px | Panel *Filter Companies* | **Estimated**, screenshot referensi |
| `layout.grid.columns` | 3 kolom sejajar | Grid kartu perusahaan pada desktop | **Observed**, screenshot referensi |
| `space.grid.gap` | ≈ 16px | Jarak antar kartu di grid 3 kolom | **Estimated**, screenshot referensi |
| `space.card.padding` | ≈ 16–20px | Padding internal tiap kartu | **Estimated**, screenshot referensi |
| `radius.card` | ≈ 10–12px | Kartu direktori dan frame modal | **Estimated**, screenshot referensi |
| `radius.control` | ≈ 6–8px | Tombol, input pencarian, dropdown, logo ikon kartu | **Estimated**, screenshot referensi |

## Components

### Left icon rail
- **Anatomi**: Logo geometris biru di puncak, daftar ikon monokrom putih/redup dengan tinggi klik seragam, dan grup bawah berisi ikon keluar + avatar bulat pengguna.
- **State aktif**: Item terpilih (ikon gedung/perusahaan ke-4) dibungkus kotak membulat berwarna `color.action.primary` dengan ikon putih penuh. State hover/collapsed-expanded tidak terlihat (**Unknown**).

### Top header bar
- **Anatomi**: Judul halaman + metadata lokasi/departemen di kiri; input pencarian berbentuk kotak membulat dengan ikon kaca pembesar di tengah; klaster kanan berisi 2 ikon utilitas (lonceng, pesan) + avatar foto + nama + chevron dropdown.

### Filter sidebar (`Filter Companies`)
- **Anatomi**: Judul panel di atas, diikuti grup filter yang dipisahkan divider tipis:
  - Grid checkbox 2 kolom untuk opsi singkat (*Company numbers*, *Revenue*, *Industry*, *Employees*).
  - Dual-thumb range slider biru dengan label batas bawah (`1M` – `50M`).
  - Select dropdown di bagian bawah (*Available features*).
- **State**: Checkbox tercentang tampil solid biru dengan tanda centang putih; tidak tercentang tampil kotak outline tipis.

### Sub-tabs & action toolbar
- **Tab bar**: 2 tab horizontal dengan ikon kecil di kiri label (`Company List`, `Employee List`); tab aktif memakai teks biru dan garis bawah biru 2px.
- **Toolbar**: Pemilih mode tampilan (`View by`: grid aktif biru vs list abu-abu), dropdown `Sort by`, input `Search Companies`, dan tombol primer `+ Add new company`.

### Company summary card
- **Anatomi**:
  1. Baris atas: Logo merek dalam kotak membulat berwarna + judul tebal + subjudul kategori di kiri; tumpukan 3 avatar tumpang tindih + lingkaran `+20` di kanan.
  2. Baris status: Ikon klip + angka lampiran di kiri, diikuti pill status (`All updated` hijau atau `Task pending` amber).
  3. Daftar metrik: 3 baris key-value dengan ikon kecil (`Company Size`, `Revenue`, `Open projects`).
  4. Footer: Tombol lebar penuh (`Visit Company`).
- **Varian terlihat**: Kartu pertama menampilkan tombol footer solid biru (`color.action.primary`, teks putih), sedangkan 5 kartu lainnya memakai tombol putih dengan border halus. Shadow kartu sangat lembut/minimal.

## Assets and iconography

- **Ikonografi**: Ikon garis tipis (*outline/stroke*, estimasi stroke 1.5px) untuk navigasi rail, header, filter, dan metadata kartu; identitas paket ikon (mis. Lucide/Feather/Heroicons) **Unknown** tanpa inspeksi aset.
- **Avatar & logo**: Foto profil bulat dengan tumpukan avatar tumpang tindih (`-margin`) dan indikator jumlah `+20`; logo perusahaan di tiap kartu berupa ikon vektor dalam kotak berwarna.

## Responsive behavior

- Hanya 1 viewport desktop yang terlihat pada screenshot. Perilaku pada layar tablet/mobile (`390px`), penyembunyian/drawer untuk panel filter, dan perubahan jumlah kolom grid (mis. 3 → 2 → 1 kolom) bersifat **Unknown**.
- **Saran adaptasi (bukan observasi sumber)**: Pada layar sempit, panel *Filter Companies* dapat dipindahkan ke `Sheet`/drawer dan grid kartu diturunkan menjadi 1–2 kolom.

## Interaction and motion

- **Terlihat**: State aktif pada item rail, tab *Company List*, checkbox tercentang, tombol view-mode grid, dan varian tombol biru pada kartu pertama (mengindikasikan state hover atau fokus/seleksi).
- **Unknown**: Transisi, durasi animasi, perilaku klik dropdown/slider, serta state loading, error, dan empty state tidak terlihat pada gambar statis.

## Implementation guidance

- **Hal utama yang perlu dipertahankan** bila mengadaptasi gaya ini:
  - Kontras jelas antara rel navigasi gelap di kiri (`color.surface.rail`) dengan kanvas kerja abu-abu terang (`color.surface.canvas`) dan kartu putih (`color.surface.card`).
  - Hierarki pemindaian kartu yang konsisten: identitas + avatar di atas, status pill di tengah atas, 3 baris metrik ringkas, dan 1 CTA penuh di bawah.
  - Pemisahan filter persisten di kolom kiri dari toolbar pencarian/sortir di atas grid.
- **Catatan integrasi ke `web-new-2`**:
  - `web-new-2` saat ini menggunakan aturan ketat di `DESIGN_RULES.md` (primary = ink `#242B35`, tanpa shadow pada kartu, tanpa avatar stack, tanpa ikon di sebelah label yang sudah cukup jelas, dan sidebar terang). Jika referensi ini ingin diterapkan ke halaman tertentu di `web-new-2`, putuskan lebih dulu apakah aturan `DESIGN_RULES.md` tetap dipertahankan atau sebagian token (seperti rel gelap/aksen biru) diadopsi khusus.

## Unknowns and conflicts

- **Unknown**: Nilai CSS exact (hex, font-family, line-height, box-shadow), breakpoint responsif, state empty/loading/error, dan perilaku interaktif filter/sort/pagination.
- **Konflik dengan `DESIGN_RULES.md` di `web-new-2`**: Referensi ini memakai tombol primer biru, tumpukan avatar (*avatar stack*), ikon di samping hampir setiap label metrik, serta rel navigasi gelap—semuanya berbeda dari aturan di `DESIGN_RULES.md`.
