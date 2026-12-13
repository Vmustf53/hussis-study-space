export const kolkataDateKey = (date = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(date);

export const dailyWelcomeKeys = (scope, date) => ({
  completed: `hussi-${scope}-welcome-complete-${date}`,
  snoozed: `hussi-${scope}-welcome-later-${date}`,
  answers: `hussi-${scope}-welcome-answers-${date}`,
});

export const onboardingKeys = (userId) => ({
  pending: `hussi-onboarding-pending-${userId}`,
  complete: `hussi-onboarding-complete-${userId}`,
  answers: `hussi-onboarding-answers-${userId}`,
});

/** Apply chapter completion without treating partially covered chapters as complete. */
export function applyInitialProgress(topics, answers) {
  const completedChapters = new Set(answers.completedChapters || []);
  const coveredTopics = new Set(answers.coveredTopics || []);
  const revisionTopics = new Set(answers.revisionTopics || []);
  return topics.map((topic) => {
    const chapterKey = `${topic.subject}::${topic.chapter}`;
    let status = topic.status;
    if (revisionTopics.has(topic.id)) status = 'Needs revision';
    else if (completedChapters.has(chapterKey)) status = 'Completed';
    else if (coveredTopics.has(topic.id) && status === 'Not started') status = 'In progress';
    return status === topic.status ? topic : { ...topic, status };
  });
}
