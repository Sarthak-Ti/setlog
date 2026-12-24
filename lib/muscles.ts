/**
 * Which muscles an exercise trains. A muscle that is the main mover counts a full set
 * (direct); one that meaningfully helps counts half (indirect). This is the "fractional"
 * method that best predicted growth in Pelland et al., Sports Medicine 2026,
 * doi.org/10.1007/s40279-025-02344-w. Presses, rows, pulldowns, squats, curls and
 * extensions follow Table 1 of that paper; the rest use the same definition.
 */
export const muscles = [
  'chest',
  'back',
  'front-delts',
  'side-delts',
  'rear-delts',
  'biceps',
  'triceps',
  'forearms',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'core',
] as const;
export type Muscle = (typeof muscles)[number];
export type MuscleMap = { direct: Muscle[]; indirect: Muscle[] };
export const muscleName: Record<Muscle, string> = {
  chest: 'Chest',
  back: 'Back',
  'front-delts': 'Front delts',
  'side-delts': 'Side delts',
  'rear-delts': 'Rear delts',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  core: 'Core',
};

// The first match wins, so specific names come before general ones.
const rules: [RegExp, Muscle[], Muscle[]?][] = [
  [/\bcal(f|ves)\b/, ['calves']],
  [/crunch|plank|sit.?up|\babs?\b|leg raise|knee raise|\bcore\b|chop|pallof|rollout/, ['core']],
  [/forearm|wrist|farmer/, ['forearms']],
  [/leg curl|hamstring curl|nordic/, ['hamstrings']],
  [/leg extension|sissy/, ['quads']],
  [/leg press.*glute|glute.*leg press/, ['quads', 'glutes']],
  [/leg press|hack/, ['quads'], ['glutes']],
  [/\brdl\b|romanian|stiff.?leg|good.?morning/, ['hamstrings', 'glutes'], ['back']],
  [/deadlift/, ['glutes', 'hamstrings'], ['quads', 'back']],
  [/hip thrust|glute|hip extension|bridge/, ['glutes'], ['hamstrings']],
  [/squat|lunge|step.?up/, ['quads'], ['glutes']],
  [/face.?pull/, ['rear-delts'], ['back']],
  [/rear.?delt|reverse.?(fly|flye|pec)/, ['rear-delts']],
  [/upright row/, ['side-delts'], ['back']],
  [/lateral|side (raise|fly|delt)/, ['side-delts']],
  [/front raise/, ['front-delts']],
  [/shrug/, ['back']],
  [/close.?grip.*(bench|press)/, ['triceps'], ['chest', 'front-delts']],
  [/tricep|push.?down|skull|kick.?back/, ['triceps']],
  [/\bdips?\b/, ['chest'], ['triceps', 'front-delts']],
  [/reverse.*curl/, ['forearms'], ['biceps']],
  [/hammer|zottman/, ['biceps'], ['forearms']],
  [/curl|bicep/, ['biceps']],
  [/pull.?over|straight.?arm/, ['back']],
  [/\brow(s|ing)?\b/, ['back'], ['biceps', 'rear-delts']],
  [/pull.?down|pull.?up|chin.?up|\blat\b/, ['back'], ['biceps']],
  [/\bfl(y|ye|yes|ies)\b|\bpec\b|cross.?over/, ['chest']],
  [/overhead|shoulder|military|arnold|\bohp\b/, ['front-delts'], ['triceps', 'side-delts']],
  [/bench|chest|push.?up|press/, ['chest'], ['triceps', 'front-delts']],
];
/** A starting point from the exercise's name, or null when the name says nothing. */
export function guessMuscles(name: string): MuscleMap | null {
  const text = name.toLowerCase(),
    rule = rules.find(([test]) => test.test(text));
  return rule ? { direct: rule[1], indirect: rule[2] ?? [] } : null;
}
export const describeMuscles = (m: MuscleMap) =>
  [...m.direct.map(x => muscleName[x]), ...m.indirect.map(x => `½ ${muscleName[x]}`)].join(' · ');
