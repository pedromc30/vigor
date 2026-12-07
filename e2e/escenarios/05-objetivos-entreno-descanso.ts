import { USER_ID, type Scenario } from '../harness';

const routine = (id: string, name: string, schedule: number[]) => ({ id, user_id: USER_ID, name, notes: '', day_names: ['Día 1'], schedule, created_at: new Date().toISOString(), routine_exercises: [] });

const scenario: Scenario = {
  name: 'Perfil: objetivos de entreno y de descanso repartidos por los 7 días',
  seed: () => ({ routines: [routine('r1', 'Fuerza A', [1, 3, 0]), routine('r2', 'Fuerza B', [5, 0])] }),
  async run(t) {
    await t.goto('/perfil');
    await t.button('Objetivos de entreno y de descanso');
    t.check(await t.has('Día de entreno') && (await t.has('Día de descanso')), 'pantalla con los dos objetivos');
    const field = (label: string, i: number) => t.page.getByLabel(label, { exact: true }).nth(i);
    await field('Calorías', 0).fill('2300');
    await field('Calorías', 1).fill('1900');
    await field('Proteína', 0).fill('150');
    await field('Proteína', 1).fill('150');
    await field('Carbohidratos', 0).fill('260');
    await field('Carbohidratos', 1).fill('180');
    await field('Grasa', 0).fill('65');
    await field('Grasa', 1).fill('62');
    await t.button('Guardar');
    t.check(await t.has('Objetivos guardados'), 'aviso «Objetivos guardados»');
    const p = t.db.table('profiles')[0] as { day_targets: Record<string, { kcal: number }>; target_kcal: number; targets_manual: boolean };
    const kcal = (d: number) => p.day_targets?.[String(d)]?.kcal;
    t.check([1, 3, 5].every((d) => kcal(d) === 2300), 'lunes, miércoles y viernes (rutinas programadas) → 2300 kcal');
    t.check([2, 4, 6, 7].every((d) => kcal(d) === 1900), 'martes, jueves, sábado y domingo → 1900 kcal');
    t.check(p.target_kcal === Math.round((3 * 2300 + 4 * 1900) / 7) && p.targets_manual === true, `el objetivo general es la media semanal (${p.target_kcal})`);

    // Validación: un número fuera de rango no se guarda
    await t.goto('/edit-train-rest');
    await t.page.getByLabel('Calorías', { exact: true }).nth(0).fill('50');
    await t.button('Guardar');
    t.check(await t.has('Debe estar entre'), 'un valor fuera de rango muestra un error comprensible');
  },
};

export default scenario;
