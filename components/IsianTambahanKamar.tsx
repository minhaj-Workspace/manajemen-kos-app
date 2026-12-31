import InputFotoKamar from '@/components/InputFotoKamar'
import { FASILITAS_UMUM, SARAN_TIPE, STATUS_KAMAR } from '@/lib/kamar'

const kotak = 'w-full p-3 bg-white border border-gray-300 text-gray-900 rounded-lg text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none'
const judul = 'block text-xs font-bold text-gray-600 mb-2'

// Isian Tipe, Fasilitas, Status, dan Foto
export default function IsianTambahanKamar({
  tipe = '', status = 'TERSEDIA', fasilitas = [], fasilitasTersimpan = [],
}: {
  tipe?: string
  status?: string
  fasilitas?: string[]
  fasilitasTersimpan?: string[]
}) {
  const pilihan = [...new Set([...FASILITAS_UMUM, ...fasilitasTersimpan, ...fasilitas])]

  return (
    <>
      <div>
        <label className={judul}>Tipe Kamar</label>
        <input type="text" name="tipe" list="saran-tipe" defaultValue={tipe} placeholder="Contoh: Standar" className={kotak} />
        <datalist id="saran-tipe">
          {SARAN_TIPE.map((t) => <option key={t} value={t} />)}
        </datalist>
      </div>

      <fieldset>
        <legend className={judul}>Fasilitas</legend>
        <div className="grid grid-cols-2 gap-2 mb-2">
          {pilihan.map((f) => (
            <label key={f} className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" name="fasilitas" value={f} defaultChecked={fasilitas.includes(f)} />
              {f}
            </label>
          ))}
        </div>
        <input type="text" name="fasilitasLain" placeholder="Fasilitas lain, pisahkan dengan koma" className={kotak} />
      </fieldset>

      <div>
        <label className={judul}>Status</label>
        <select name="status" defaultValue={status} className={kotak}>
          {Object.entries(STATUS_KAMAR).map(([kode, s]) => <option key={kode} value={kode}>{s.label}</option>)}
        </select>
      </div>

      <div>
        <label className={judul}>Foto Kamar (1 foto)</label>
        <InputFotoKamar />
      </div>
    </>
  )
}
