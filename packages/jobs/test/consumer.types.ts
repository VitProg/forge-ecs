import type { Entity, World } from '@forge-ecs/core';
import { Jobs, type JobToken } from '@forge-ecs/jobs';
import { createJobsEcs } from '@forge-ecs/jobs/ecs';

export function assign(world: World, entity: Entity): JobToken<string> | null {
    const jobs = new Jobs<{ readonly part: string }, string>();
    const id = jobs.enqueue({ part: 'actuator' });
    const bridge = createJobsEcs(world, jobs, {
        workerId: (worker) => {
            return String(worker.id);
        },
    });

    // @ts-expect-error Worker IDs in this queue are strings.
    jobs.claim(id, 2);
    // @ts-expect-error This payload requires a part.
    jobs.enqueue({ count: 2 });

    return bridge.claim(id, entity);
}
