import { expect, it } from 'vitest';
import { plan } from '../src/cloud/sync';

it('al sincronizar gana la versión más reciente y lo borrado no revive', () => {
  const r = plan(
    [{ id: 'nuevo', updated_at: 5 }, { id: 'viejo', updated_at: 1 }, { id: 'igual', updated_at: 3 }, { id: 'local', updated_at: 1 }],
    [{ id: 'nuevo', updated_at: 2 }, { id: 'viejo', updated_at: 9 }, { id: 'igual', updated_at: 3 }, { id: 'borrado', updated_at: 9 }, { id: 'remoto', updated_at: 1 }],
    ['borrado', 'nunca-subido'],
  );
  expect(r).toEqual({ up: ['nuevo', 'local'], down: ['viejo', 'remoto'], remove: ['borrado'] });
});
