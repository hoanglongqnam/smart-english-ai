export const topics = Object.freeze({
  hobbies: { title: 'Sở thích', turns: [
    { question: 'What do you like doing after school?', hint: 'I like playing badminton.' },
    { question: 'When do you do that activity?', hint: 'I do it after school.' },
    { question: 'Why do you enjoy it?', hint: 'Because it is fun.' },
  ] },
  school: { title: 'Trường học', turns: [
    { question: 'What is your favourite subject?', hint: 'My favourite subject is English.' },
    { question: 'What do you do in that lesson?', hint: 'I read and practise speaking.' },
    { question: 'What would you like to learn next?', hint: 'I would like to learn new words.' },
  ] },
  directions: { title: 'Hỏi đường', turns: [
    { question: 'Excuse me, where is the museum?', hint: 'It is next to the park.' },
    { question: 'How can I get there?', hint: 'Go straight and turn left.' },
    { question: 'Is it far from here?', hint: 'No, it is a short walk.' },
  ] },
});
export function nextPractice(topic, turn, answer) {
  if (!Object.hasOwn(topics, topic) || !Number.isInteger(turn) || turn < 0 || turn >= topics[topic].turns.length) throw new RangeError('Invalid practice step');
  if (typeof answer !== 'string' || !answer.trim() || answer.length > 280) throw new RangeError('Invalid practice response');
  const next = topics[topic].turns[turn + 1];
  return { mode: 'scripted', reply: next ? 'Let us try the next question. ' + next.question : 'Practice complete. You can try a new topic!', nextTurn: turn + 1, finished: !next };
}
export function clampPosition(x,y,width,height,viewportWidth,viewportHeight,margin=8) {
  return {x: Math.max(margin,Math.min(x,Math.max(margin,viewportWidth-width-margin))),y: Math.max(margin,Math.min(y,Math.max(margin,viewportHeight-height-margin)))};
}
export function isDrag(dx,dy) { return Math.hypot(dx,dy) >= 6; }
