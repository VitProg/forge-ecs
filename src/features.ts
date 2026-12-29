import type { EventDef } from './descriptors.js';
import type { EventReceiver } from './events.js';
import type { World } from './world.js';

/** Система получает явный мир и dt; singleton и скрытого игрового clock нет. */
export interface System {
    init?(world: World): void;

    update(dt: number, world: World): void;

    destroy?(world: World): void;
}

/** Короткую систему можно объявить функцией без lifecycle-обвязки. */
export type SystemInput = System | ((dt: number, world: World) => void);

/** Одноразовая работа выполняется при Init и освобождается при Dispose. */
export interface CallOnceSystem {
    init(world: World): void;

    destroy?(world: World): void;
}

/** Тип payload обработчика определяется descriptor события. */
export interface EventSystem<T> {
    readonly handle: (value: T, world: World) => void;

    readonly init?: (world: World) => void;

    readonly destroy?: (world: World) => void;
}

export type EventHandler<T> = (value: T, world: World) => void;

/** Не позволяет опечатке в lifecycle-методе превратиться в незадействованное поле. */
type ExactSystem<S, Contract> = S & Record<Exclude<keyof S, keyof Contract>, never>;

/** Типизирует отдельную функцию или lifecycle-объект при объявлении, сохраняя исходную ссылку. */
export function createSystem<S extends System>(system: ExactSystem<S, System>): S;

export function createSystem(
    system: (dt: number, world: World) => void,
): (dt: number, world: World) => void;

export function createSystem(system: SystemInput): SystemInput {
    return system;
}

/** Типизирует одноразовую систему; обязательный Init и заданный Destroy сохраняются в результате. */
export function createCallOnceSystem<S extends CallOnceSystem>(
    system: ExactSystem<S, CallOnceSystem>,
): S;

export function createCallOnceSystem(
    system: (world: World) => void,
): (world: World) => void;

export function createCallOnceSystem(
    system: CallOnceSystem | ((world: World) => void),
): CallOnceSystem | ((world: World) => void) {
    return system;
}

/** Выводит payload из event descriptor и проверяет обработчик уже при объявлении системы. */
export function createEventSystem<T, S extends EventSystem<NoInfer<T>>>(
    def: EventDef<T>,
    system: ExactSystem<S, EventSystem<NoInfer<T>>>,
): S;

export function createEventSystem<T>(
    def: EventDef<T>,
    system: EventHandler<NoInfer<T>>,
): EventHandler<T>;

export function createEventSystem<T>(
    _def: EventDef<T>,
    system: EventSystem<T> | EventHandler<T>,
): EventSystem<T> | EventHandler<T> {
    return system;
}

type Phase = 'update' | 'fixed' | 'late' | 'render' | 'once';

/** Внутренняя запись хранит единую обвязку lifecycle и стабильный порядок. */
interface SystemEntry {
    readonly phase: Phase;

    readonly order: number;

    readonly sequence: number;

    readonly system: System;

    attempted: boolean;

    destroyed: boolean;
}

/** Группы систем: числовой order, затем порядок регистрации. */
export class SystemRegistry {
    private readonly entries: SystemEntry[] = [];

    private readonly running = new Set<Phase>();

    private started = false;

    private initialized = false;

    private disposed = false;

    private sequence = 0;

    private lifecycleDepth = 0;

    constructor(private readonly world: World) {
        // Дополнительных действий не требуется.
    }

    /** Позволяет World отклонить reset/load/dispose внутри Init, Update или Destroy callbacks. */
    get isExecuting(): boolean {
        return this.running.size > 0 || this.lifecycleDepth > 0;
    }

    /** Добавляет обычную кадровую систему до Initialize. */
    addUpdate(system: SystemInput, order = 0): this {
        return this.add('update', system, order);
    }

    /** Добавляет систему явного физического шага host. */
    addFixed(system: SystemInput, order = 0): this {
        return this.add('fixed', system, order);
    }

    /** Добавляет систему позднего кадрового шага. */
    addLate(system: SystemInput, order = 0): this {
        return this.add('late', system, order);
    }

    /** Добавляет render-стадию без зависимости от графической библиотеки. */
    addRender(system: SystemInput, order = 0): this {
        return this.add('render', system, order);
    }

