import { createWorld } from '@forge-ecs/core';
import { Jobs } from '@forge-ecs/jobs';
import { createJobsEcs } from '@forge-ecs/jobs/ecs';

const world = createWorld();
const jobs = new Jobs<{ readonly equipment: string }>();
const workers = createJobsEcs(world, jobs, {
    workerId: (entity) => {
        return entity.id;
    },
});

world.initialize();
const job = jobs.enqueue({ equipment: 'antenna' });

try {
    const original = world.newEntity();
    const token = workers.claim(job, original);

    if (!token) {
        throw new Error('Drone could not accept repair');
    }

    original.destroy();
    const replacement = workers.claim(job, world.newEntity());

    if (!replacement || workers.complete(token) || !workers.complete(replacement)) {
        throw new Error('Repair reassignment failed');
    }

    console.log('Replacement drone repaired the antenna.');
} finally {
    world.dispose();
}
