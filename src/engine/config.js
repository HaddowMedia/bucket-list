// Every tunable number lives here. Keep docs/03-economy-balance.md in step.
export const CONFIG = {
  stateVersion: 6,
  startAge: 18,

  money: {
    taxRate: 0.25,
    taxFreeUpTo: 12000,
    living: 13000,
    creepFrom: 22000, // take-home above this is partly absorbed by a nicer life
    creepShare: 0.66,
    minSaving: 500,
    rent: 6000, // an ordinary rent, and how much of the local difference counts
    placeWeight: 0.1,
    retireAge: 67,
    pensionSaving: 1000,
    retiredDrawdown: 0.15, // share of savings that goes each retired year
  },

  climb: {
    years: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 2, 6: 5 }, // preparation
    closes: { 3: 75, 4: 70, 5: 65, 6: 54 },
    gearPrice: 1500,
    gearFrom: 4,
    unlockFrom: 3,
    unlockNeeds: 2, // climbs of the grade below, or harder
    restYears: 2, // ordinary life after every summit
    challengeMoves: { 4: 2, 5: 3, 6: 4 }, // grades with a test of timing
  },

  // Cutaway lines. "Long" is a wait before a trip that earns an extra line.
  story: { lifeChance: 0.4, lifeLines: 2, longYears: 5, longLifeLines: 3, birthdays: [30, 40, 50, 60, 67] },

  // Features of a face: how many of each there are.
  rareHair: { style: 7, keep: 0.35 }, // the headscarf: seen, but not on one person in ten
  look: { face: 10, eyes: 10, nose: 10, mouth: 10, hair: 10, skin: 8, hairColour: 6 },

  death: { from: 50, curveFrom: 40, base: 0.001, growth: 1.105, certain: 100 },

  // Famous giants put forward as the dream, and how often each is chosen.
  dreams: { everest: 10, k2: 6, denali: 1, matterhorn: 1, eiger: 1, aconcagua: 1, 'el-capitan': 1 },

  heir: { cashShare: 0.6 },

  // Short lines for the parents' stones.
  epitaphs: ['Never in a hurry', 'Always had a flask', 'Kept every receipt', 'Read the map upside down', 'Said it was only a bit further', 'Loved a long way round', 'Took the sensible coat', 'Meant to get round to it', 'Laughed at their own jokes', 'Saved it for best'],

  names: {
    parents: ['Claire', 'Darren', 'Michelle', 'Gary', 'Tracey', 'Stephen', 'Lorraine', 'Kevin', 'Angela', 'Neil', 'Dawn', 'Ian', 'Sharon', 'Andrew', 'Nicola', 'Paul', 'Alison', 'Craig', 'Farida', 'Sunil'],
    first: ['Alex', 'Sam', 'Robin', 'Jo', 'Morgan', 'Rowan', 'Ash', 'Jamie', 'Kit', 'Frankie', 'Lee', 'Cameron', 'Eilidh', 'Rhys', 'Niamh', 'Callum', 'Priya', 'Tom'],
    last: ['Pratt', 'Murray', 'Davies', 'Ahmed', 'Hughes', 'Sutherland', 'Kelly', 'Booth', 'Okafor', 'Nowak', 'Fairclough', 'Macrae', 'Jones', 'Patel'],
  },
};
