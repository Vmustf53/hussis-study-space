import test from 'node:test';
import assert from 'node:assert/strict';
import { generateStudySessions, recommendTopics, scoreTopic } from '../src/planner.js';

const day = (overrides = {}) => ({
  availableStart: '19:00', availableEnd: '23:45', tuition: false,
  tuitionStart: '16:00', tuitionEnd: '18:00', dinnerStart: '21:15', dinnerEnd: '21:45',
  ...overrides,
});
const topic = (id, subject, minutes = 45, extra = {}) => ({ id, title: id, subject, minutes, status: 'Not started', confidence: 3, ...extra });
const ids = (() => { let n = 0; return () => `test-${++n}`; })();

test('recommendations rank weak and overdue topics above steady topics', () => {
  const steady = topic('Steady', 'English', 40);
  const weak = topic('Weak', 'Accountancy', 50, { confidence: 1, overdue: true, weightage: 1 });
  assert.ok(scoreTopic(weak) > scoreTopic(steady));
  assert.equal(recommendTopics([steady, { ...weak, status: 'Completed' }]).length, 1);
});

test('generated sessions avoid both tuition and dinner and reserve breaks', () => {
  const plan = generateStudySessions([
    topic('A', 'Accountancy', 75), topic('B', 'Economics', 60), topic('C', 'English', 45),
  ], day({ tuition: true, tuitionStart: '19:30', tuitionEnd: '20:30' }), ids);
  assert.deepEqual(plan.map((s) => [s.start, s.end]), [['21:45', '23:00']]);
  for (const session of plan) {
    assert.ok(!(session.start < '21:45' && session.end > '21:15'));
    assert.ok(!(session.start < '20:30' && session.end > '19:30'));
  }
});

test('no generated session runs beyond the availability window or midnight', () => {
  const plan = generateStudySessions([topic('late', 'Hindi', 75)], day({ availableStart: '23:00', availableEnd: '23:59', dinnerStart: '20:00', dinnerEnd: '20:30' }), ids);
  assert.equal(plan.length, 0);
  assert.deepEqual(generateStudySessions([topic('bad', 'English')], day({ availableStart: '22:00', availableEnd: '19:00' }), ids), []);
});

test('breaks and blocked intervals do not create overlapping sessions', () => {
  const plan = generateStudySessions(Array.from({ length: 5 }, (_, i) => topic(`T${i}`, ['Accountancy', 'Economics', 'English', 'Hindi', 'Business Studies'][i], 45)), day({ tuition: true, tuitionStart: '20:15', tuitionEnd: '20:45' }), ids);
  for (let i = 1; i < plan.length; i++) assert.ok(plan[i].start >= plan[i - 1].end);
  assert.ok(plan.every((s) => s.end <= '23:45'));
});
