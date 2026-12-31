// Every tunable number lives here. Keep docs/03-economy-balance.md in step.
export const CONFIG = {
  stateVersion: 1,

  life: {
    startAge: 18,
    deathFromAge: 40,
    deathBase: 0.001,
    deathGrowth: 1.105,
    certainDeathAge: 100,
    eventChance: 0.6,
  },

  money: {
    taxRate: 0.25,
    taxFreeUpTo: 12000,
    livingCosts: 9000,
    overtimeShare: 0.025,
    overtimeMin: 300,
    debtInterest: 0.1,
    climbDebtLimit: 2000,
    moveCost: 500,
    movesPerYear: 1,
    payStepYears: 4,
  },

  climb: {
    travel: [20, 80, 160, 260, 380], // by region graph distance
    dailyCost: { 1: 30, 2: 60, 3: 150, 4: 220, 5: 400 },
    guideFee: { 1: 250, 2: 250, 3: 250, 4: 450, 5: 900 },
    weeks: { 1: 1, 2: 1, 3: 2, 4: 2, 5: 3 },
    safeExtraWeeks: 1,
    guideRequiredGrade: 5,
    guideWaivedExperience: 60,
    // [min, max] event cards per climb
    cards: { 1: [0, 1], 2: [0, 1], 3: [2, 2], 4: [3, 3], 5: [4, 4] },
  },

  odds: {
    base: 55,
    fitnessMid: 50,
    fitnessWeight: 0.5,
    experienceWeight: 0.4,
    need: { 1: 0, 2: 12, 3: 28, 4: 48, 5: 68 },
    kitShort: -12,
    kitExtra: 3,
    season: { spring: 0, summer: 5, autumn: 0, winter: 0 },
    winterBase: 8,
    winterPerGrade: 4,
    safeRoute: 10,
    guide: 25,
    min: 3,
    max: 97,
    words: [[80, 'Likely'], [60, 'Fair'], [40, 'Risky'], [0, 'Daft']],
  },

  outcome: {
    injuryMargin: 25,
    deathMinGrade: 3,
    deathOddsBelow: 40,
    deathChance: 0.12,
    injuryFitnessLoss: [15, 30],
  },

  body: {
    fitnessMax: 100,
    ceilingFullUntil: 30,
    declinePerYear: 0.9,
    fastDeclineFrom: 60,
    fastDeclinePerYear: 2,
    untrainedDrift: -3,
    trainGain: 8,
    climbFitnessPerGrade: 1,
    experienceMax: 100,
    summitExperiencePerGrade: 2,
    failExperiencePerGrade: 1,
  },

  kit: {
    names: ['Trainers', 'Boots', 'Hill kit', 'Winter kit', 'Climbing kit'],
    prices: [0, 200, 700, 1800, 4000],
    winterExtra: 1,
  },

  heir: {
    cashShare: 0.6,
    kitDrop: 1,
    experience: 10,
    relations: ['child', 'godchild', "sibling's child"],
  },

  names: {
    first: ['Alex', 'Sam', 'Robin', 'Jo', 'Morgan', 'Rowan', 'Ash', 'Jamie', 'Kit', 'Frankie', 'Lee', 'Cameron', 'Eilidh', 'Rhys', 'Niamh', 'Callum', 'Priya', 'Tom'],
    last: ['Pratt', 'Murray', 'Davies', 'Ahmed', 'Hughes', 'Sutherland', 'Kelly', 'Booth', 'Okafor', 'Nowak', 'Fairclough', 'Macrae', 'Jones', 'Patel'],
  },

  seasons: ['spring', 'summer', 'autumn', 'winter'],
  routes: ['standard', 'safe'],
};
