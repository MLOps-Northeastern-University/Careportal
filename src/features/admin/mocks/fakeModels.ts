import type { ProposedSchemas } from '@/api/schemas';

/*
 * The models the fake Backend serves, as the MLModel repo would register them:
 * the watch's tremor estimator, dyskinesia detector and wear detector. One rollout
 * is in progress and one model is drifting, so every state shows. Synthetic.
 */

type FakeModel = ProposedSchemas['ModelStatus'];

const HOUR_MS = 60 * 60 * 1000;

function seed(now: Date): FakeModel[] {
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * HOUR_MS).toISOString();
  return [
    {
      id: 'tremor_estimator',
      name: 'Tremor estimator',
      purpose: 'Tremor severity (0–4) from the watch, every 10 minutes',
      live_version: '3.2.0',
      previous_version: '3.1.2',
      available_versions: ['3.3.0', '3.2.0', '3.1.2'],
      rollout: {
        version: '3.3.0',
        traffic_share: 0.1,
        started_at: hoursAgo(26),
        error_rate: 0.004,
      },
      health: 'healthy',
      error_rate: 0.003,
      drift: 'none',
      evaluated_at: hoursAgo(1),
    },
    {
      id: 'dyskinesia_detector',
      name: 'Dyskinesia detector',
      purpose: 'Likelihood of dyskinesia from the watch, every 10 minutes',
      live_version: '1.4.1',
      previous_version: '1.4.0',
      available_versions: ['1.4.1', '1.4.0'],
      rollout: null,
      health: 'degraded',
      error_rate: 0.021,
      drift: 'watch',
      evaluated_at: hoursAgo(1),
    },
    {
      id: 'wear_detector',
      name: 'Wear detector',
      purpose: 'Whether the watch is on the wrist',
      live_version: '2.0.0',
      previous_version: null,
      available_versions: ['2.0.0'],
      rollout: null,
      health: 'healthy',
      error_rate: 0.001,
      drift: 'none',
      evaluated_at: hoursAgo(1),
    },
  ];
}

let models = seed(new Date());

export const fakeModels = {
  all: (): readonly FakeModel[] => models,
  find: (id: string) => models.find((m) => m.id === id),
  save(model: FakeModel): FakeModel {
    models = models.map((m) => (m.id === model.id ? model : m));
    return model;
  },
  reset(): void {
    models = seed(new Date());
  },
};
