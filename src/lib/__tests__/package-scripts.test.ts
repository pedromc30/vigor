import { readFileSync } from 'fs';
import { join } from 'path';

// Expo incluye la sección `scripts` de package.json en la «huella» de la app (el número de versión de runtime). Si se añade o cambia un
// script, la huella cambia y las actualizaciones sin compilar (`eas update`) dejan de llegar a las compilaciones ya instaladas.
// Para añadir un script hay que compilar de nuevo; hasta entonces, los comandos nuevos se documentan sin ponerlos aquí.
describe('package.json: scripts que forman parte de la huella de la app', () => {
  it('son los de la última compilación (si cambian, hay que compilar de nuevo)', () => {
    const pkg = JSON.parse(readFileSync(join(__dirname, '../../../package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(Object.keys(pkg.scripts).sort()).toEqual(['android', 'ios', 'lint', 'start', 'test', 'typecheck', 'web']);
  });
});
