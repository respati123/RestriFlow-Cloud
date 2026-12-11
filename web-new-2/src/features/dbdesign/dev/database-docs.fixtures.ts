import type { Check, Column, Database, Index, OnDelete, ProjectDetail, Relation, Table, WorkspaceDbdesign } from '../dbdesign.model'

// Datasets for /design/docs?data=<name>, in dev only. The limits come from the DBDesign server schema (dbdesign/apps/mcp/src/shared):
// names 63, types 80, defaults 200, descriptions and SQL expressions 1000 characters, 100 columns and 50 indexes per table, 200 tables.

let nextId = 0
const id = (kind: string) => `${kind}-${++nextId}`

const column = (name: string, type: string, description?: string, extra: Partial<Column> = {}): Column => ({
  id: id('col'),
  name,
  type,
  primaryKey: false,
  nullable: false,
  unique: false,
  autoIncrement: false,
  defaultValue: '',
  description,
  ...extra,
})

const table = (name: string, description: string | undefined, columns: Column[], extra: Partial<Table> = {}): Table => ({
  id: id('table'),
  name,
  position: { x: 0, y: 0 },
  softDelete: false,
  columns,
  description,
  ...extra,
})

const find = (owner: Table, name: string) => owner.columns.find((item) => item.name === name)?.id ?? ''

const index = (owner: Table, name: string, columns: string[], extra: Partial<Index> = {}): Index => ({
  id: id('index'),
  name,
  columnIds: columns.map((item) => find(owner, item)),
  unique: false,
  ...extra,
})

const check = (name: string, expression: string): Check => ({ id: id('check'), name, expression })

const relation = (source: Table, sourceColumn: string, target: Table, targetColumn: string, onDelete: OnDelete): Relation => ({
  id: id('relation'),
  sourceTableId: source.id,
  sourceColumnId: find(source, sourceColumn),
  targetTableId: target.id,
  targetColumnId: find(target, targetColumn),
  onDelete,
})

const database = (name: string, tables: Table[], relations: Relation[] = [], extra: Partial<Database> = {}): Database => ({
  id: id('database'),
  name,
  dialect: 'postgresql',
  position: 0,
  deletedAt: null,
  schemaUpdatedAt: '2026-12-10T09:30:00Z',
  tables,
  relations,
  ...extra,
})

const pk = () => column('id', 'uuid', 'Primary key.', { primaryKey: true, defaultValue: 'gen_random_uuid()' })

