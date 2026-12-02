import type { FastifyInstance, FastifyRequest } from 'fastify';
import { startRouteMission, arrivedAtMission, startWorkMission } from './mission.progress.js';
import { authenticate, currentUser } from '../../utils/authGuards.js';
import { respond } from '../../utils/respond.js';

const ID_PARAMS = { type: 'object', properties: { id: { type: 'string' } } } as const;
const SECURED = [{ bearerAuth: [] }];
const missionId = (request: FastifyRequest) => (request.params as { id: string }).id;

/** The steps of a job, each one a button for the artisan: same shape, only the service call differs. */
const ARTISAN_STEPS = [
  { path: 'start-route', run: startRouteMission, summary: 'Artisan starts the trip (the client is told "on the way")' },
  { path: 'arrived', run: arrivedAtMission, summary: 'Artisan arrives at the client (the client is told "arrived")' },
  { path: 'start-work', run: startWorkMission, summary: 'Artisan starts work (IN_PROGRESS, the timer starts)' },
] as const;

export function artisanStepRoutes(app: FastifyInstance) {
  for (const step of ARTISAN_STEPS) {
    app.post(
      `/:id/${step.path}`,
      {
        schema: {
          tags: ['Missions'],
          summary: step.summary,
          security: SECURED,
          params: ID_PARAMS,
          // Where the artisan is, used by "arrived".
          body: {
            type: ['object', 'null'],
            properties: {
              lat: { type: 'number', minimum: -90, maximum: 90 },
              lng: { type: 'number', minimum: -180, maximum: 180 },
            },
          },
        },
        onRequest: [authenticate],
      },
      async (request, reply) => {
        const position = (request.body ?? {}) as { lat?: number; lng?: number };
        return respond(reply, () => step.run(missionId(request), currentUser(request).userId, position));
      },
    );
  }
}
