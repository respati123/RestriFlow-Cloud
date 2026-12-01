# Planning workspace melalui MCP

Satu workspace adalah satu project. PM mengunggah BRD di tab **Documents** (`PDF`, `DOCX`, `MD`, atau `TXT`, maksimal 10 MB). Server mengekstrak teks untuk agent dan menyimpan file asli. PDF berbasis gambar yang tidak memiliki lapisan teks belum dapat diproses; lakukan OCR sebelum diunggah.

## Alur standar tim

Standar artefak tim (CLOUD-001) memakai Scrum: epic adalah fitur dengan kode seperti `AUTH-001`, task di bawah epic adalah tiket satu role dengan kode seperti `AUTH-001-BE-2`, dan subtask adalah langkah yang ditambahkan engineer. Grilling dan discovery PM tetap di repo produk lokal; yang masuk ke cloud hanya spec beserta keputusannya.

| Langkah | Role | Tool MCP | Disetujui oleh |
|---|---|---|---|
| Epic | PM | `issue_draft` type `epic` dengan `featurePrefix` (misalnya `AUTH`) | PM mem-publish di portal |
| Spec | PM | `epic_document_draft` kind `spec`, semua bagian wajib diisi | PM di portal |
| Acceptance criteria | PM | `acceptance_criterion_add` (Given / When / Then), `acceptance_criterion_update`, `acceptance_criterion_strike` | bersama spec; spec tanpa AC aktif tidak bisa disetujui |
| Desain teknis | Tech lead | `epic_document_draft` kind `design`, lalu `acceptance_criterion_map` per AC | tech lead di portal, setelah spec disetujui |
| Kontrak API | Tech lead | `epic_document_draft` kind `contract` | tech lead di portal, setelah desain disetujui |
| Tiket | Tech lead | `ticket_draft` (field tiket, `acNumbers`, `dependsOn`), `ticket_update`, `ticket_readiness` | PM atau tech lead mem-publish; tiket masuk sprint hanya kalau lolos Definition of Ready |
| Pengerjaan | Engineer | `ticket_read`, `subtask_add`, `subtask_update_status` | — |
| Test case | QA | `criterion_test_case_write` per AC | — |

- Semua role bisa membaca `epic_documents_read`, `acceptance_criteria_list`, `ticket_read`, dan `ticket_readiness`.
- Spec, desain, dan kontrak bisa direvisi dengan `epic_document_revise`; revisi mengembalikan dokumen ke draft. Desain yang dibangun di atas spec lama ditandai `stale`.
- Key agent tidak pernah menyetujui dokumen; persetujuan selalu oleh orang di portal.
- Memecah pekerjaan menjadi task sekarang tugas tech lead. Key PM tidak lagi punya `planning_draft_task` maupun tool tiket.
- Prompt MCP: PM mendapat `pm_spec_to_epic`; tech lead mendapat `tl_design_epic` dan `tl_split_tickets`.

## Alur lama BRD dan PRD

Alur ini tetap berjalan untuk pekerjaan lama. Pekerjaan baru mengikuti alur standar di atas.

1. Owner workspace memberi PM role proyek `pm` di tab **Tim**. PM membuat API key sendiri di **Pengaturan → Akses MCP** (`/settings/mcp`) dengan nama dan masa berlaku 30, 90, atau 365 hari, atau tanpa kedaluwarsa. Nilai key hanya muncul sekali saat dibuat; daftar key hanya menampilkan 4 karakter terakhir. Satu anggota boleh punya maksimal 10 key aktif dan bisa mencabutnya sendiri.
2. Agent PM terhubung ke `/api/mcp` dengan `Authorization: Bearer <key>`. Halaman `/settings/mcp` menampilkan perintah setup untuk Claude Code dan Codex.
3. Kalau BRD belum ada di **Documents**, PM bisa memberikan teksnya ke agent. Agent mengunggahnya tanpa diubah dengan `planning_upload_brd` (teks Markdown atau plain text, `fileName` berakhiran `.md` atau `.txt`). BRD dari agent berstatus Draft sampai owner, PM, atau tech lead menekan **Konfirmasi BRD** di portal; BRD itu juga muncul di antrian **Menunggu kamu**. Server menolak PRD dari BRD yang belum dikonfirmasi (`PLANNING_CONFLICT`), dan backend belum melihatnya. BRD yang diunggah orang lewat portal tetap langsung Approved. PDF dan DOCX tetap diunggah lewat portal. Agent memanggil `workspaces_list`, lalu `planning_list` dengan `workspaceId` untuk menemukan BRD, lalu `documents_read` dengan `documentId`. Respons memuat teks BRD dan riwayat versi.
4. Agent menulis isi PRD dan memanggil `planning_draft_prd` dengan `sourceDocumentId` BRD, `title`, dan `content`. Cloud menyimpan draf; cloud tidak menjalankan model AI.
5. PM dan tim membahas PRD di **Documents**. PM memindahkan status `Draft → Review PM → Review tim`, lalu PM, tech lead, atau owner menyetujui ke `Approved`. Setiap revisi membuat versi baru. Perubahan BRD setelah PRD dibuat ditandai untuk ditinjau.
6. Agent memanggil `planning_draft_item` untuk Epic dari PRD Approved, lalu untuk Story dengan `parentId` Epic. Isi `acceptanceCriteria`, `sourceSection`, dan `participantIds` pada Story. `sourceSection` harus berupa kutipan teks yang benar-benar ada dalam PRD.
7. Agent tech lead memanggil `planning_draft_task` untuk setiap pekerjaan per anggota, dengan `storyId`, `title`, dan `assigneeId`. Key PM tidak lagi punya tool ini.
8. PM dan tim melakukan refinement pada Story. PM atau tech lead memindahkan Story dan Epic ke `Ready`, lalu menekan **Publish epic & tasks**. Publish hanya berhasil jika Epic punya Story, setiap Story punya Task, dan seluruh Story sudah `Ready`. Task baru muncul pada board setelah publish.

