import { Jobs } from '@forge-ecs/jobs';

const jobs = new Jobs<{ readonly sku: string; readonly priority: number }, string>();

jobs.enqueue({ sku: 'A-31', priority: 1 });
jobs.enqueue({ sku: 'B-05', priority: 3 });

for (const picker of ['picker-a', 'picker-b']) {
    const candidate = jobs
        .snapshot()
        .filter(({ status }) => {
            return status === 'queued';
        })
        .sort((a, b) => {
            return b.data.priority - a.data.priority;
        })[0];

    if (!candidate) {
        break;
    }

    const token = jobs.claim(candidate.id, picker);

    if (!token || !jobs.complete(token)) {
        throw new Error('Picking failed');
    }

    console.log(`${picker} picked ${candidate.data.sku}.`);
}
