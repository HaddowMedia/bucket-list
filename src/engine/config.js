// Every tunable number lives here. Keep docs/03-economy-balance.md in step.
export const CONFIG = {
  stateVersion: 3,
  startAge: 18,

  money: {
    taxRate: 0.25,
    taxFreeUpTo: 12000,
    living: 10000,
    creepFrom: 22000, // take-home above this is partly absorbed by a nicer life
    creepShare: 0.6,
    minSaving: 1500,
    retireAge: 67,
    pensionSaving: 1000,
  },

  climb: {
    years: { 1: 1, 2: 2, 3: 2, 4: 3, 5: 4, 6: 5 }, // preparation
    closes: { 3: 75, 4: 70, 5: 65, 6: 54 },
    gearPrice: 1500,
    gearFrom: 4,
    unlockFrom: 3,
    unlockNeeds: 2, // climbs of the grade below, or harder
    barrierFrom: 3,
    barrierShare: 0.15,
    barrierMin: 50,
  },

  events: { chance: 0.25, gap: 3 },

  death: { from: 50, curveFrom: 40, base: 0.001, growth: 1.105, certain: 100 },

  // Famous giants put forward as the dream, and how often each is chosen.
  dreams: { everest: 4, k2: 2, matterhorn: 3, eiger: 2, denali: 1, aconcagua: 1, 'el-capitan': 1 },

  heir: { cashShare: 0.6, relations: ['child', 'godchild', "sibling's child"] },

  names: {
    first: ['Alex', 'Sam', 'Robin', 'Jo', 'Morgan', 'Rowan', 'Ash', 'Jamie', 'Kit', 'Frankie', 'Lee', 'Cameron', 'Eilidh', 'Rhys', 'Niamh', 'Callum', 'Priya', 'Tom'],
    last: ['Pratt', 'Murray', 'Davies', 'Ahmed', 'Hughes', 'Sutherland', 'Kelly', 'Booth', 'Okafor', 'Nowak', 'Fairclough', 'Macrae', 'Jones', 'Patel'],
  },
};
