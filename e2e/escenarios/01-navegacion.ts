import { USER_ID, isoWeekdayToday, type Scenario } from '../harness';

const scenario: Scenario = {
  name: 'Navegación: barra inferior con Hoy, Entrenamientos, Dieta y Perfil',
  seed: () => ({
    routines: [{ id: 'r1', user_id: USER_ID, name: 'Fuerza A', notes: '', day_names: ['Pecho'], schedule: [isoWeekdayToday()], created_at: new Date().toISOString(), routine_exercises: [] }],
  }),
  async run(t) {
    await t.goto('/hoy');
    t.check(await t.has('Registrar comida'), 'Hoy: acceso rápido «Registrar comida»');
    t.check(await t.has('Empezar entreno'), 'Hoy: acceso rápido «Empezar entreno»');

    const names = (await t.page.getByRole('tab').allInnerTexts()).map((x) => x.replace(/\W/g, '').toLowerCase());
    t.check(JSON.stringify(names) === JSON.stringify(['hoy', 'entrenamientos', 'dieta', 'perfil']), `barra inferior: ${names.join(', ')}`);

    for (const [label, path] of [['Entrenamientos', '/entreno'], ['Dieta', '/dieta'], ['Perfil', '/perfil'], ['Hoy', '/hoy']] as const) {
      await t.page.getByRole('tab', { name: new RegExp(label, 'i') }).click();
      await t.wait(600);
      t.check(t.page.url().endsWith(path), `la pestaña «${label}» lleva a ${path}`);
    }

    await t.page.getByRole('tab', { name: /Entrenamientos/i }).click();
    t.check(await t.has('Fuerza A'), 'Entrenamientos: aparece la rutina');
    await t.page.getByRole('radio', { name: 'Historial', exact: true }).click();
    t.check(await t.has('Aún no has terminado ninguna sesión'), 'Entrenamientos → Historial: estado vacío que explica qué hacer');
    t.check(await t.has('Empezar entreno'), 'Entrenamientos: acción principal «Empezar entreno»');

    await t.page.getByRole('tab', { name: /Dieta/i }).click();
    t.check(await t.has('Añadir comida'), 'Dieta: acción principal «Añadir comida»');
    for (const sec of ['Diario', 'Plan semanal', 'Progreso']) t.check(await t.has(sec), `Dieta: sección «${sec}»`);

    await t.page.getByRole('tab', { name: /Perfil/i }).click();
    const perfil = (await t.body()).toLowerCase();
    t.check(perfil.indexOf('mis datos') < perfil.indexOf('mi cuerpo') && perfil.indexOf('mi cuerpo') < perfil.indexOf('ajustes'), 'Perfil: Mis datos, Mi cuerpo y Ajustes, por ese orden');
    t.check(await t.has('Exportar datos'), 'Perfil: «Exportar datos»');
  },
};

export default scenario;