## Panduan wajib agent

- Saat `initialize`, server mengirim `instructions` yang meminta agent memanggil `planning_guide` lebih dulu. Panduan disusun dari semua role proyek anggota: PM mendapat playbook alur standar (epic, spec, acceptance criteria) ditambah alur lama BRD → PRD, tech lead mendapat playbook desain, kontrak, tiket, Definition of Ready, dan usulan penugasan, dan engineer mendapat panduan membaca tiket dan menambah subtask. Anggota dengan beberapa role (misalnya backend dan QA) mendapat panduan tiap role. Anggota tanpa role mendapat panduan dasar. `planning_guide` selalu tersedia.
- Semua tool tulis ditolak dengan `MCP_GUIDE_REQUIRED` (409) sampai agent membaca panduan versi terbaru dalam 12 jam terakhir. Penolakan itu sudah memuat panduannya di field `guide` dan dihitung sebagai sudah dibaca, jadi agent bisa langsung mengulang panggilannya. Saat versi panduan naik, agent harus membacanya lagi.
- Server juga memeriksa hasil yang wajib dari panduan dan menolak dengan `MCP_DRAFT_INCOMPLETE` (400) jika: PRD punya kurang dari 6 bagian `## `; Epic atau Story tanpa `sourceSection`; Story tanpa `acceptanceCriteria`; Task tanpa `role`; atau `story_write_details` tidak berisi user story, flow, dan Definition of Done.
- Playbook PM menulis PRD tanpa mewawancarai orang: agent merangkum BRD, isi percakapan, serta epic, story, dan API yang sudah ada di workspace. Strukturnya mengikuti template Product Requirements di Confluence: Product overview (target date, anggota tim sebagai `@handle (role)` dari `team_members_list`, link desain, Loom, dan work tracker), Objective, Success metrics (tabel Goal | Metric), Assumptions, Milestones, Requirements (tabel ID | Requirement | User story | Importance | Jira issue | Notes, dengan ID `R1`, `R2`, …), Out of scope, Design, Technical decisions, Open questions (tabel Question | Answer | Date answered), dan Reference links. Technical decisions adalah tambahan di luar template: keputusan implementasi (hanya yang sudah diputuskan, tanpa path file atau kode) dan keputusan pengujian (sesedikit mungkin titik uji, di level tertinggi), diadaptasi dari skill `to-spec` di mattpocock/skills. Tech lead memeriksa bagian ini saat review. Epic mengutip awal baris requirement, misalnya `R1 | Owner mengundang anggota lewat email`.
- Agent PM bisa memakai prompt MCP `pm_spec_to_epic`, `pm_brd_to_prd`, `pm_prd_to_epics`, dan `pm_epic_to_stories`. Tech lead mendapat `tl_design_epic`, `tl_split_tickets`, dan `pm_story_to_tasks`.
- Anggota melihat panduan untuk role-nya di `/settings/mcp`, bagian **Panduan wajib agent**.

## Kolaborasi dan akses

