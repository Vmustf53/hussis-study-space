import test from 'node:test';
import assert from 'node:assert/strict';
import { generateStudySessions, recommendTopics, scoreTopic } from '../src/planner.js';
import { applyInitialProgress, dailyWelcomeKeys, kolkataDateKey } from '../src/onboarding.js';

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

test('daily welcome date and storage keys use Asia/Kolkata and separate snoozes from completion', () => {
  assert.equal(kolkataDateKey(new Date('2026-12-13T17:00:00.000Z')), '2026-12-13');
  assert.equal(kolkataDateKey(new Date('2026-12-13T20:00:00.000Z')), '2026-12-14');
  const keys = dailyWelcomeKeys('owner-1', '2026-12-14');
  assert.notEqual(keys.completed, keys.snoozed);
  assert.ok(keys.answers.includes('2026-12-14'));
});

test('onboarding only completes explicitly selected chapters and preserves partial progress', () => {
  const topics = [
    { id: 'a', subject: 'Accountancy', chapter: 'Chapter 1', status: 'Not started' },
    { id: 'b', subject: 'Accountancy', chapter: 'Chapter 1', status: 'Not started' },
    { id: 'c', subject: 'English', chapter: 'Chapter 2', status: 'Completed' },
  ];
  const partial = applyInitialProgress(topics, { coveredTopics: ['a'] });
  assert.deepEqual(partial.map((topic) => topic.status), ['In progress', 'Not started', 'Completed']);
  const wholeChapter = applyInitialProgress(topics, { completedChapters: ['Accountancy::Chapter 1'], revisionTopics: ['b'] });
  assert.deepEqual(wholeChapter.map((topic) => topic.status), ['Completed', 'Needs revision', 'Completed']);
});
