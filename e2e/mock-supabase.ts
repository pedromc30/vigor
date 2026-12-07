// Supabase simulado para las pruebas del navegador: reproduce lo que la app usa de PostgREST (filtros, orden, rangos, altas,
// «upserts», cambios y borrados), de la autenticación y del almacenamiento de archivos. Los datos viven en memoria.
// Los filtros y el orden usan la misma lógica pura que la capa sin conexión de la app (`src/lib/offline/rest-query.ts`).
import { applyQuery, defaultsFor, matchesFilters, newId, type Row } from '../src/lib/offline/rest-query';

export const USER_ID = '11111111-1111-4111-8111-111111111111';
export const SUPABASE_URL = 'https://mock.supabase.co';

export interface StoredFile {
  type: string;
  bytes: Buffer;
}

export interface MockResponse {
  status: number;
  headers?: Record<string, string>;
  body?: Buffer | string;
}

/** Relaciones entre tablas que la app pide con «tabla(columnas)» en un `select` (clave foránea y si devuelve una fila o varias). */
const RELATIONS: Record<string, Record<string, { kind: 'one' | 'many'; fk: string; table: string }>> = {
  workout_sets: { exercises: { kind: 'one', fk: 'exercise_id', table: 'exercises' }, workout_sessions: { kind: 'one', fk: 'session_id', table: 'workout_sessions' } },
  workout_sessions: { workout_sets: { kind: 'many', fk: 'session_id', table: 'workout_sets' } },
  routines: { routine_exercises: { kind: 'many', fk: 'routine_id', table: 'routine_exercises' } },
  routine_exercises: { exercises: { kind: 'one', fk: 'exercise_id', table: 'exercises' } },
  exercise_goals: { exercises: { kind: 'one', fk: 'exercise_id', table: 'exercises' } },
  achievements: { exercises: { kind: 'one', fk: 'exercise_id', table: 'exercises' } },
  recipes: { recipe_items: { kind: 'many', fk: 'recipe_id', table: 'recipe_items' } },
  recipe_items: { foods: { kind: 'one', fk: 'food_id', table: 'foods' } },
};

/** Trozos de un `select` separados por comas, sin partir lo que va entre paréntesis. */
function splitSelect(select: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of select) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

