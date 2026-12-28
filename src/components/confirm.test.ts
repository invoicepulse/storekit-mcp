import { describe, expect, it, vi } from 'vitest';
import { askFirst } from './confirm';

/** Run the handler the way a browser does, with everything it could call spied on. */
function submit(question: string) {
  const confirm = vi.fn(() => false);
  const attack = vi.fn();
  const answer = new Function('confirm', 'attack', askFirst(question))(confirm, attack);
  return { answer, asked: confirm.mock.calls, attacked: attack.mock.calls.length };
}

describe('askFirst', () => {
  it.each([
    "Remove O'Brien & Sons?",
    // This one ran when a button escaped quotes by hand and forgot backslashes.
    "\\'+attack())//",
    "'); attack(); ('",
    '"); attack(); ("',
    '${attack()} `${attack()}`',
    "x');attack()//@example.com",
    'two\nlines\u2028and\u2029more',
    '</script><script>attack()</script>',
  ])('shows %j as text and runs none of it', (question) => {
    expect(submit(question)).toEqual({ answer: false, asked: [[question]], attacked: 0 });
  });
});