- Key tidak menyimpan role atau daftar tool. Setiap key berlaku di semua workspace tempat pemiliknya menjadi anggota, dan semua key milik satu anggota punya akses yang sama. Key dicabut otomatis saat pemiliknya tidak lagi menjadi anggota workspace mana pun.
- Admin aplikasi melihat semua workspace di **avatar → Admin → Semua workspace** (`/admin/workspaces`): nama, owner, jumlah anggota, dan tanggal dibuat. Klik nama workspace untuk membukanya. Admin yang bukan anggota membaca semua tab sebagai viewer (dokumen dan draft planning ikut terlihat), dengan label **Admin · hanya lihat**. Semua perubahan ditolak (`ROLE_NOT_ALLOWED`), dan admin tidak muncul di daftar anggota.
- Tool yang tersedia mengikuti role proyek yang diberikan owner di tab **Tim** pada tiap workspace (`pm`, `tech_lead`, `ui_ux`, `backend`, `frontend`, `mobile`, `qa`; `devops` dan `other` tidak menambah tool). Satu anggota boleh punya beberapa role, dan tool-nya digabung. Anggota tanpa role mendapat tool dasar: task miliknya, story yang diikutinya, dan panduan.
- `tools/list` menampilkan gabungan tool dari semua workspace anggota. Setiap panggilan dicek lagi terhadap role di workspace yang disebut; tool yang tidak diizinkan di workspace itu ditolak dengan `MCP_PERMISSION_DENIED`. Perubahan role di tab Tim langsung berlaku untuk key yang sudah ada.
- Admin melihat semua key di **avatar → Admin → Akses MCP** (`/admin/mcp`) beserta pemiliknya, dan bisa mencabut key. Admin tidak membuat key untuk anggota dan tidak pernah melihat nilai key.

- Diskusi tersedia pada PRD, Epic, Story, dan Task. Komentar mendukung balasan, resolve, dan penanda keputusan oleh PM.
- Agent ikut berdiskusi lewat MCP. `team_members_list` menampilkan semua anggota workspace beserta handle (bagian email sebelum `@`), role workspace, dan role proyek. `discussion_read` membaca komentar sebuah dokumen, epic, story, atau task sebagai thread beserta balasannya, dengan aturan baca yang sama seperti portal. Tool komentar (`planning_comment` dan `issue_comment`) menerima `parentId` untuk membalas, dan `@handle` di isi komentar mengirim notifikasi mention ke anggota itu, sama seperti di portal. Hasilnya memuat `mentioned` dan `unknownMentions`, sehingga agent tahu handle mana yang tidak cocok dengan siapa pun.
- Draf BRD atau PRD yang tidak dilanjutkan bisa **dibuang** (status `discarded`) oleh owner, PM, atau tech lead, dari Draft, Review PM, atau Review tim. Dokumen yang dibuang tetap tersimpan untuk riwayat, tidak bisa diubah atau direview lagi, dan tidak muncul untuk agent. Dokumen Approved tetap memakai **Digantikan**.
- Owner atau PM bisa **menghapus** permanen dokumen berstatus Draft atau Dibuang, beserta versi dan diskusinya, selama belum ada PRD, epic, atau story yang dibuat darinya (`PLANNING_DOCUMENT_IN_USE`, 409). Penghapusan tercatat di activity log. Agent tidak punya tool untuk membuang atau menghapus dokumen.
- Hak baca mengikuti peran kerja di portal, dan role key di MCP:

  | Peran | BRD | PRD | Epic, story, task |
  |---|---|---|---|
  | PM dan owner | semua | semua status | semua, termasuk draf |
  | Tech lead | semua | semua status | semua, termasuk draf |
  | Backend | yang sudah dikonfirmasi | Approved | yang sudah dipublish |
  | UI/UX, frontend, mobile, QA, dan anggota tanpa peran | tidak | tidak | yang sudah dipublish |

  Untuk peran yang tidak membaca dokumen, tab **Documents** disembunyikan. Draf epic, story, dan task hanya terlihat oleh PM, owner, dan tech lead. Viewer workspace dengan role tech lead hanya membaca BRD dan PRD dari Review tim.
