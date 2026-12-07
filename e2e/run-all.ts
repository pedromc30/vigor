// Ejecuta todas las pruebas del navegador: `npm run e2e` (antes hay que exportar la web: `npm run e2e:build`).
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch, runScenario, serveWeb, type Scenario } from './harness';

async function main() {
  const root = resolve(process.env.E2E_WEB ?? 'dist');
  if (!existsSync(join(root, 'index.html'))) {
    console.error(`No encuentro la web exportada en «${root}». Ejecuta antes: npm run e2e:build`);
    process.exit(2);
  }
  const only = process.argv[2];
  const dir = join(__dirname, 'escenarios');
  const files = readdirSync(dir).filter((f) => /\.ts$/.test(f) && (!only || f.includes(only))).sort();
  const { server, base } = await serveWeb(root);
  const browser = await launch();
  let failed = 0;
  for (const f of files) {
    const scenario = (await import(join(dir, f))).default as Scenario;
    console.log(`\n▶ ${scenario.name}`);
    const failures = await runScenario(browser, base, scenario);
    if (failures.length) {
      failed += failures.length;
      for (const m of failures) console.log(`  ✗ ${m}`);
    }
  }
  await browser.close();
  server.close();
  console.log(failed ? `\n${failed} fallo(s)` : '\nTodo correcto');
  process.exit(failed ? 1 : 0);
}

void main();
