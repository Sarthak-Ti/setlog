/** The notebook a new user starts with. */
import { CARDIO_FOCUS, FEATURES, type AppState, type Exercise, type Template, uid } from './schema.ts';
import { makeDraft } from './today.ts';

export function initialState(): AppState {
  const names = [
    'Incline DB Press',
    'Chest Fly',
    'Side Lateral Fly',
    'Overhead DB Triceps',
    'Zercher Squat',
    'Leg Curl',
    'Leg Extension',
    'Calves',
    'Cable Row',
    'Cable Lat Pulldown',
    'Incline DB Curl',
    'Forearms',
    'Overhead Shoulder Press',
    'Flat DB Press',
    'Cable Triceps Pushdown',
    'RDL',
    'Leg Press (wide / glute)',
    'Face Pull',
    'Rear Delt Fly',
    'Zottman Curl',
  ];
  const library: Exercise[] = names.map((name, i) => ({
    id: `ex-${i + 1}`,
    name,
    step: 5,
    perHand: [
      'Incline DB Press',
      'Side Lateral Fly',
      'Incline DB Curl',
      'Overhead Shoulder Press',
      'Flat DB Press',
      'Rear Delt Fly',
      'Zottman Curl',
    ].includes(name),
  }));
  const list = (indices: number[]) => indices.map(i => ({ exerciseId: `ex-${i}`, sets: 3, optional: false }));
  const templates: Template[] = [
    { id: 'cardio', name: 'Cardio', kind: 'cardio', focus: CARDIO_FOCUS, exercises: [] },
    {
      id: 'push-a',
      name: 'Push A',
      kind: 'strength',
      focus: 'Chest · Shoulders · Triceps',
      exercises: list([1, 2, 3, 4]),
    },
    {
      id: 'leg-a',
      name: 'Leg A',
      kind: 'strength',
      focus: 'Quads · Hamstrings · Calves',
      exercises: list([5, 6, 7, 8]),
    },
    {
      id: 'pull-a',
      name: 'Pull A',
      kind: 'strength',
      focus: 'Back · Biceps · Forearms',
      exercises: list([9, 10, 11, 12]),
    },
    { id: 'rest', name: 'Rest', kind: 'rest', focus: 'Recovery day', exercises: [] },
    {
      id: 'push-b',
      name: 'Push B',
      kind: 'strength',
      focus: 'Shoulders · Chest · Triceps',
      exercises: list([13, 14, 3, 15]),
    },
    {
      id: 'leg-b',
      name: 'Leg B',
      kind: 'strength',
      focus: 'Glutes · Hamstrings · Quads',
      exercises: [...list([16, 17, 7, 8]), { exerciseId: 'ex-6', sets: 3, optional: true }],
    },
    {
      id: 'pull-b',
      name: 'Pull B',
      kind: 'strength',
      focus: 'Back · Rear delts · Biceps',
      exercises: list([10, 9, 18, 20]),
    },
  ];
  const defaultOrder = ['cardio', 'push-a', 'leg-a', 'pull-a', 'rest', 'cardio', 'push-b', 'leg-b', 'pull-b', 'rest'];
  const state: AppState = {
    version: 1,
    features: FEATURES,
    library,
    templates,
    defaultOrder,
    queue: defaultOrder.map(templateId => ({ id: uid(), templateId, cycle: 1 })),
    cycle: 1,
    draft: null,
    history: [],
    settings: { restSeconds: 90, autoTimer: false, sound: false, vibration: false, distanceUnit: 'mi' },
    timer: { endsAt: null, duration: 90, pausedRemaining: null },
  };
  state.draft = makeDraft(state, state.queue[0]);
  return state;
}
