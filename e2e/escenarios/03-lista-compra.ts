import { USER_ID, type Scenario } from '../harness';

const entry = (i: number, weekday: number, name: string) => ({
  id: `00000000-0000-4000-8000-00000000000${i}`, user_id: USER_ID, weekday, meal: 'comida', food_id: null, recipe_id: null, name, quantity_g: null, servings: 1,
  kcal: 400, protein_g: 30, carbs_g: 40, fat_g: 10, created_at: new Date().toISOString(),
});

const scenario: Scenario = {
  name: 'Lista de la compra: suma de la semana, selector de semanas y lo marcado se recuerda',
  seed: () => ({
    meal_plan_entries: [
      entry(1, 1, '130 g de arroz basmati · 200 g de pechuga de pollo · 200 g de verdura'),
      entry(2, 2, '200 g de pechuga de pollo · 150 g de patata cocida'),
    ],
  }),
  async run(t) {
    const checked = () =>
      t.page.locator('[role="checkbox"]').evaluateAll((els) => els.filter((e) => [...e.querySelectorAll('div')].some((d) => getComputedStyle(d).textDecorationLine === 'line-through')).length);

    await t.goto('/shopping');
    await t.page.locator('[role="checkbox"]').first().waitFor({ timeout: 15000 });
    let body = await t.body();
    t.check(body.toLowerCase().includes('pechuga de pollo 400 g'), 'suma el mismo alimento de varios días (pollo 200 g + 200 g = 400 g)');
    t.check(body.includes('1 semana') && body.includes('2 semanas') && body.includes('4 semanas'), 'selector de 1, 2 o 4 semanas');

    await t.chip('4 semanas');
    t.check((await t.body()).toLowerCase().includes('pechuga de pollo 1,6 kg'), 'con 4 semanas el pollo pasa a 1,6 kg');
    await t.chip('1 semana');

    await t.page.locator('[role="checkbox"]').nth(0).click();
    await t.page.locator('[role="checkbox"]').nth(2).click();
    t.check((await checked()) === 2, 'se marcan 2 productos');

    await t.page.reload();
    await t.page.locator('[role="checkbox"]').first().waitFor({ timeout: 15000 });
    await t.wait(600);
    t.check((await checked()) === 2, 'tras recargar la app siguen marcados los 2');

    await t.chip('2 semanas');
    await t.page.reload();
    await t.page.locator('[role="checkbox"]').first().waitFor({ timeout: 15000 });
    await t.wait(600);
    body = await t.body();
    t.check(body.toLowerCase().includes('pechuga de pollo 800 g'), 'el selector de semanas también se recuerda (2 semanas → pollo 800 g)');

    await t.button(/^Desmarcar todo/);
    t.check((await checked()) === 0, '«Desmarcar todo» quita las marcas');
  },
};

export default scenario;
