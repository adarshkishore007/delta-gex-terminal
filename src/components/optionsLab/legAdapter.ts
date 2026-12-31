import type { StrategyLegDescriptor } from '../../lib/optionsStrategyCatalog';
import type { PayoffLegInput } from './PayoffDiagram';

/**
 * Converts a catalog StrategyLegDescriptor[] into normalized PayoffLegInput[] (spot = 100)
 * for instant SVG expiry payoff previews in the Strategy Library and Options Lab.
 */
export function adaptCatalogLegsToPayoff(legs: StrategyLegDescriptor[]): PayoffLegInput[] {
  return legs.map((leg) => {
    let offsetPct = 0;
    if (leg.moneynessPct !== undefined) {
      offsetPct = leg.moneynessPct * 100;
    } else if (leg.delta !== undefined && leg.type !== 'perp') {
      // Approximate strike distance from delta for clean visual shape (e.g. 0.50 -> 0%, 0.20 -> 5%, 0.10 -> 8.5%)
      const dist = Math.max(0, (0.5 - leg.delta) * 16);
      offsetPct = leg.type === 'call' ? dist : -dist;
    }
    // Slight premium bump for back-month legs in calendars/diagonals/PMCC so shape reads intuitively
    const dist = Math.abs(offsetPct);
    const basePrem = Math.max(0.3, 3.0 * Math.exp(-dist * 0.22));
    const prem = leg.expiryRole === 'back' ? basePrem * 1.65 : basePrem;

    return {
      kind: leg.type,
      side: leg.side,
      ratio: leg.qty,
      offsetPct,
      premiumPct: leg.type === 'perp' ? 0 : prem,
    };
  });
}