- Semua key bisa membaca epic dan story yang sudah dipublish lewat `issues_list` dengan `type` epic atau story, pekerjaan semua anggota lewat `issues_list` dengan `type` task, bug, atau subtask, detail story lewat `story_read`, request di dokumentasi API workspace lewat `api_requests_search`, dan notifikasinya sendiri lewat `notifications_list` dan `notifications_mark_read`. Key PM, tech lead, dan backend juga mendapat `documents_list` dan `documents_read`, dengan isi sesuai tabel di atas. Key yang dibuat sebelum tool ini ada otomatis mendapatkannya.
- Viewer workspace hanya membaca lewat MCP. Semua tool tulis ditolak dengan `MCP_PERMISSION_DENIED` di workspace tempat ia viewer, walaupun ia punya role PM.
- Membaca tidak sama dengan menulis. Komentar pada dokumen mengikuti hak baca dokumen itu. Komentar pada issue lewat `issue_comment` mengikuti hak baca issue, sama seperti di portal. Perubahan status sub-task lewat `subtask_update_status` hanya untuk sub-task yang ditugaskan kepada pemilik key, dan diperiksa pada setiap panggilan.
- Perubahan realtime dikirim ke orang yang boleh membacanya dengan aturan yang sama.
- Lewat portal, perencanaan dikelola pemilik workspace atau anggota editor dengan peran kerja PM. Lewat MCP, key yang memegang tool `planning_*` bertindak sebagai PM di workspace tempat member menjadi anggota, kecuali di workspace tempat ia viewer. Persetujuan PRD, menandai story `Ready`, dan publish epic juga boleh dilakukan tech lead. Perubahan peran kerja dibatasi pada owner atau PM yang sudah ada.
- Draf agent, revisi, komentar, persetujuan, dan publish dicatat pada aktivitas planning. Catatan mencantumkan ID dan nama key untuk tindakan melalui MCP, tanpa menyimpan nilai secret. Nama key disimpan saat aksi terjadi, jadi catatan tetap terbaca setelah key dicabut. Lampiran desain, tautan kontrak, test case, persetujuan desain, perubahan status task, dan sub-task juga masuk catatan. PM melihatnya di panel Aktivitas pada dokumen, story, dan dialog task, misalnya "lewat key claude-code laptop".

## Story, artefak, dan task

- Story punya user story, flow, dan Definition of Done per role. Tahapnya dihitung dari status dan persetujuan desain: Draft → Desain → Desain disetujui → Dikerjakan → QA → Selesai.
- Agent UI/UX melampirkan desain dengan `story_attach_design`. Owner, PM, atau tech lead menyetujuinya di portal. Sebelum disetujui, task role lain terkunci dan server menolak memindahkannya dari backlog (`TASK_LOCKED`).
- Agent backend mencari ID request dengan `api_requests_search` (nama, path, atau method), lalu menautkannya dengan `story_link_api_contract`. Agent QA menulis test case dengan `story_write_test_case`. Semua agent membaca story lengkap dengan `story_read`.
- Agent anggota mencari pekerjaan yang bisa dimulai dengan `issues_list` dan `ready: true` (pekerjaan yang terkunci karena desain belum disetujui tetap tampil dengan `locked: true`), membaca satu issue beserta checklist-nya dengan `issue_read`, lalu mencatat langkah kerjanya dengan `checklist_add` dan `checklist_set_done`, dan menggeser sub-tasknya dengan `subtask_update_status`.

## Issue, backlog, dan sprint

Pekerjaan disimpan sebagai issue: Epic, Story, Task, Bug, dan Sub-task. Satu project punya satu Product Backlog yang diurutkan, dan sprint berisi item dari backlog itu. Tool lama untuk story dan task tetap bekerja dengan nama dan bentuk yang sama; semuanya membaca dan menulis issue yang sama dengan portal.

- **Status.** Story: `draft → in_design → ready → in_progress → in_qa → done`. Task, Bug, dan Sub-task: `todo → in_progress → in_review → done`. Status lama `backlog` kini `todo`. Epic tidak punya status sendiri; ia mengikuti isinya.
- **Poin.** Story, Task, dan Bug memakai skala 1, 2, 3, 5, 8, 13. Sub-task tidak punya poin, tetapi punya role.
- **Masuk sprint.** Item masuk sprint hanya jika punya poin, dan Story hanya jika sudah `ready`. PM bisa menimpa aturan ini dengan alasan yang tercatat. PM dan tech lead mengurutkan backlog dan mengatur sprint; agent tidak.
- **Tool baru.** `backlog_list` (sprint terbuka dengan itemnya, lalu backlog menurut urutan), `sprint_get_active`, `issue_read` (id atau key seperti `PARI-12`, beserta checklist dan tautan), `issue_draft`, `issue_comment`, `subtask_update_status`, dan `checklist_set_done`.
- **Batas agent.** `issue_draft` selalu menghasilkan draf yang baru terlihat setelah orang mempublikasikannya. Agent hanya mengubah status Sub-task yang ditugaskan kepada pemilik key, dan tidak bisa menerima Story sebagai `done`.
- Panduan agent memuat bagian ini, dan versinya dinaikkan sehingga agent harus membacanya lagi.
- Di portal, **Pengaturan → Akses MCP** menampilkan tool baru dengan labelnya.

