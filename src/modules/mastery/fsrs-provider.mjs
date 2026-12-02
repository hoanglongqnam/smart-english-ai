// Fixed FSRS-6 configuration; changing parameters requires a versioned migration.
import {fsrs, generatorParameters} from 'ts-fsrs';
import {FSRS_TARGET} from './recall-review-contract.mjs';

const parameters = generatorParameters({
  request_retention: 0.9, maximum_interval: 36500,
  w: [0.212,1.2931,2.3065,8.2956,6.4133,0.8334,3.0194,0.001,1.8722,0.1666,0.796,1.4835,0.0614,0.2629,1.6483,0.6014,1.8729,0.5425,0.0912,0.0658,0.1542],
  enable_fuzz: false, enable_short_term: true, learning_steps: ['1m','10m'], relearning_steps: ['10m']
});
const engine = fsrs(parameters);
export const fsrsProvider = Object.freeze({
  id: FSRS_TARGET,
  next(data, rating, reviewedAt) {
    const card = {
      due: new Date(data.dueAt), last_review: data.lastReviewAt === null ? undefined : new Date(data.lastReviewAt),
      stability: data.stability, difficulty: data.difficulty, elapsed_days: data.elapsedDays,
      scheduled_days: data.scheduledDays, reps: data.reps, lapses: data.lapses,
      learning_steps: data.learningSteps, state: data.state
    };
    const result = engine.next(card, new Date(reviewedAt), rating).card;
    return {dueAt: result.due.toISOString(), lastReviewAt: result.last_review?.toISOString() ?? null,
      stability: result.stability, difficulty: result.difficulty, elapsedDays: result.elapsed_days,
      scheduledDays: result.scheduled_days, reps: result.reps, lapses: result.lapses,
      learningSteps: result.learning_steps, state: result.state};
  }
});