    /** Выполняет одноразовую работу только при инициализации систем. */
    addCallOnce(system: CallOnceSystem | ((world: World) => void), order = 0): this {
        const lifecycle = typeof system === 'function' ? { init: system } : system;

        return this.add(
            'once',
            {
                init: (world) => {
                    return lifecycle.init(world);
                },
                update: () => {
                    // Дополнительных действий не требуется.
                },
                destroy: (world) => {
                    return lifecycle.destroy?.(world);
                },
            },
            order,
        );
    }

    /** Копит elapsed и передаёт всё время одним вызовом, без catch-up цикла. */
    addRateLimitedUpdate(hz: number, system: SystemInput, order = 0): this {
        if (!Number.isFinite(hz)) {
            throw new Error('Частота системы должна быть конечной');
        }

        const inner = this.normalize(system);
        const interval = hz > 0 ? 1 / hz : 0;
        let accumulator = 0;

        return this.add(
            'update',
            {
                init: (world) => {
                    return inner.init?.(world);
                },
                update: (dt, world) => {
                    if (dt <= 0) {
                        return;
                    }

                    accumulator += dt;

                    if (accumulator < interval) {
                        return;
                    }

                    const elapsed = accumulator;

                    accumulator = 0;
                    inner.update(elapsed, world);
                },
                destroy: (world) => {
                    return inner.destroy?.(world);
                },
            },
            order,
        );
    }

    /** Создаёт receiver при Init и гарантирует его закрытие даже при ошибке Destroy. */
    addEventReceiver<T>(
        def: EventDef<T>,
        handler: EventHandler<NoInfer<T>> | EventSystem<NoInfer<T>>,
        order = 0,
    ): this {
        let receiver: EventReceiver<T> | undefined;
        const inner: EventSystem<T> =
            typeof handler === 'function' ? { handle: handler } : handler;

        return this.add(
            'update',
            {
                init: (world) => {
                    receiver = world.registerEventReceiver(def);
                    inner.init?.(world);
                },
                update: (_dt, world) => {
                    receiver?.forEach((event) => {
                        return inner.handle(event.value, world);
                    });
                },
                destroy: (world) => {
                    try {
                        inner.destroy?.(world);
                    } finally {
                        receiver?.dispose();
                        receiver = undefined;
                    }
                },
            },
            order,
        );
    }

    /** Инициализирует в общем стабильном порядке, при ошибке закрывает начатые системы. */
    initialize(): void {
        this.assertOpen();

        if (this.started) {
            throw new Error('Системы уже инициализировались');
        }

        this.started = true;
        this.entries.sort((a, b) => {
            return a.order - b.order || a.sequence - b.sequence;
        });

        try {
            for (const entry of this.entries) {
                entry.attempted = true;
                this.lifecycleDepth++;

                try {
                    entry.system.init?.(this.world);
                } finally {
                    this.lifecycleDepth--;
                }

                if (this.disposed) {
                    throw new Error('Реестр закрыт во время Init');
                }
            }

            this.initialized = true;
        } catch (error) {
            try {
                this.dispose();
            } catch (cleanup) {
                throw new AggregateError(
                    [error, cleanup],
                    'Ошибка Init и освобождения систем',
                );
            }

            throw error;
        }
    }

    /** Выполняет Update-группу; state barrier управляется World. */
    update(dt: number): void {
        this.run('update', dt);
    }

    /** Выполняет фиксированный шаг, не пытаясь синхронизировать host clock. */
    fixed(dt: number): void {
        this.run('fixed', dt);
    }

    /** Выполняет позднюю группу; state barrier управляется World. */
    late(dt: number): void {
        this.run('late', dt);
    }

    /** Выполняет render-группу. */
    render(dt: number): void {
        this.run('render', dt);
    }

    /** Закрывает все начатые системы в обратном порядке, собирая ошибки cleanup. */
    dispose(): void {
        if (this.disposed) {
            return;
        }

        this.disposed = true;
        this.initialized = false;

        const errors: unknown[] = [];

        for (let i = this.entries.length - 1; i >= 0; i--) {
            const entry = this.entries[i];

            if (!entry || !entry.attempted || entry.destroyed) {
                continue;
            }

            entry.destroyed = true;
            this.lifecycleDepth++;

            try {
                entry.system.destroy?.(this.world);
            } catch (error) {
                errors.push(error);
            } finally {
                this.lifecycleDepth--;
            }
        }

        this.entries.length = 0;

        if (errors.length) {
            throw new AggregateError(errors, 'Ошибки освобождения систем');
        }
    }