function demo(): Database[] {
  const createdAt = () => column('created_at', 'timestamptz', 'Waktu baris dibuat.', { defaultValue: 'now()' })
  const customers = table('customers', 'Orang yang pernah mendaftar atau belanja. Pembeli tanpa akun tetap punya baris di sini.', [
    pk(),
    column('email', 'text', 'Alamat masuk, disimpan dalam huruf kecil.', { unique: true }),
    column('name', 'text', 'Nama yang tampil di invoice.'),
    column('phone', 'varchar(20)', 'Format internasional, misalnya +6281234567890.', { nullable: true }),
    createdAt(),
  ])
  const addresses = table('addresses', 'Alamat kirim milik pelanggan. Satu pelanggan boleh punya banyak alamat.', [
    pk(),
    column('customer_id', 'uuid', 'Pemilik alamat.'),
    column('label', 'text', 'Nama pendek seperti Rumah atau Kantor.', { nullable: true }),
    column('city', 'text', 'Kota tujuan, dipakai untuk menghitung ongkir.'),
    column('is_default', 'boolean', undefined, { defaultValue: 'false' }),
  ])
  const categories = table('categories', 'Pohon kategori produk.', [
    pk(),
    column('parent_id', 'uuid', 'Kategori induk. Kosong berarti kategori paling atas.', { nullable: true }),
    column('name', 'text', 'Nama kategori di toko.'),
  ])
  const products = table('products', 'Barang yang dijual. Produk yang berhenti dijual diarsipkan, tidak dihapus.', [
    pk(),
    column('category_id', 'uuid', 'Kategori utama produk.'),
    column('sku', 'varchar(40)', 'Kode stok dari gudang.', { unique: true }),
    column('name', 'text', 'Nama produk di toko.'),
    column('price', 'numeric(12,2)', 'Harga jual saat ini, sudah termasuk pajak.'),
    column('archived_at', 'timestamptz', 'Terisi bila produk tidak dijual lagi.', { nullable: true }),
  ])
  const vouchers = table('vouchers', undefined, [
    pk(),
    column('code', 'varchar(32)', 'Kode yang diketik pelanggan saat checkout.', { unique: true }),
    column('discount', 'numeric(12,2)'),
    column('expires_at', 'timestamptz', undefined, { nullable: true }),
  ])
  const orders = table(
    'orders',
    'Satu pembelian oleh satu pelanggan. Total dikunci saat checkout, jadi perubahan harga produk tidak mengubah order lama.',
    [
      pk(),
      column('customer_id', 'uuid', 'Pelanggan yang memesan.'),
      column('address_id', 'uuid', 'Alamat tujuan saat order dibuat.'),
      column('voucher_id', 'uuid', 'Voucher yang dipakai, bila ada.', { nullable: true }),
      column('status', 'text', 'Posisi order: draft, paid, shipped, done, atau cancelled.', { defaultValue: "'draft'" }),
      column('total', 'numeric(12,2)', 'Total akhir setelah voucher dan ongkir.'),
      column('note', 'text', undefined, { nullable: true }),
      createdAt(),
    ],
  )
  orders.indexes = [
    index(orders, 'orders_customer_idx', ['customer_id', 'created_at'], { method: 'btree' }),
    index(orders, 'orders_open_idx', ['status'], { method: 'btree', where: "status IN ('draft', 'paid')" }),
  ]
  orders.checks = [check('orders_total_positive', 'total >= 0')]
  const items = table('order_items', 'Produk di dalam sebuah order, dengan harga saat dibeli.', [
    pk(),
    column('order_id', 'uuid', 'Order yang memuat baris ini.'),
    column('product_id', 'uuid', 'Produk yang dibeli.'),
    column('quantity', 'integer', 'Jumlah unit.', { defaultValue: '1' }),
    column('unit_price', 'numeric(12,2)', 'Harga per unit saat checkout.'),
  ])
  items.indexes = [index(items, 'order_items_order_product_key', ['order_id', 'product_id'], { unique: true, method: 'btree' })]
  items.checks = [check('order_items_quantity_positive', 'quantity > 0')]
  const payments = table('payments', 'Percobaan bayar. Satu order bisa punya beberapa baris bila pembayaran pertama gagal.', [
    pk(),
    column('order_id', 'uuid', 'Order yang dibayar.'),
    column('provider', 'text', 'Penyedia pembayaran, misalnya midtrans.'),
    column('status', 'text', 'pending, settled, atau failed.', { defaultValue: "'pending'" }),
    column('payload', 'jsonb', 'Balasan mentah dari penyedia, untuk penelusuran masalah.', { nullable: true }),
    createdAt(),
  ])
  const refunds = table('refunds', 'Uang yang dikembalikan ke pelanggan.', [
    pk(),
    column('payment_id', 'uuid', 'Pembayaran yang dikembalikan.'),
    column('amount', 'numeric(12,2)', 'Boleh lebih kecil dari nilai pembayaran.'),
    column('reason', 'text', undefined, { nullable: true }),
  ])
  const shipments = table('shipments', 'Paket yang dikirim untuk sebuah order.', [
    pk(),
    column('order_id', 'uuid', 'Order yang dikirim.'),
    column('courier', 'text', 'Kurir yang membawa paket.'),
    column('tracking_number', 'varchar(64)', 'Nomor resi dari kurir.', { nullable: true, unique: true }),
    column('delivered_at', 'timestamptz', 'Waktu paket diterima.', { nullable: true }),
  ])
  const reviews = table('reviews', 'Ulasan produk dari pembeli.', [
    pk(),
    column('product_id', 'uuid', 'Produk yang diulas.'),
    column('customer_id', 'uuid', 'Penulis ulasan.'),
    column('rating', 'smallint', 'Nilai 1 sampai 5.'),
    column('body', 'text', undefined, { nullable: true }),
  ])
  reviews.checks = [check('reviews_rating_range', 'rating BETWEEN 1 AND 5')]
  return [
    database(
      'shop',
      [customers, addresses, categories, products, vouchers, orders, items, payments, refunds, shipments, reviews],
      [
        relation(addresses, 'customer_id', customers, 'id', 'CASCADE'),
        relation(categories, 'parent_id', categories, 'id', 'SET NULL'),
        relation(products, 'category_id', categories, 'id', 'RESTRICT'),
        relation(orders, 'customer_id', customers, 'id', 'RESTRICT'),
        relation(orders, 'address_id', addresses, 'id', 'RESTRICT'),
        relation(orders, 'voucher_id', vouchers, 'id', 'SET NULL'),
        relation(items, 'order_id', orders, 'id', 'CASCADE'),
        relation(items, 'product_id', products, 'id', 'RESTRICT'),
        relation(payments, 'order_id', orders, 'id', 'CASCADE'),
        relation(refunds, 'payment_id', payments, 'id', 'CASCADE'),
        relation(shipments, 'order_id', orders, 'id', 'CASCADE'),
        relation(reviews, 'product_id', products, 'id', 'CASCADE'),
        relation(reviews, 'customer_id', customers, 'id', 'CASCADE'),
      ],
    ),
  ]
}

