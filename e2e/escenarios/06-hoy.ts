import { USER_ID, isoWeekdayToday, iso, type Scenario } from '../harness';

const scenario: Scenario = {
  name: 'Hoy: resumen del día, accesos rápidos y agua',
  seed: () => ({
    routines: [{ id: 'r1', user_id: USER_ID, name: 'Fuerza A', notes: '', day_names: ['Pecho'], schedule: [isoWeekdayToday()], created_at: new Date().toISOString(), routine_exercises: [] }],
    meal_logs: [{ id: 'm1', user_id: USER_ID, log_date: iso(new Date()), meal: 'desayuno', name: 'Avena', quantity_g: 80, servings: null, kcal: 400, protein_g: 14, carbs_g: 60, fat_g: 8, created_at: new Date().toISOString() }],
  }),
  async run(t) {
    await t.goto('/hoy');
    t.check(await t.has('Te quedan'), 'Hoy: «Te quedan X kcal»');
    t.check((await t.body()).toLowerCase().replace('.', '').includes('2100 kcal'), 'quedan 2500 − 400 = 2100 kcal');
    t.check(await t.has('Entreno · Fuerza A'), 'el entreno programado para hoy');
    t.check(await t.has('Nada registrado todavía'), 'las comidas sin registrar lo dicen con claridad');

    await t.button('+ 250 ml de agua');
    await t.wait(700);
    t.check(t.db.table('water_logs').length === 1 && t.db.table('water_logs')[0].ml === 250, 'el agua se guarda (+250 ml)');

    await t.button('Registrar comida');
    await t.wait(800);
    t.check(t.page.url().includes('food-add'), '«Registrar comida» abre el buscador de alimentos');
  },
};

export default scenario;
