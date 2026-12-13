// Pure planning helpers shared by the app and its Node test suite.
const minuteOfDay = (value) => {
  const [hours, minutes] = String(value).split(':').map(Number);
  return hours * 60 + minutes;
};
const formatTime = (value) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;

/** @param {{status:string,confidence?:number,overdue?:boolean,weightage?:number,lastStudiedAt?:string|null,chapter?:string}} topic */
export function scoreTopic(topic, now = new Date()) {
  if (topic.status === 'Completed') return 0;
  let score = 30;
  if (topic.status === 'Needs revision') score += 10;
  if ((topic.confidence ?? 3) <= 2) score += 25;
  else if ((topic.confidence ?? 3) === 3) score += 12;
  if (topic.overdue) score += 20;
  score += Math.round(Math.max(0, Math.min(1, topic.weightage ?? 0)) * 15);
  if (topic.lastStudiedAt) {
    const days = (now.getTime() - new Date(topic.lastStudiedAt).getTime()) / 86400000;
    if (days >= 7) score += 10;
    else if (days >= 3) score += 7;
    else if (days >= 1) score += 3;
  } else score += 5;
  return Math.min(100, score);
}

/** @param {Array<{id:string,title:string,subject:string,status:'Not started'|'In progress'|'Completed'|'Needs revision',confidence:number,minutes:number,overdue?:boolean,weightage?:number,lastStudiedAt?:string|null,chapter:string}>} topics */
export function recommendTopics(topics, now = new Date()) {
  return topics.filter((topic) => topic.status !== 'Completed')
    .map((topic) => ({ ...topic, score: scoreTopic(topic, now) }))
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
}

/**
 * Generate up to four sessions, keeping every session inside the selected window
 * and outside tuition/dinner. A 15 minute rest is reserved between sessions.
 * @param {Array<any>} topics
 * @param {{availableStart:string,availableEnd:string,tuition:boolean,tuitionStart:string,tuitionEnd:string,dinnerStart:string,dinnerEnd:string}} day
 * @param {()=>string} idFactory
 */
export function generateStudySessions(topics, day, idFactory = () => crypto.randomUUID()) {
  const ordered = recommendTopics(topics);
  const windowStart = minuteOfDay(day.availableStart);
  const windowEnd = Math.min(1439, minuteOfDay(day.availableEnd));
  if (windowStart >= windowEnd) return [];
  const blocks = [
    ...(day.tuition ? [[minuteOfDay(day.tuitionStart), minuteOfDay(day.tuitionEnd)]] : []),
    [minuteOfDay(day.dinnerStart), minuteOfDay(day.dinnerEnd)],
  ].filter(([start, end]) => end > start).sort((a, b) => a[0] - b[0]);
  const sessions = [];
  let cursor = windowStart;
  let previousSubject = '';
  for (const topic of ordered) {
    if (sessions.length >= 4) break;
    let duration = Math.max(20, Math.min(75, Number(topic.minutes) || 45));
    if (topic.subject === previousSubject) duration = Math.min(duration, 45);
    let start = cursor;
    // Move a session past any blocked interval it would overlap. Loop because
    // one move can land it inside the next interval.
    let moved = true;
    while (moved) {
      moved = false;
      for (const [blockStart, blockEnd] of blocks) {
        if (start < blockEnd && start + duration > blockStart) {
          start = blockEnd;
          moved = true;
          break;
        }
      }
    }
    const end = start + duration;
    if (end > windowEnd || end > 1440) continue;
    sessions.push({
      id: idFactory(), topicId: topic.id, title: topic.title, subject: topic.subject,
      start: formatTime(start), end: formatTime(end), status: 'Upcoming', actual: 0,
      recommendationScore: scoreTopic(topic),
    });
    previousSubject = topic.subject;
    cursor = end + 15;
  }
  return sessions;
}
