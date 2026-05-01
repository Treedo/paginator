import { describe, expect, it } from 'vitest';
import { buildTriggerPlan } from '../live/triggers.js';
import { QueryRegistry } from '../registry.js';

describe('buildTriggerPlan', () => {
  it('emits CREATE FUNCTION + per-source TRIGGER', () => {
    const r = new QueryRegistry();
    const q = r.register({
      id: 'orders.full',
      sql: 'SELECT 1',
      primaryKey: ['id'],
      liveSources: ['orders', 'clients'],
      columns: { id: { expr: 'o.id', type: 'bigint' } },
    });
    const plan = buildTriggerPlan(q);
    expect(plan.channel).toBe('ptk:orders.full');
    expect(plan.statements[0]).toContain('CREATE OR REPLACE FUNCTION');
    expect(plan.statements.some((s) => s.includes('CREATE TRIGGER ptk_orders_full_orders'))).toBe(
      true,
    );
    expect(plan.statements.some((s) => s.includes('CREATE TRIGGER ptk_orders_full_clients'))).toBe(
      true,
    );
  });
});
