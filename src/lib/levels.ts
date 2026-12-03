/** Placeholder curve from the spec: a level every 300 XP. */
export const XP_PER_LEVEL = 300;
export const levelOf = (xp: number) => ({ level: Math.floor(xp / XP_PER_LEVEL) + 1, into: xp % XP_PER_LEVEL });