const LONG_DESCRIPTION = [
  'Satu baris untuk setiap percobaan pengiriman notifikasi ke pelanggan, termasuk percobaan ulang yang gagal.',
  'Baris tidak pernah dihapus oleh aplikasi; job malam memindahkan yang lebih tua dari 400 hari ke penyimpanan arsip.',
  '',
  'Catatan penting:',
  '- Kolom status hanya boleh maju (queued → sending → delivered | failed).',
  '- Jangan join langsung ke audit_log, pakai v_notification_delivery_summary.',
  'Lihat https://example.com/engineering/runbooks/notifications/delivery-attempts?section=retention&version=2026-11 untuk prosedur lengkap.',
].join('\n')

function worst(): Database[] {
  // First in the list by name, so it opens first: long names, long types, long SQL, missing text, and newlines in one table.
  const attempts = table('customer_notification_preference_delivery_attempt_audit_entries', LONG_DESCRIPTION, [
    pk(),
    column(
      'customer_notification_preference_delivery_attempt_identifier_fk',
      'uuid',
      'Menunjuk ke preferensi notifikasi yang memicu pengiriman ini. Kosong bila preferensi sudah dihapus pelanggan.',
      { nullable: true, unique: true },
    ),
    column(
      'status',
      "enum('queued','sending','delivered','failed','bounced','suppressed','expired')",
      'Status terakhir. Lihat state machine di https://example.com/engineering/runbooks/notifications/delivery-attempts?section=state-machine',
      { defaultValue: "'queued'" },
    ),
    column('payload', 'jsonb', '<b>Isi pesan</b> &amp; metadata **mentah** dari provider.', {
      defaultValue: `'{"channel":"email","locale":"id-ID","template":"order-confirmation-v12","retry":{"max":5,"backoff":"exponential"}}'::jsonb`,
    }),
    column('attempted_at', 'timestamp(3) with time zone', undefined, { defaultValue: "date_trunc('milliseconds', clock_timestamp())" }),
    column('x', 'text', '   ', { nullable: true }),
    column('Đặng_tên_người_nhận', 'text', 'Tên penerima apa adanya, misalnya Đặng Thị Ngọc Hân.', { nullable: true }),
    column('tags', 'varchar(64)[]', 'A', { nullable: true }),
  ])
  attempts.indexes = [
    index(attempts, 'customer_notification_preference_delivery_attempt_status_key', ['status', 'attempted_at'], {
      unique: true,
      method: 'btree',
      where: "status IN ('queued', 'sending') AND attempted_at > '2026-01-01 00:00:00+00'",
    }),
    index(attempts, 'attempts_payload_gin', ['payload'], { method: 'gin' }),
    index(attempts, 'attempts_recipient_lower', [], {
      expression: "lower(coalesce(payload ->> 'recipient', payload -> 'fallback' ->> 'recipient', 'unknown'))",
      columnIds: [],
    }),
  ]
  attempts.checks = [
    check(
      'customer_notification_preference_delivery_attempt_status_check',
      "(status = 'delivered' AND payload ? 'delivered_at') OR (status = 'failed' AND payload ? 'error_code') OR status IN ('queued', 'sending', 'bounced', 'suppressed', 'expired')",
    ),
  ]
  const preferences = table('customer_notification_preferences', undefined, [
    pk(),
    column('customer_id', 'uuid'),
    column('parent_id', 'uuid'),
  ])
  const similar = table('customer_notification_preference_delivery_attempt_audit_entry_v2', 'Pengganti tabel audit lama.', [pk()])
  const short = table('x', undefined, [column('a', 'text')])
  const noColumns = table('legacy_import_staging', 'Dibuat oleh import, belum punya kolom.', [])
  const referrers = Array.from({ length: 24 }, (_, position) =>
    table(`notification_provider_${String(position + 1).padStart(2, '0')}_webhook_events`, 'Event webhook dari provider.', [
      pk(),
      column('delivery_attempt_id', 'uuid', 'Percobaan yang dilaporkan provider.'),
    ]),
  )
  const reference = 'customer_notification_preference_delivery_attempt_identifier_fk'
  const relations = [
    relation(attempts, reference, preferences, 'id', 'SET NULL'),
    relation(preferences, 'parent_id', preferences, 'id', 'NO ACTION'),
    ...referrers.map((item) => relation(item, 'delivery_attempt_id', attempts, 'id', 'CASCADE')),
  ]
  return [
    database(
      'customer_notifications_and_messaging_production_replica_jakarta',
      [attempts, similar, preferences, short, noColumns, ...referrers],
      relations,
    ),
    database('empty_database', [], [], { schemaUpdatedAt: undefined }),
    database('a', [table('only_table', undefined, [column('id', 'uuid', undefined, { primaryKey: true })])]),
  ]
}

