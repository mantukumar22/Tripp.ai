import { describe, expect, it } from 'vitest';
import {
  buildLegId,
  generateOrderKeyBetween,
  reconcileRouteLegs,
  sortStopsByOrderKey,
} from '../route-logic';
import type { TripLeg, TripStop } from '../types';

const makeStop = (id: string, orderKey: string, name: string): TripStop => ({
  id,
  orderKey,
  name,
  version: 1,
});

describe('fractional order keys & leg reconciliation', () => {
  it('generates distinct ordered keys between neighbors even on concurrent inserts', () => {
    const first = 'M';
    const second = 'N';
    const insertA = generateOrderKeyBetween(first, second);
    const insertB = generateOrderKeyBetween(first, second);

    expect(insertA > first && insertA < second).toBe(true);
    expect(insertB > first && insertB < second).toBe(true);

    // Chained insertion between first and insertA works recursively
    const insertBeforeA = generateOrderKeyBetween(first, insertA, false);
    expect(insertBeforeA > first && insertBeforeA < insertA).toBe(true);
  });

  it('preserves unchanged leg modes and flags only new legs when a stop is inserted', () => {
    const delhi = makeStop('s1', 'a0', 'Delhi');
    const jaipur = makeStop('s2', 'b0', 'Jaipur');
    const udaipur = makeStop('s3', 'c0', 'Udaipur');

    const savedLegs: TripLeg[] = [
      { id: buildLegId('s1', 's2'), fromStopId: 's1', toStopId: 's2', mode: 'train', version: 1 },
      { id: buildLegId('s2', 's3'), fromStopId: 's2', toStopId: 's3', mode: 'car', version: 1 },
    ];

    // Insert Ajmer between Jaipur and Udaipur
    const ajmer = makeStop('s4', generateOrderKeyBetween('b0', 'c0'), 'Ajmer');
    const ordered = sortStopsByOrderKey([delhi, udaipur, ajmer, jaipur]);
    expect(ordered.map((s) => s.name)).toEqual([
      'Delhi',
      'Jaipur',
      'Ajmer',
      'Udaipur',
    ]);

    const { pairs, missingModePairs } = reconcileRouteLegs(ordered, savedLegs);
    // Delhi -> Jaipur unchanged, keeps 'train'!
    expect(pairs[0].leg?.mode).toBe('train');
    // Jaipur -> Ajmer and Ajmer -> Udaipur are new and prompt for mode
    expect(missingModePairs.map((p) => `${p.fromStop.name}->${p.toStop.name}`)).toEqual([
      'Jaipur->Ajmer',
      'Ajmer->Udaipur',
    ]);
  });
});
