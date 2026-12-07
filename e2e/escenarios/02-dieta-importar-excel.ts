import { USER_ID, type Scenario } from '../harness';

// Excel/CSV con las calorías y los macros de cada comida entera, repetidos en cada fila de esa comida.
const CSV = [
  'Día;Comida;Alimento;kcal comida;Proteína (g);Hidratos (g);Grasa (g)',
  'Lunes;Desayuno;3 rebanadas de pan integral (84 g);417;28;49;11',
  'Lunes;Desayuno;60 g de jamón serrano;417;28;49;11',
  'Lunes;Media mañana;80 g de copos de avena;513;56;55;6',
  'Lunes;Media mañana;200 g de yogur griego;513;56;55;6',
  'Lunes;Comida;130 g de arroz basmati;870;60;109;20',
  'Lunes;Comida;200 g de pechuga de pollo;870;60;109;20',
  'Martes;Desayuno;250 ml de leche semidesnatada;584;46;73;10',
  'Martes;Desayuno;40 g de cereales;584;46;73;10',
].join('\n');

const scenario: Scenario = {
  name: 'Dieta: importar un Excel/CSV con calorías por comida, corregir una comida y aplicarlo',
  seed: () => ({
    diet_files: [{ id: 'f1', user_id: USER_ID, name: 'Dieta_demo.csv', storage_path: `${USER_ID}/f1.csv`, mime_type: 'text/csv', size_bytes: CSV.length, created_at: new Date().toISOString() }],
  }),
  files: { [`diet-files/${USER_ID}/f1.csv`]: { type: 'text/csv', text: CSV } },
  async run(t) {
    await t.goto('/diet-import?id=f1');
    t.check(await t.has('Qué he leído', 15000), 'se lee el archivo');
    t.check(await t.has('4 alimentos en 2 días'), 'cada comida entra como una sola entrada (4 comidas, no 8 filas)');
    t.check(await t.has('cada comida entera'), 'avisa de que las cifras del archivo son de cada comida entera');
    let body = await t.body();
    t.check(body.includes('1800 kcal') && body.includes('584 kcal'), 'objetivo de cada día = suma de sus comidas (lunes 1800, martes 584)');

    // Corregir la primera comida: 417 → 450 kcal
    await t.page.getByRole('button', { name: /^Corregir/ }).first().click();
    t.check(await t.has('Corregir comida'), 'se abre la hoja para corregir');
    await t.page.getByLabel('Calorías', { exact: true }).fill('450');
    await t.page.getByLabel('Qué es', { exact: true }).fill('Pan integral con jamón');
    await t.button('Guardar cambios');
    t.check(await t.has('Comida corregida'), 'aviso «Comida corregida»');
    body = await t.body();
    t.check(body.includes('1833 kcal'), 'el objetivo del lunes se recalcula (1800 → 1833 kcal)');
    t.check(body.includes('Pan integral con jamón'), 'el nombre corregido aparece en la lista');

    // Quitar una comida y comprobar que desaparece
    await t.page.getByRole('button', { name: /^Corregir/ }).last().click();
    await t.button('Quitar esta comida');
    t.check(await t.has('Comida quitada'), 'aviso «Comida quitada»');
    body = await t.body();
    t.check(body.includes('3 alimentos en 2 días') || body.includes('3 alimentos en 1 días') || body.includes('3 alimentos en 1 día'), 'tras quitar una comida quedan 3');

    // Aplicar
    await t.button('Aplicar a mi dieta');
    t.check(await t.has('Dieta actualizada'), 'se aplica y sale «Dieta actualizada»');
    const plan = t.db.table('meal_plan_entries');
    t.check(plan.length === 3, `el planificador recibe 3 entradas (hay ${plan.length})`);
    t.check(plan.some((p) => p.name === 'Pan integral con jamón' && p.kcal === 450), 'la comida corregida se guarda con sus calorías');
    const profile = t.db.table('profiles')[0] as { day_targets?: Record<string, { kcal: number }> };
    t.check(profile.day_targets?.['1']?.kcal === 1833, `objetivo del lunes guardado en el perfil (${profile.day_targets?.['1']?.kcal})`);
  },
};

export default scenario;
