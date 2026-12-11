# Rencana: Dokumentasi database

Disepakati 11 Desember 2026. Belum ada kode yang diubah.

## Tujuan

User menyuruh AI agent, agent membaca file migration di repo, lalu mengirim struktur dan penjelasan lewat MCP. Hasilnya tampil di DBDesign (visual) dan di menu baru **Dokumentasi database** (detail, read-only). Portal tidak pernah konek ke database user.

Data disimpan di diagram DBDesign (`diagram_json`), jadi tidak perlu migrasi database.

## Di luar cakupan

Export Excel, field domain/owner/status, edit dokumentasi di web, introspeksi database, FK gabungan beberapa kolom, enum/view/trigger/function.

## Urutan rilis

`dbdesign` dulu (merge, deploy, cek production), baru `cloud`. Server lama membuang field yang tidak dikenalnya, jadi urutan ini wajib. Semua perubahan `dbdesign` harus tetap menerima diagram dan client lama.

## Bagian A: repo `dbdesign`

### A1. Model data (`apps/mcp/src/shared/index.ts`)

- `description?` (maks 1000 karakter) di tabel dan kolom.
- `indexes?` di tabel: `{id, name, columnIds[], expression?, unique, where?}`. Isi `columnIds` atau `expression`.
- `checks?` di tabel: `{id, name, expression}`.
- `type` kolom: dari daftar tetap menjadi teks dengan pola aman (`VARCHAR(60)`, `NUMERIC(18,4)`, `TIMESTAMP WITH TIME ZONE`, `TEXT[]`).
- `onDelete` tambah `RESTRICT` dan `SET DEFAULT`.
- Aturan relasi:
  - Tipe dibandingkan setelah dinormalkan (`BIGSERIAL` = `BIGINT`, `SERIAL` = `INTEGER`, `BOOL` = `BOOLEAN`, panjang diabaikan). Tanpa ini sebagian besar FK asli ditolak.
  - Target boleh juga punya unique index satu kolom.
- Field baru dibuat `optional`, bukan `default`, supaya "tidak dikirim" beda dengan "dikosongkan".
- `table.upsert` pada tabel yang sudah ada: `description`, `indexes`, `checks`, dan `description` kolom yang tidak dikirim **dipertahankan**. Kirim `""` atau `[]` untuk mengosongkan.
- Index yang menunjuk kolom yang sudah dihapus ikut dibuang.
- `position` boleh tidak dikirim; server menaruh tabel di grid kosong.
- `schemaUpdatedAt` per database, diisi server saat isi berubah (geser kartu tidak dihitung).

Cek: tes untuk diagram lama tetap valid, field dipertahankan saat upsert, dan FK `BIGINT` ke `BIGSERIAL` diterima.

### A2. Export SQL (`apps/server/src/sql.ts`)

- Satu fungsi pemeriksa untuk teks bebas (default, check, ekspresi dan `where` index): tolak `;`, `--`, `/*`, serta tanda kutip atau kurung yang tidak seimbang.
- Tulis `CHECK` di `CREATE TABLE`, dan `CREATE [UNIQUE] INDEX` sesudahnya.
- Default berupa ekspresi (`NOW()`, `'draft'::text`) diterima.
- Tipe lama tetap ditulis huruf besar; tipe lain ditulis apa adanya.

Cek: tes output SQL untuk index dan check, dan tes penolakan teks yang menyelipkan statement kedua.

### A3. Operasi massal dan MCP (`apps/server/src/index.ts`, `apps/mcp/src/handler.ts`)

- Endpoint operations menerima `operations` (maks 200) selain `operation`. Satu transaksi, versi naik satu, validasi di akhir, gagal satu batal semua.
- `dbdesign_diagram_apply` menerima `operations` dan membalas ringkas: `{version, applied, missingDescriptions}`, bukan seluruh diagram.
- `dbdesign_project_get` tambah filter opsional `databaseId`, `tableNames`, dan `summary` (hanya id dan nama).
- Deskripsi tool memuat aturan wajib di bagian "Aturan agent".
- Jalankan `npm run catalog -w @dbdesign/mcp`.

Cek: tes batch atomik dan satu versi; `npm test` dan `npm run build`.

## Bagian B: repo `cloud`

### B1. Panel detail di canvas (`web-new-2/src/features/dbdesign`)

- `dbdesign.model.ts`: tipe baru.
- `components/table-inspector.tsx`: tampilkan fungsi, index, dan check secara read-only. Pilihan tipe harus tetap menampilkan tipe di luar daftar, tidak menggantinya.

Cek: edit nama kolom, undo, dan simpan tidak menghilangkan fungsi, index, atau check.

### B2. Halaman Dokumentasi database

- Rute `/w/:id/design/docs[/:tableId]`, menu di bagian Design.
- File: `portal.model.ts`, `portal-route.ts` dan tesnya, `portal-sidebar.view.tsx`, `portal.view.tsx`, `workspace.view.tsx`, locale `en` dan `id`.
- Baru: `features/dbdesign/views/database-docs.view.tsx` dan helper pencarian/relasi beserta tesnya.
- Data dari `dbdesignApi.get` yang sudah ada; viewer boleh membaca.
- Kiri: pilih database, cari nama tabel atau kolom. Kanan: fungsi tabel, kolom, index, check, relasi dua arah yang bisa diklik.
- Tampilkan "terakhir diperbarui", "belum ada penjelasan" beserta jumlahnya, dan keadaan kosong kalau workspace belum punya DBDesign.
- Ikuti `DESIGN_RULES.md`; cek di 390px dan 1440px.

### B3. Panduan MCP (`server/src/services/mcp-guides.ts`)

- Tambah bagian "Aturan agent" di `shared`, naikkan `GUIDE_VERSION`.
- Jalankan `bun run mcp:catalog` (menulis ke database yang ditunjuk `.env`).

Cek: `cloud:typecheck`, `cloud:lint`, `cloud:test`, `cloud:build`, `api:typecheck`, tes server dengan `TEST_DATABASE_URL`.

## Aturan agent (isi panduan MCP)

1. Ambil struktur dari file migration di repo, jalankan berurutan sampai keadaan akhir. Jangan mengarang.
2. **Wajib** isi fungsi setiap tabel dan kolom.
3. Tulis tipe, default, `ON DELETE`, index, dan check persis seperti di migration. `deleted_at` ditulis sebagai kolom biasa, `softDelete` tetap `false`.
4. Sinkron ulang: baca yang sudah ada, cocokkan berdasarkan nama, **pakai id yang lama** (story terhubung ke id tabel). Kalau migration me-`RENAME` tabel atau kolom, pakai id lamanya dengan nama baru.
5. Sebelum menghapus tabel atau kolom, tunjukkan daftarnya ke user dan tunggu persetujuan.

## Risiko

- "Wajib" hanya instruksi. Server tetap menerima fungsi kosong; jumlahnya terlihat di balasan tool dan di halaman.
- Dokumentasi basi kalau agent tidak dijalankan lagi setelah ada migration baru.
- Rename kolom di canvas tidak mengubah teks di dalam check atau ekspresi index.
- Export SQL belum membuat tipe enum atau extension yang dirujuk.
- File migration Pari belum dibaca, jadi bisa ada pola SQL yang belum tertampung.
