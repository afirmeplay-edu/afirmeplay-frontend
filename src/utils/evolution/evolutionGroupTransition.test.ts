import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getDisplayedLevelChangeLabel,
  pickDisplayedGroupTransition,
  type DisplayedGroupTransition,
} from './evolutionGroupTransition.ts';

function transition(
  partial: Partial<DisplayedGroupTransition> &
    Pick<DisplayedGroupTransition, 'from_order' | 'to_order' | 'from_level' | 'to_level'>
): DisplayedGroupTransition {
  return {
    level_changed: partial.from_level !== partial.to_level,
    proficiency_delta: null,
    grade_pp_delta: null,
    ...partial,
  };
}

test('escolhe a última transição com mudança de nível ou delta de nota', () => {
  const transitions = [
    transition({
      from_order: 1,
      to_order: 2,
      from_level: 'Básico',
      to_level: 'Adequado',
      level_changed: true,
      grade_pp_delta: 1.2,
    }),
    transition({
      from_order: 2,
      to_order: 3,
      from_level: 'Adequado',
      to_level: 'Adequado',
      level_changed: false,
      grade_pp_delta: 0.5,
    }),
  ];
  const picked = pickDisplayedGroupTransition(transitions);
  assert.equal(picked?.from_order, 2);
  assert.equal(picked?.to_order, 3);
  assert.equal(getDisplayedLevelChangeLabel(transitions), null);
});

test('mostra texto de nível só quando a transição escolhida mudou de nível', () => {
  const transitions = [
    transition({
      from_order: 1,
      to_order: 2,
      from_level: 'Básico',
      to_level: 'Adequado',
      level_changed: true,
      grade_pp_delta: 2,
    }),
  ];
  assert.equal(getDisplayedLevelChangeLabel(transitions), 'Básico → Adequado');
});

test('lista vazia ou só transições sem nível/delta não retorna nada', () => {
  assert.equal(pickDisplayedGroupTransition([]), undefined);
  assert.equal(
    pickDisplayedGroupTransition([
      transition({
        from_order: 1,
        to_order: 2,
        from_level: 'Básico',
        to_level: 'Básico',
        level_changed: false,
        grade_pp_delta: null,
      }),
    ]),
    undefined
  );
});
