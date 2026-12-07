import type { Scenario } from '../harness';

const scenario: Scenario = {
  name: 'Entrenamientos: sesión libre con una serie, terminarla y verla en el historial',
  seed: () => ({
    exercises: [{ id: 'e1', user_id: null, name: 'Press banca con barra', muscle_group: 'pecho', equipment: 'barra', description: '' }],
  }),
  async run(t) {
    await t.goto('/entreno');
    t.check(await t.has('Empezar entreno'), 'botón principal «Empezar entreno»');
    await t.button('Empezar entreno');
    await t.page.getByRole('button', { name: /^\W*Sesión libre$/ }).click();
    await t.page.waitForURL(/workout\//, { timeout: 15000 });
    t.check(t.db.table('workout_sessions').length === 1, 'se crea la sesión');

    await t.button('Añadir ejercicio');
    await t.page.getByText('Press banca con barra').first().click();
    await t.wait(800);
    t.check((await t.body()).includes('Objetivo') || (await t.page.getByLabel('Peso serie 1', { exact: true }).count()) > 0, 'el ejercicio queda en la sesión con su primera serie');

    await t.page.getByLabel('Peso serie 1', { exact: true }).fill('80');
    await t.page.getByLabel('Repeticiones serie 1', { exact: true }).fill('8');
    await t.page.getByRole('checkbox', { name: 'Serie 1 completada' }).click();
    await t.wait(800);
    const sets = t.db.table('workout_sets');
    t.check(sets.length === 1 && sets[0].weight_kg === 80 && sets[0].reps === 8, `se guarda la serie 80 × 8 (${sets.length} series)`);

    await t.button('Terminar sesión');
    t.check(await t.has('Volumen total', 15000), 'al terminar sale el resumen de la sesión');
    t.check(t.db.table('workout_sessions')[0].finished_at != null, 'la sesión queda terminada');
    t.check(t.db.table('workout_sessions')[0].plan !== undefined, 'la sesión guarda su plan de ejercicios');

    await t.goto('/entreno');
    await t.chip('Historial');
    t.check(await t.has('Sesión libre'), 'la sesión aparece en el historial');
    t.check((await t.body()).includes('1 series'), 'con sus series (1)');
    await t.chip('Progreso');
    t.check(await t.has('Pecho'), 'el volumen de la semana cuenta el pecho');
  },
};

export default scenario;
