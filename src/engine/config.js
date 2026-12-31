// Every tunable number lives here. Keep docs/03-economy-balance.md in step.
export const CONFIG = {
  stateVersion: 2,

  life: {
    startAge: 18,
    deathFromAge: 40,
    deathBase: 0.001,
    deathGrowth: 1.105,
    certainDeathAge: 100,
    eventChance: 0.22,
    eventGap: 2, // never two years running
    retireAge: 67,
    maxYearsPerPass: 10,
  },

  money: {
    taxRate: 0.25,
    taxFreeUpTo: 12000,
    firstJobMargin: 1000,
    livingCosts: 8000,
    creepFrom: 21000, // take-home above this is partly absorbed by a nicer life
    creepShare: 0.7,
    midlife: { from: 30, to: 60, extra: 2500 },
    spillFrom: 44000, // savings above this attract roofs, cars and relatives...
    earmarkMargin: 1.15, // ...unless set aside: the chosen mountain's price times this is safe
    spillShare: 0.85,
    pensionShare: 0.55,
    pensionMin: 17500,
    debtInterest: 0.1,
    moveCost: 500,
    movesPerYear: 1,
    payStepYears: 4,
  },

  lifestyle: {
    graft: { payBonus: 0.12, cost: 0, fitness: -14 },
    steady: { payBonus: 0, cost: 0, fitness: 0 },
    train: { payBonus: 0, cost: 1500, fitness: 18 },
  },

  climb: {
    // Years before work, savings and family allow another trip. `s.trips` counts them down.
    restYears: { 1: 1, 2: 1, 3: 2, 4: 3, 5: 3, 6: 4 },
    restAfterFailure: 1,
    restRetired: 2,
    maxUnpaidWeeks: 8,
    retiredWeeks: 30,
    guideFee: { 1: 150, 2: 200, 3: 350, 4: 0, 5: 0, 6: 0 },
    guideIncludedFrom: 4,
    stages: { 1: 1, 2: 1, 3: 1, 4: 2, 5: 2, 6: 3 },
    // Areas where the calendar season changes the odds.
    seasonalAreas: ['uk', 'europe', 'north-america'],
  },

  odds: {
    base: 70,
    fitnessMid: 50,
    fitnessWeight: 0.6,
    experienceWeight: 0.4,
    need: { 1: 0, 2: 6, 3: 24, 4: 55, 5: 82, 6: 92 },
    kitShort: -12,
    kitExtra: 3,
    season: { spring: 0, summer: 5, autumn: 0, winter: 0 },
    winterBase: 8,
    winterPerGrade: 4,
    guide: 20,
    // Knees: experience cannot make up for birthdays.
    kneesFrom: 55,
    kneesPerYear: 1,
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
    fastDeclineFrom: 55,
    fastDeclinePerYear: 3,
    // Fitness drifts towards a level set by job, home and lifestyle.
    baseLevel: 52,
    perJobPoint: 3,
    perHill: 5,
    drift: 0.35,
    climbFitnessPerGrade: 1,
    experienceMax: 100,
    summitExperiencePerGrade: 3,
    failExperiencePerGrade: 1,
  },

  kit: {
    names: ['Trainers', 'Boots', 'Hill kit', 'Winter kit', 'Climbing kit'],
    prices: [0, 200, 700, 1800, 4000],
    winterExtra: 1,
  },

  // Suggested goals: years of saving that count as "within reach" and "a stretch".
  goals: { reachYears: 2, reachOdds: 60, stretchYears: 8, stretchOdds: 40, realisticFrom: 45, dreamYears: 12, dreamOdds: 30, horizon: 40 },

  heir: {
    cashShare: 0.6,
    kitDrop: 1,
    experience: 10,
    experienceShare: 0.8, // brought up on the stories
    relations: ['child', 'godchild', "sibling's child"],
  },

  names: {
    first: ['Alex', 'Sam', 'Robin', 'Jo', 'Morgan', 'Rowan', 'Ash', 'Jamie', 'Kit', 'Frankie', 'Lee', 'Cameron', 'Eilidh', 'Rhys', 'Niamh', 'Callum', 'Priya', 'Tom'],
    last: ['Pratt', 'Murray', 'Davies', 'Ahmed', 'Hughes', 'Sutherland', 'Kelly', 'Booth', 'Okafor', 'Nowak', 'Fairclough', 'Macrae', 'Jones', 'Patel'],
  },

  seasons: ['spring', 'summer', 'autumn', 'winter'],
  lifestyles: ['graft', 'steady', 'train'],
};
