/** York gameplay rules. Engine-neutral pure functions; integration pending engine source audit. */
export const YORK = Object.freeze({ id: 'york', curfewHour: 22, gateCloses: false, soldItemRetentionDays: 3, defaultBanHours: 48 });

export function yorkServiceOpen(service, hour) {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new RangeError('hour must be 0..23');
  if (service === 'bar') return hour >= 18 || hour < 2;
  if (service === 'merchant') return hour >= 8 && hour < 18;
  if (service === 'doctor') return true;
  return false;
}

export function yorkCurfewStatus(hour) {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new RangeError('hour must be 0..23');
  return { advisory: hour >= YORK.curfewHour || hour < 6, gateOpen: true, automaticPenalty: false };
}

/** Guard knowledge only changes once the witness reaches a guard. */
export function reportWitness(state, witnessId, guardId, isWithinReportingRange) {
  const reports = Array.isArray(state.reports) ? state.reports : [];
  if (!isWithinReportingRange) return { ...state, reports };
  const key = String(witnessId) + ':' + String(guardId);
  if (reports.some(report => report.key === key)) return { ...state, reports };
  return { ...state, reports: [...reports, { key, witnessId, guardId }] };
}

/** Reputation is local-first; a modest aggregate gives strangers a first impression. */
export function overallReputation(townScores) {
  const values = Object.values(townScores ?? {}).filter(Number.isFinite);
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
}

/** Merchant prices change slightly with reputation, never dramatically. */
export function reputationPriceMultiplier(reputation) {
  if (!Number.isFinite(reputation)) throw new TypeError('reputation must be finite');
  return 1 - Math.max(-100, Math.min(100, reputation)) * 0.0005;
}

/** Retain player-sold items for three in-game days; clock is in elapsed game days. */
export function retainedSoldItems(items, currentDay) {
  return items.filter(item => Number.isFinite(item.soldDay) && currentDay - item.soldDay < YORK.soldItemRetentionDays);
}

/** Return one or two rumor deliveries per NPC, not endlessly repeating. */
export function canTellRumor(deliveries, maxDeliveries = 2) {
  return Number.isInteger(deliveries) && deliveries >= 0 && deliveries < maxDeliveries;
}

/** Temporary exclusion expires; town access must not become permanently impossible. */
export function canEnterYork({ banUntilHour = null, nowHour, restitutionAccepted = false }) {
  if (restitutionAccepted || banUntilHour === null) return true;
  return nowHour >= banUntilHour;
}
