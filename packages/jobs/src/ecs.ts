import { component, type Entity, type World } from '@forge-ecs/core';
import type { Jobs, JobToken, JobWorkerId } from './index.js';

export interface JobsEcsOptions<WorkerId extends JobWorkerId> {
    readonly workerId: (entity: Entity) => WorkerId;
    /** Если true, удаление исполнителя или адаптера возвращает его заказ в очередь. */
    readonly requeueOnRemove?: boolean;
}

export interface JobsEcs<WorkerId extends JobWorkerId = number> {
    claim(jobId: number, entity: Entity): JobToken<WorkerId> | null;
    complete(token: JobToken<WorkerId>): boolean;
    cancel(token: JobToken<WorkerId>, requeue?: boolean): boolean;
    dispose(): void;
}

/** Связывает выдачу заказа с жизненным циклом сущности ForgeECS. */
export function createJobsEcs<T, WorkerId extends JobWorkerId>(
    world: World,
    queue: Jobs<T, WorkerId>,
    options: JobsEcsOptions<NoInfer<WorkerId>>,
): JobsEcs<WorkerId> {
    const active = new Map<JobToken<WorkerId>, Entity>();
    const requeueOnRemove = options.requeueOnRemove ?? true;
    let disposed = false;
    const Assignment = component<{ token: JobToken<WorkerId> | undefined }>(
        () => {
            return { token: undefined };
        },
        {
            name: 'jobs.assignment',
            // Скопированная сущность получает собственное назначение через claim.
            clone: () => {
                return { token: undefined };
            },
            onDelete({ token }) {
                if (token && active.delete(token)) {
                    queue.cancel(token, requeueOnRemove);
                }
            },
        },
    );

    world.types.component(Assignment);
    world.systems.addCallOnce({
        name: 'jobs.lifecycle',
        init() {
            /* Lifecycle cleanup runs in destroy. */
        },
        destroy: dispose,
    });

    function claim(jobId: number, entity: Entity): JobToken<WorkerId> | null {
        if (disposed || world.resolve(entity.gid) !== entity) {
            return null;
        }

        const workerId = options.workerId(entity);

        if (disposed || world.resolve(entity.gid) !== entity) {
            return null;
        }

        const previous = entity.tryGet(Assignment)?.token;

        if (previous && queue.isCurrent(previous)) {
            return null;
        }

        if (previous) {
            active.delete(previous);
        }

        const token = queue.claim(jobId, workerId);

        if (!token) {
            return null;
        }

        try {
            entity.ensure(Assignment)
                .ref(Assignment).token = token;
            active.set(token, entity);

            return token;
        } catch (error) {
            queue.cancel(token, true);

            throw error;
        }
    }

    function close(
        token: JobToken<WorkerId>,
        complete: boolean,
        requeue = false,
    ): boolean {
        const entity = active.get(token);

        if (!entity) {
            return false;
        }

        if (world.resolve(entity.gid) === entity) {
            const marker = entity.tryGet(Assignment);

            if (marker?.token === token) {
                marker.token = undefined;

                try {
                    entity.delete(Assignment);
                } catch (error) {
                    marker.token = token;

                    throw error;
                }
            }
        }

        active.delete(token);

        return complete ? queue.complete(token) : queue.cancel(token, requeue);
    }

    function dispose(): void {
        if (disposed) {
            return;
        }

        for (const token of active.keys()) {
            close(token, false, requeueOnRemove);
        }

        disposed = true;
    }

    return {
        claim,
        complete: (token) => {
            return close(token, true);
        },
        cancel: (token, requeue) => {
            return close(token, false, requeue);
        },
        dispose,
    };
}
