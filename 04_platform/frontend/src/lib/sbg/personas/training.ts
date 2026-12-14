import type { SbgClient } from '../client';

/**
 * 2026-12-14 — TRAINING: the lessons of whoever is signed in (the owner: "It should be interactive, visual and they should
 * (voluntary for non staff) take a test per module"). The same four calls for a shop's people, a hub's, a driver, a fleet
 * and staff: the server reads who is asking from the sign-in and offers that person's lessons, in the language the app
 * speaks. A test is put and marked on the server: its answers are never in the app.
 */
export function createTrainingApi(sbg: SbgClient) {
  return {
    /** The lessons offered to whoever is signed in, each with where they stand in it. */
    modules: () => sbg.request((c) => c.GET('/v1/sbg/training/modules', {})),

    /** One lesson, with its situations ("What would you do?"). */
    module: (moduleId: string) => sbg.request((c) => c.GET('/v1/sbg/training/modules/{moduleId}', { params: { path: { moduleId } } })),

    /** Start a test: the questions drawn for this person, and for staff the time the clock runs to. */
    startTest: (moduleId: string) => sbg.request((c) => c.POST('/v1/sbg/training/modules/{moduleId}/tests', { params: { path: { moduleId } } })),

    /** Send a test's answers, once: the result, and every wrong answer explained. */
    answerTest: (moduleId: string, attemptId: string, answers: Record<string, string>) =>
      sbg.request((c) => c.POST('/v1/sbg/training/modules/{moduleId}/tests/{attemptId}/answers', { params: { path: { moduleId, attemptId } }, body: { answers } })),
  };
}

export type TrainingApi = ReturnType<typeof createTrainingApi>;
