// Copied from restri-ui/src/model/trash.ts. Keep the two in step.
// Tipe tempat sampah bersama server dan editor (tanpa dependensi DB, aman dipakai di browser).

export type TrashType = 'project' | 'page' | 'screen'

export interface TrashItem {
  type: TrashType
  id: string
  name: string
  /** Jenis layar (screen atau component); hanya untuk type "screen". */
  screenKind?: 'screen' | 'component'
  deletedAt: string
  projectId: string
  projectName: string
}
