import { USER_ID, daysAgo, isoWeekdayToday, iso, type Scenario } from '../harness';

const scenario: Scenario = {
  name: 'Hoy: resumen del día, accesos rápidos y agua',
  seed: () => ({
    routines: [{ id: 'r1', user_id: USER_ID, name: 'Fuerza A', notes: '', day_names: ['Pecho'], schedule: [isoWeekdayToday()], created_at: new Date().toISOString(), routine_exercises: [] }],
    meal_logs: [
      { id: 'y1', user_id: USER_ID, log_date: iso(daysAgo(1)), meal: 'desayuno', name: 'Tostadas', quantity_g: 100, servings: null, kcal: 250, protein_g: 8, carbs_g: 40, fat_g: 5, created_at: daysAgo(1).toISOString() },
      { id: 'y2', user_id: USER_ID, log_date: iso(daysAgo(1)), meal: 'comida', name: 'Lentejas', quantity_g: 300, servings: null, kcal: 450, protein_g: 25, carbs_g: 60, fat_g: 8, created_at: daysAgo(1).toISOString() },
      { id: 'y3', user_id: USER_ID, log_date: iso(daysAgo(1)), meal: 'comida', name: 'Pan', quantity_g: 50, servings: null, kcal: 130, protein_g: 4, carbs_g: 26, fat_g: 1, created_at: daysAgo(1).toISOString() },
      { id: 'm1', user_id: USER_ID, log_date: iso(new Date()), meal: 'desayuno', name: 'Avena', quantity_g: 80, servings: null, kcal: 400, protein_g: 14, carbs_g: 60, fat_g: 8, created_at: new Date().toISOString() },
    ],
  }),
  async run(t) {
    await t.goto('/hoy');
    t.check(await t.has('Te quedan'), 'Hoy: «Te quedan X kcal»');
    t.check((await t.body()).toLowerCase().replace('.', '').includes('2100 kcal'), 'quedan 2500 − 400 = 2100 kcal');
    t.check(await t.has('Entreno · Fuerza A'), 'el entreno programado para hoy');
    t.check(await t.has('Nada registrado todavía'), 'las comidas sin registrar lo dicen con claridad');

    // «Igual que ayer»: solo en las comidas sin registrar hoy que ayer sí tuvieron algo
    t.check((await t.page.getByRole('button', { name: 'Igual que ayer' }).count()) === 1, '«Igual que ayer» aparece solo en la comida que ayer tuvo alimentos y hoy no (no en el desayuno ya hecho)');
    await t.button('Igual que ayer');
    t.check(await t.has('Comida copiada de ayer'), 'aviso «Comida copiada de ayer»');
    const hoyComida = t.db.table('meal_logs').filter((l) => l.log_date === iso(new Date()) && l.meal === 'comida');
    t.check(hoyComida.length === 2 && hoyComida.some((l) => l.name === 'Lentejas' && l.kcal === 450) && hoyComida.some((l) => l.name === 'Pan'), 'se registran hoy los dos alimentos de ayer con sus cantidades y calorías');
    await t.wait(600);
    t.check((await t.page.getByRole('button', { name: 'Igual que ayer' }).count()) === 0, 'tras copiarla, la comida ya está hecha y desaparece el botón');

    await t.button('+ 250 ml de agua');
    await t.wait(700);
    t.check(t.db.table('water_logs').length === 1 && t.db.table('water_logs')[0].ml === 250, 'el agua se guarda (+250 ml)');

    await t.button('Registrar comida');
    await t.wait(800);
    t.check(t.page.url().includes('food-add'), '«Registrar comida» abre el buscador de alimentos');
  },
};

export default scenario;
