/** Идентификатор исполнителя, назначаемый приложением. */
export type JobWorkerId = number | string;

/** Токен действует только для конкретной выдачи в конкретной очереди. */
export interface JobToken<WorkerId extends JobWorkerId = number> {
    readonly jobId: number;
    readonly workerId: WorkerId;
    readonly assignment: number;
}

export type JobStatus = 'queued' | 'claimed' | 'completed' | 'cancelled';
export const JOB_HISTORY_LIMIT = 64;

export interface JobSnapshot<T, WorkerId extends JobWorkerId = number> {
    readonly id: number;
    readonly data: T;
    readonly status: JobStatus;
    readonly workerId: WorkerId | null;
}

export interface JobsOptions {
    /** Количество последних закрытых заказов в снимке. Нуль отключает историю. */
    readonly historyLimit?: number;
}

interface Job<T, WorkerId extends JobWorkerId> {
    readonly id: number;
    readonly data: T;
    status: JobStatus;
    workerId: WorkerId | null;
    token: JobToken<WorkerId> | null;
}

/** Синхронная очередь с эксклюзивной выдачей работы. Выбор заказа остаётся у приложения. */
export class Jobs<T, WorkerId extends JobWorkerId = number> {
    private nextJobId = 1;

    private nextAssignment = 1;

    private readonly records = new Map<number, Job<T, WorkerId>>();

    private readonly assignments = new Map<WorkerId, JobToken<WorkerId>>();

    private readonly closedIds: number[] = [];

    private readonly historyLimit: number;

    constructor(options: JobsOptions = {}) {
        this.historyLimit = options.historyLimit ?? JOB_HISTORY_LIMIT;

        if (!Number.isSafeInteger(this.historyLimit) || this.historyLimit < 0) {
            throw new RangeError(
                'Jobs historyLimit must be a non-negative safe integer.',
            );
        }
    }

    enqueue(data: T): number {
        const id = this.nextJobId;

        do {
            this.nextJobId =
                this.nextJobId === Number.MAX_SAFE_INTEGER ? 1 : this.nextJobId + 1;
        } while (this.records.has(this.nextJobId));

        this.records.set(id, { id, data, status: 'queued', workerId: null, token: null });

        return id;
    }

    claim(jobId: number, workerId: WorkerId): JobToken<WorkerId> | null {
        const job = this.records.get(jobId);

        if (job?.status !== 'queued' || this.assignments.has(workerId)) {
            return null;
        }

        const token = Object.freeze({ jobId, workerId, assignment: this.nextAssignment });

        this.nextAssignment =
            this.nextAssignment === Number.MAX_SAFE_INTEGER ? 1 : this.nextAssignment + 1;
        this.assignments.set(workerId, token);
        job.workerId = workerId;
        job.token = token;
        job.status = 'claimed';

        return token;
    }

    /** Проверяет, что объект токена всё ещё соответствует активной выдаче. */
    isCurrent(token: JobToken<WorkerId>): boolean {
        return this.records.get(token.jobId)?.token === token;
    }

    complete(token: JobToken<WorkerId>): boolean {
        return this.close(token, 'completed');
    }

    cancel(token: JobToken<WorkerId>, requeue = false): boolean {
        return this.close(token, requeue ? 'queued' : 'cancelled');
    }

    /** Отменяет ещё не выданный заказ. */
    discard(jobId: number): boolean {
        const job = this.records.get(jobId);

        if (job?.status !== 'queued') {
            return false;
        }

        job.status = 'cancelled';
        this.keepRecentClosed(jobId);

        return true;
    }

    status(jobId: number): JobStatus | undefined {
        return this.records.get(jobId)?.status;
    }

    /** Возвращает записи в порядке постановки в очередь; payload передаётся по ссылке. */
    snapshot(): readonly JobSnapshot<T, WorkerId>[] {
        return Array.from(this.records.values(), ({ id, data, status, workerId }) => {
            return {
                id,
                data,
                status,
                workerId,
            };
        });
    }

    private close(token: JobToken<WorkerId>, status: JobStatus): boolean {
        const job = this.records.get(token.jobId);

        if (job?.token !== token) {
            return false;
        }

        this.assignments.delete(token.workerId);
        job.token = null;
        job.workerId = status === 'queued' ? null : token.workerId;
        job.status = status;

        if (status !== 'queued') {
            this.keepRecentClosed(job.id);
        }

        return true;
    }

    private keepRecentClosed(id: number): void {
        this.closedIds.push(id);

        if (this.closedIds.length > this.historyLimit) {
            this.records.delete(this.closedIds.shift()!);
        }
    }
}