## Perubahan kebutuhan

Setiap Epic dan Story menyimpan ID serta versi PRD asalnya. Jika PRD berubah, UI menandai pekerjaan yang merujuk versi lama. Publish draf baru ditolak sampai sumbernya kembali Approved dan sesuai versi terbaru. Pekerjaan yang sudah terbit tetap ada untuk ditinjau manusia.

Setelah meninjau perubahan PRD pada draf yang belum diterbitkan, PM dapat menekan **Sudah ditinjau terhadap PRD terbaru** pada Epic. Aksi ini memperbarui rujukan versi Epic dan Story anaknya serta masuk ke audit log.

## Protokol dan kenyamanan agent

- Endpoint `/api/mcp` memakai Streamable HTTP tanpa sesi dan dibangun dengan `createMcpHandler` dari SDK MCP v2. Setiap pesan adalah satu `POST` dan dijawab dengan satu JSON. Revisi `2026-07-28` dilayani dari `_meta` di setiap permintaan, dengan header `Mcp-Method` dan `Mcp-Name` yang harus cocok dengan body; klien 2025 memakai `initialize`. Versi yang didukung: `2026-07-28`, `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`, dan `2024-10-07`. `initialize` menjawab dengan versi yang diminta klien kalau didukung, dan `2025-11-25` kalau tidak. Header `MCP-Protocol-Version` yang tidak didukung ditolak dengan `400`.
- Key yang salah, kedaluwarsa, atau dicabut dijawab `401` dengan body JSON-RPC (`error.code` `-32001`, `error.data.code` `MCP_KEY_INVALID`) dan header `WWW-Authenticate: Bearer`, supaya agent bisa membaca alasannya.
- Setiap notifikasi JSON-RPC (pesan tanpa `id`) dijawab `202` tanpa body.
- Satu key boleh memanggil paling banyak 240 kali per menit. Lewat dari itu dijawab `429` dengan `MCP_RATE_LIMITED` dan `Retry-After: 60`. `last_used_at` key diperbarui paling sering sekali per menit.
- Setiap tool punya `title` dan anotasi: tool baca memakai `readOnlyHint`, tool draf dan komentar `destructiveHint: false`, dan `story_write_details` ditandai destruktif karena mengganti Definition of Done. Klien bisa menyetujui tool baca tanpa bertanya.
- Hasil tool dikirim sebagai teks JSON dan juga `structuredContent`. Daftar dibungkus menjadi `{ "items": [...] }`.
- Tool tulis yang menambah sesuatu menerima `clientRequestId` opsional. Panggilan ulang dengan ID yang sama dalam 24 jam mengembalikan hasil pertama, jadi retry setelah timeout tidak membuat draf ganda. Selama panggilan pertama masih berjalan, panggilan kedua mendapat `MCP_REQUEST_IN_PROGRESS`.
- BRD dan PRD yang boleh dibaca key juga tersedia sebagai MCP resource (`apidocs://workspaces/{workspaceId}/documents/{documentId}`), sehingga pengguna bisa melampirkannya ke konteks agent.
- Tool lama yang digantikan tool lain sudah dihapus dan kini dijawab sebagai tool yang tidak dikenal: `projects_list` (satu project per workspace), `stories_read_participating` (`story_read`), `planning_read_document` (`documents_read`), `tasks_get_assigned` (`issue_read`), `tasks_update_assigned_status` (`subtask_update_status`), `tasks_comment_assigned` dan `stories_comment_participating` (`issue_comment`), `subtasks_list` (`issue_read`), `subtask_set_done` (`checklist_set_done`), `tasks_list_assigned` (`issues_list` dengan `involvement: assigned`), `stories_list_participating` (`issues_list` dengan `involvement: participating`), `tasks_list_ready` (`issues_list` dengan `ready: true`), `project_items_list` dan `project_tasks_list` (`issues_list` dengan `type`). Dua tool lama tetap ada karena menegakkan aturan PRD pada jalur lama: `planning_draft_item` dan `planning_draft_task`. Nama `subtask_add` dipakai lagi untuk tool baru: menambah subtask ke tiket.
- `issues_list` menampilkan issue project menurut nomornya, satu halaman sekali (`limit` 1 sampai 100, `cursor` dari `nextCursor`). Filternya `type`, `involvement` (`assigned` atau `participating`), `parentId`, dan `ready`. Draf hanya terlihat oleh PM dan tech lead.
