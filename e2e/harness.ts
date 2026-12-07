// Motor de las pruebas del navegador: sirve la web exportada, simula Supabase y ejecuta cada escenario en un navegador limpio.
import { createServer, type Server } from 'node:http';
import { existsSync, readFileSync, statSync, createReadStream } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import type { Row } from '../src/lib/offline/rest-query';
import { MockSupabase, SUPABASE_URL, USER_ID, makeSession } from './mock-supabase';

export { USER_ID };

const NOW = () => new Date().toISOString();
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
};
/** Día de la semana de hoy como lo usa la app: 1 = lunes … 7 = domingo. */
export const isoWeekdayToday = () => (new Date().getDay() === 0 ? 7 : new Date().getDay());

/** Datos mínimos de una cuenta que ya hizo el registro inicial. */
export function baseSeed(): Record<string, Row[]> {
  const now = NOW();
  return {
    profiles: [
      {
        id: USER_ID, onboarding_completed_at: now, health_consent_at: now, consent_version: '2026-11-v2', sex: 'male', age: 30, height_cm: 180, weight_kg: 80,
        activity_level: 'moderate', goal: 'lose_fat', training_days_per_week: 4, diet_preference: 'omnivore', allergies: [], target_kcal: 2500,
        target_protein_g: 150, target_carbs_g: 300, target_fat_g: 70, targets_manual: false, water_goal_ml: 2500, day_targets: null, created_at: now, updated_at: now,
      },
    ],
    exercises: [],
  };
}

export interface Ctx {
  page: Page;
  db: MockSupabase;
  /** Dirección de la web servida (sin barra final). */
  base: string;
  goto(path: string): Promise<void>;
  /** Registra un fallo si `cond` es falso (la prueba sigue). */
  check(cond: unknown, message: string): void;
  /** ¿Aparece ese texto (sin distinguir mayúsculas) en pantalla? */
  has(text: string, timeout?: number): Promise<boolean>;
  /** Texto visible de toda la pantalla, en una línea. */
  body(): Promise<string>;
  /** Pulsa un botón por su nombre exacto. */
  button(name: string | RegExp): Promise<void>;
  /** Pulsa una opción de un selector (ChipSingle) por su nombre. */
  chip(name: string): Promise<void>;
  /** Espera a una descarga mientras se ejecuta `action`. */
  download(action: () => Promise<unknown>): Promise<{ name: string; bytes: Buffer }>;
  wait(ms: number): Promise<void>;
}

export interface Scenario {
  name: string;
  seed?: () => Record<string, Row[]>;
  /** Archivos que ya están en el almacenamiento (ruta `bucket/ruta` → contenido). */
  files?: Record<string, { type: string; text: string }>;
  run(t: Ctx): Promise<void>;
}

const MIME: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json', '.ico': 'image/x-icon' };

export function serveWeb(root: string): Promise<{ server: Server; base: string }> {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      let p = join(root, decodeURIComponent((req.url ?? '/').split('?')[0]));
      if (!existsSync(p) || statSync(p).isDirectory()) p = join(root, 'index.html');
      res.writeHead(200, { 'content-type': MIME[extname(p)] ?? 'application/octet-stream' });
      createReadStream(p).pipe(res);
    });
    server.listen(0, () => {
      const addr = server.address();
      resolve({ server, base: `http://localhost:${typeof addr === 'object' && addr ? addr.port : 0}` });
    });
  });
}

export async function launch(): Promise<Browser> {
  return chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
}

async function newContext(browser: Browser, db: MockSupabase): Promise<BrowserContext> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', acceptDownloads: true });
  await ctx.addInitScript((s) => {
    if (!localStorage.getItem('sb-mock-auth-token')) localStorage.setItem('sb-mock-auth-token', JSON.stringify(s));
  }, makeSession());
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route(`${SUPABASE_URL}/**`, async (route) => {
    const r = route.request();
    if (db.offline) return route.abort('internetdisconnected');
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const res = db.handle(r.method(), r.url(), r.headers(), r.postData(), r.postDataBuffer());
    await route.fulfill({ status: res.status, headers: { ...cors, ...(res.headers ?? {}) }, body: res.body });
  });
  return ctx;
}

export async function runScenario(browser: Browser, base: string, s: Scenario): Promise<string[]> {
  const failures: string[] = [];
  const db = new MockSupabase({ ...baseSeed(), ...(s.seed?.() ?? {}) });
  for (const [path, f] of Object.entries(s.files ?? {})) db.files.set(path, { type: f.type, bytes: Buffer.from(f.text, 'utf8') });
  const context = await newContext(browser, db);
  const page = await context.newPage();
  page.on('pageerror', (e) => failures.push(`error de la página: ${e.message}`));
  page.on('dialog', (d) => void d.accept());

  const t: Ctx = {
    page,
    db,
    base,
    goto: async (path) => {
      await page.goto(`${base}${path}`);
    },
    check: (cond, message) => {
      if (!cond) failures.push(message);
      console.log(`  ${cond ? 'ok  ' : 'FALLA'} ${message}`);
    },
    has: (text, timeout = 6000) =>
      page
        .getByText(text, { exact: false })
        .first()
        .waitFor({ timeout })
        .then(() => true)
        .catch(() => false),
    body: async () => (await page.locator('body').innerText()).replace(/\s+/g, ' '),
    button: async (name) => {
      await page.getByRole('button', { name, exact: typeof name === 'string' }).first().click();
    },
    chip: async (name) => {
      await page.getByRole('radio', { name, exact: true }).first().click();
    },
    download: async (action) => {
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), action()]);
      return { name: dl.suggestedFilename(), bytes: readFileSync(await dl.path()) };
    },
    wait: (ms) => page.waitForTimeout(ms),
  };

  try {
    await s.run(t);
  } catch (e) {
    failures.push(`la prueba se interrumpió: ${e instanceof Error ? e.message.split('\n').slice(0, 3).join(' ') : String(e)}`);
  } finally {
    await context.close();
  }
  return failures;
}