    /** Запрещает регистрацию после старта и нечисловой порядок. */
    private add(phase: Phase, system: SystemInput, order: number): this {
        this.assertOpen();

        if (this.started) {
            throw new Error('Системы регистрируются до Initialize');
        }

        if (!Number.isFinite(order)) {
            throw new Error('Порядок системы должен быть конечным');
        }

        this.entries.push({
            phase,
            order,
            sequence: this.sequence++,
            system: this.normalize(system),
            attempted: false,
            destroyed: false,
        });

        return this;
    }

    /** Приводит короткую функцию к единому внутреннему контракту без any/casts. */
    private normalize(system: SystemInput): System {
        return typeof system === 'function' ? { update: system } : system;
    }

    /** Проход имеет фиксированный состав; вложенный запуск той же стадии запрещён. */
    private run(phase: Phase, dt: number): void {
        this.assertOpen();

        if (!this.initialized) {
            throw new Error('Системы ещё не инициализированы');
        }

        if (!Number.isFinite(dt) || dt < 0) {
            throw new Error('dt должен быть конечным и неотрицательным');
        }

        if (this.running.has(phase)) {
            throw new Error('Повторный запуск той же группы систем');
        }

        this.running.add(phase);

        try {
            for (const entry of this.entries) {
                if (this.disposed) {
                    break;
                }

                if (entry.phase === phase) {
                    entry.system.update(dt, this.world);
                }
            }
        } finally {
            this.running.delete(phase);
        }
    }

    /** Все операции после Dispose завершаются явной ошибкой. */
    private assertOpen(): void {
        if (this.disposed) {
            throw new Error('Реестр систем закрыт');
        }
    }
}

/** База feature: тип класса является ID по умолчанию, строки для связей не нужны. */
export abstract class FeatureBase {
    readonly id: object = this.constructor;

    /** Регистрирует descriptors до создания state/services. */
    registerTypes(_world: World): void {
        // Дополнительных действий не требуется.
    }

    /** Создаёт state и автоматически связанные event descriptors. */
    registerState(_world: World): void {
        // Дополнительных действий не требуется.
    }

    /** Создаёт сервисы после регистрации state всех features. */
    registerServices(_world: World): void {
        // Дополнительных действий не требуется.
    }

    /** Добавляет системы после подготовки всех сервисов. */
    registerSystems(_world: World): void {
        // Дополнительных действий не требуется.
    }
}

/** Выполняет bootstrap passes для всех features перед Init систем. */
export class FeatureRegistry {
    private readonly features: FeatureBase[] = [];

    private readonly ids = new Set<object>();

    private started = false;

    private disposed = false;

    constructor(private readonly world: World) {
        // Дополнительных действий не требуется.
    }

    /** Один класс feature регистрируется однократно; ID при необходимости переопределяется token. */
    add(feature: FeatureBase): this {
        if (this.disposed || this.started) {
            throw new Error('Features регистрируются до Initialize');
        }

        if (this.ids.has(feature.id)) {
            throw new Error('Feature уже зарегистрирована');
        }

        this.ids.add(feature.id);
        this.features.push(feature);

        return this;
    }

    /** Сначала types всех features, затем state, services, systems и system Init. */
    initialize(): void {
        if (this.disposed || this.started) {
            throw new Error('Features уже инициализировались или закрыты');
        }

        this.started = true;

        for (const feature of this.features) {
            feature.registerTypes(this.world);
        }

        for (const feature of this.features) {
            feature.registerState(this.world);
        }

        for (const feature of this.features) {
            feature.registerServices(this.world);
        }

        for (const feature of this.features) {
            feature.registerSystems(this.world);
        }

        this.world.systems.initialize();
    }

    /** Освобождает registry; lifecycle state/services/systems закрывается в World.Dispose. */
    dispose(): void {
        if (this.disposed) {
            return;
        }

        this.disposed = true;
        this.features.length = 0;
        this.ids.clear();
    }
}