export function makeSession() {
  const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER_ID, role: 'authenticated', exp: 4102444800 })}.firma`;
  return {
    access_token: jwt,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: 4102444800,
    refresh_token: 'refresh',
    user: { id: USER_ID, aud: 'authenticated', role: 'authenticated', email: 'prueba@vigor.app', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  };
}

export class MockSupabase {
  tables: Record<string, Row[]> = {};
  files = new Map<string, StoredFile>();
  /** Peticiones recibidas (método y ruta), por si una prueba quiere comprobar qué se ha enviado. */
  log: string[] = [];
  /** Si es true, todas las respuestas son un fallo de red (simula no tener conexión). */
  offline = false;
  private session = makeSession();

  constructor(seed: Record<string, Row[]> = {}) {
    for (const [t, rows] of Object.entries(seed)) this.tables[t] = rows.map((r) => ({ ...r }));
  }

  table(name: string): Row[] {
    return (this.tables[name] ??= []);
  }

  /** Añade a cada fila las relaciones que pide el `select` (por ejemplo `exercises(muscle_group)`), también anidadas. */
  private embed(table: string, rows: Row[], select: string | null): Row[] {
    if (!select) return rows;
    const embeds = splitSelect(select).filter((p) => p.includes('('));
    if (!embeds.length) return rows;
    return rows.map((row) => {
      const out: Row = { ...row };
      for (const part of embeds) {
        const m = part.match(/^(?:(\w+):)?(\w+)(?:![\w]+)*\((.*)\)$/s);
        if (!m) continue;
        const [, alias, rel, inner] = m;
        const def = RELATIONS[table]?.[rel];
        if (!def) continue;
        const target = this.table(def.table);
        const related =
          def.kind === 'one' ? target.find((r) => r.id === row[def.fk]) ?? null : target.filter((r) => r[def.fk] === row.id);
        const deeper = (list: Row[]) => this.embed(def.table, list, inner);
        out[alias ?? rel] = def.kind === 'one' ? (related ? deeper([related as Row])[0] : null) : deeper(related as Row[]);
      }
      return out;
    });
  }

  private json(status: number, data: unknown, headers: Record<string, string> = {}): MockResponse {
    return { status, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(data) };
  }

  private error(status: number, code: string, message: string): MockResponse {
    return this.json(status, { code, message, details: null, hint: null });
  }

  handle(method: string, rawUrl: string, headers: Record<string, string>, postData: string | null, postBuffer: Buffer | null = null): MockResponse {
    const url = new URL(rawUrl);
    const path = url.pathname;
    this.log.push(`${method} ${path}${url.search}`);

    // ---- Autenticación
    if (path.startsWith('/auth/v1/')) {
      if (path.endsWith('/health')) return this.json(200, { status: 'ok' });
      if (path.endsWith('/user')) return this.json(200, this.session.user);
      if (path.endsWith('/token')) return this.json(200, this.session);
      if (path.endsWith('/logout')) return { status: 204 };
      return this.json(200, {});
    }

    // ---- Almacenamiento de archivos
    if (path.startsWith('/storage/v1/object/')) {
      const rest = path.replace('/storage/v1/object/', '');
      if (rest.startsWith('sign/') && method === 'POST') {
        return this.json(200, { signedURL: `/object/${rest}?token=firma` });
      }
      if (rest.startsWith('sign/')) {
        const file = this.files.get(decodeURIComponent(rest.replace('sign/', '')));
        return file ? { status: 200, headers: { 'content-type': file.type }, body: file.bytes } : this.error(404, '404', 'No existe el archivo');
      }
      const key = decodeURIComponent(rest.replace(/^authenticated\//, ''));
      if (method === 'POST' || method === 'PUT') {
        this.files.set(key, { type: headers['content-type'] ?? 'application/octet-stream', bytes: postBuffer ?? Buffer.from(postData ?? '') });
        return this.json(200, { Key: key });
      }
      if (method === 'DELETE') {
        this.files.delete(key);
        return this.json(200, {});
      }
      const file = this.files.get(key);
      return file ? { status: 200, headers: { 'content-type': file.type }, body: file.bytes } : this.error(404, '404', 'No existe el archivo');
    }
    if (path.startsWith('/storage/v1/')) return this.json(200, {});

    // ---- PostgREST
    const rpc = path.match(/^\/rest\/v1\/rpc\/([A-Za-z0-9_]+)$/);
    if (rpc) return this.error(404, 'PGRST202', `La función ${rpc[1]} no está simulada`);
    const m = path.match(/^\/rest\/v1\/([A-Za-z0-9_]+)$/);
    if (!m) return this.json(200, {});
    const name = m[1];
    const rows = this.table(name);
    const wantsObject = (headers['accept'] ?? '').includes('vnd.pgrst.object');
    const prefer = headers['prefer'] ?? '';
    const wantsRepresentation = prefer.includes('return=representation');
    const now = new Date().toISOString();
    const body = postData ? (JSON.parse(postData) as Row | Row[]) : null;

    if (method === 'HEAD') return { status: 200 };

    if (method === 'GET') {
      let out = this.embed(name, applyQuery(rows, url.searchParams, { offset: false }), url.searchParams.get('select'));
      const range = headers['range'];
      const r = range?.match(/^(\d+)-(\d+)$/);
      if (r) out = out.slice(Number(r[1]), Number(r[2]) + 1);
      if (wantsObject) {
        if (out.length !== 1) return this.error(406, 'PGRST116', 'The result contains ' + out.length + ' rows');
        return this.json(200, out[0]);
      }
      return this.json(200, out);
    }

    if (method === 'POST') {
      const list = Array.isArray(body) ? body : body ? [body] : [];
      const upsertKeys = prefer.includes('resolution=merge-duplicates') ? (url.searchParams.get('on_conflict')?.split(',') ?? ['id']) : null;
      const saved: Row[] = [];
      for (const item of list) {
        const existing = upsertKeys ? rows.find((row) => upsertKeys.every((k) => row[k] === item[k] && item[k] !== undefined)) : undefined;
        if (existing) {
          Object.assign(existing, item);
          saved.push(existing);
        } else {
          const row: Row = { id: newId(), user_id: USER_ID, ...defaultsFor(name, now), ...item };
          rows.push(row);
          saved.push(row);
        }
      }
      if (!wantsRepresentation) return { status: 201 };
      return this.json(201, wantsObject ? saved[0] : saved);
    }

    if (method === 'PATCH') {
      const patch = (body ?? {}) as Row;
      const hit = rows.filter((row) => matchesFilters(row, url.searchParams));
      for (const row of hit) Object.assign(row, patch);
      if (!wantsRepresentation) return { status: 204 };
      return this.json(200, wantsObject ? hit[0] : hit);
    }

    if (method === 'DELETE') {
      const keep = rows.filter((row) => !matchesFilters(row, url.searchParams));
      const removed = rows.length - keep.length;
      this.tables[name] = keep;
      void removed;
      return wantsRepresentation ? this.json(200, []) : { status: 204 };
    }

    return this.error(405, '405', 'Método no admitido');
  }
}