function one(): Database[] {
  return [database('main', [table('table_1', undefined, [column('id', 'uuid', undefined, { primaryKey: true })])])]
}

function huge(): Database[] {
  const modules = ['billing', 'catalog', 'identity', 'inventory', 'messaging', 'orders', 'reporting', 'shipping', 'support', 'warehouse']
  const tables = Array.from({ length: 200 }, (_, position) =>
    table(`${modules[position % modules.length]}_${String(position + 1).padStart(3, '0')}`, position % 3 ? 'Tabel contoh.' : undefined, [
      pk(),
      ...Array.from({ length: position < 10 ? 99 : 8 }, (__, item) =>
        column(`attribute_${String(item + 1).padStart(2, '0')}`, 'varchar(255)', item % 2 ? 'Nilai atribut.' : undefined, {
          nullable: true,
        }),
      ),
    ]),
  )
  return [database('erp', tables)]
}

export const DATASETS = { demo, worst, empty: () => [database('main', [])], one, huge }
export type DatasetName = keyof typeof DATASETS

export function fixture(name: DatasetName): {
  summary: { dbdesign: WorkspaceDbdesign | null; canManage: boolean }
  project: ProjectDetail
} {
  nextId = 0
  const databases = DATASETS[name]()
  return {
    summary: { dbdesign: { linkId: 'link', projectId: 'project', name, trashed: false } as WorkspaceDbdesign, canManage: true },
    project: {
      id: 'project',
      name,
      diagram_json: { format: 2, databases },
      version: 1,
      updated_at: '2026-12-10T09:30:00Z',
      owner_id: 'owner',
      role: 'editor',
    },
  }
}
