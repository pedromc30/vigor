import { unzipSync, strFromU8 } from 'fflate';
import { USER_ID, daysAgo, iso, type Scenario } from '../harness';

const at = (n: number, h = 10) => {
  const d = daysAgo(n);
  d.setHours(h, 0, 0, 0);
  return d.toISOString();
};

const scenario: Scenario = {
  name: 'Exportar datos: dieta, entrenos o ambos en un archivo de Excel',
  seed: () => ({
    meal_logs: [
      { id: 'm1', user_id: USER_ID, log_date: iso(daysAgo(2)), meal: 'desayuno', name: 'Avena', quantity_g: 80, servings: null, kcal: 300, protein_g: 10, carbs_g: 50, fat_g: 5, created_at: at(2) },
      { id: 'm2', user_id: USER_ID, log_date: iso(daysAgo(1)), meal: 'comida', name: 'Arroz con pollo', quantity_g: 350, servings: null, kcal: 700, protein_g: 45, carbs_g: 90, fat_g: 12, created_at: at(1) },
    ],
    water_logs: [{ id: 'w1', user_id: USER_ID, log_date: iso(daysAgo(1)), ml: 500, created_at: at(1) }],
    workout_sessions: [{ id: 's1', user_id: USER_ID, routine_id: null, routine_name: 'Fuerza A', plan: [{ name: 'Press banca', muscle_group: 'chest', slot: 0 }], started_at: at(1, 18), finished_at: at(1, 19), notes: '' }],
    workout_sets: [
      { id: 'a', user_id: USER_ID, session_id: 's1', position: 0, set_index: 0, weight_kg: 80, reps: 8, rpe: null, target_reps: null, set_type: 'normal', sort_order: null, created_at: at(1, 18) },
      { id: 'b', user_id: USER_ID, session_id: 's1', position: 0, set_index: 1, weight_kg: 82.5, reps: 6, rpe: null, target_reps: null, set_type: 'normal', sort_order: null, created_at: at(1, 18) },
    ],
  }),
  async run(t) {
    const open = async (name: string) => {
      await t.button('Exportar datos');
      return t.download(() => t.page.getByRole('button', { name: new RegExp(`^\\W*${name}$`) }).click());
    };
    const read = (bytes: Buffer) => {
      const z = unzipSync(new Uint8Array(bytes));
      return { files: Object.keys(z), workbook: strFromU8(z['xl/workbook.xml']), sheet1: strFromU8(z['xl/worksheets/sheet1.xml']), styles: strFromU8(z['xl/styles.xml']) };
    };

    await t.goto('/export');
    t.check(await t.has('Exportar datos'), 'pantalla de exportar');

    const dieta = await open('Exportar dieta');
    const d = read(dieta.bytes);
    t.check(/^vigor-dieta-\d{4}-\d{2}-\d{2}\.xlsx$/.test(dieta.name), `nombre del archivo de dieta (${dieta.name})`);
    t.check(d.files.filter((f) => f.startsWith('xl/worksheets/')).length === 1 && d.workbook.includes('name="Dieta"'), 'dieta: una hoja «Dieta»');
    t.check(d.sheet1.includes('>Calorías (kcal)<') && d.sheet1.includes('>Agua (ml)<') && d.sheet1.includes(`>${iso(daysAgo(1))}<`), 'dieta: fechas arriba y una fila por dato');
    t.check(d.styles.includes('FFD9502B') && d.styles.includes('Manrope'), 'dieta: colores y tipografía de la app');

    const entrenos = await open('Exportar entrenos');
    const e = read(entrenos.bytes);
    t.check(/^vigor-entrenos-\d{4}-\d{2}-\d{2}\.xlsx$/.test(entrenos.name), `nombre del archivo de entrenos (${entrenos.name})`);
    t.check(e.workbook.includes('name="Entreno"') && e.sheet1.includes('>Press banca<') && e.sheet1.includes('80×8 · 82,5×6'), 'entrenos: ejercicio con sus series («80×8 · 82,5×6»)');

    const ambos = await open('Exportar dieta y entrenos');
    const a = read(ambos.bytes);
    t.check(/^vigor-dieta-y-entrenos-/.test(ambos.name), `nombre del archivo de ambos (${ambos.name})`);
    t.check(a.files.filter((f) => f.startsWith('xl/worksheets/')).length === 2 && a.workbook.includes('name="Dieta"') && a.workbook.includes('name="Entreno"'), 'ambos: un archivo con dos hojas, Dieta y Entreno');
  },
};

export default scenario;
