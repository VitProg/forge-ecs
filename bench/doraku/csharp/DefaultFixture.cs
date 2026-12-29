using DefaultEcs;

namespace ForgeEcs.Bench.Doraku.CSharp;

/// <summary>Адаптер DefaultEcs 0.17.2, использующий scalar EntitySet iteration.</summary>
internal sealed class DefaultFixture : IFixture
{
    private readonly World world = new();
    private readonly Scenario scenario;
    private readonly int count;
    private readonly Entity[] active;
    private readonly Entity[] padding;
    private readonly EntitySet? query;

    /// <summary>Регистрирует query и подготавливает entities вне таймера.</summary>
    public DefaultFixture(Scenario scenario, int count)
    {
        this.scenario = scenario;
        this.count = count;
        active = new Entity[count];
        padding = new Entity[count * scenario.Padding];
        if (!scenario.IsCreation)
        {
            var builder = world.GetEntities().With<C1>();
            if (scenario.Components >= 2)
            {
                builder = builder.With<C2>();
            }

            if (scenario.Components >= 3)
            {
                builder = builder.With<C3>();
            }

            query = builder.AsSet();
            Setup();
        }
    }

    /// <summary>Создаёт тот же порядок и состав padding, что остальные адаптеры.</summary>
    private void Setup()
    {
        for (var i = 0; i < count; i++)
        {
            for (var j = 0; j < scenario.Padding; j++)
            {
                var e = world.CreateEntity();
                padding[i * scenario.Padding + j] = e;
                if (scenario.Components > 1)
                {
                    switch (j % scenario.Components)
                    {
                        case 0:
                            e.Set<C1>();
                            break;
                        case 1:
                            e.Set<C2>();
                            break;
                        case 2:
                            e.Set<C3>();
                            break;
                    }
                }
            }
            var value = world.CreateEntity();
            active[i] = value;
            value.Set<C1>();
            if (scenario.Components >= 2)
            {
                value.Set(new C2 { Value = 1 });
            }

            if (scenario.Components >= 3)
            {
                value.Set(new C3 { Value = 1 });
            }

            if (scenario.MultipleComposition)
            {
                switch (i % 4)
                {
                    case 0:
                        value.Set<Padding1>();
                        break;
                    case 1:
                        value.Set<Padding2>();
                        break;
                    case 2:
                        value.Set<Padding3>();
                        break;
                    case 3:
                        value.Set<Padding4>();
                        break;
                }
            }
        }
    }

    /// <summary>Выполняет одно создание N entities или query-update без parallel runners.</summary>
    public void Step()
    {
        if (scenario.IsCreation)
        {
            for (var i = 0; i < count; i++)
            {
                var e = world.CreateEntity();
                e.Set<C1>();
                if (scenario.Components >= 2)
                {
                    e.Set<C2>();
                }

                if (scenario.Components >= 3)
                {
                    e.Set<C3>();
                }
            }
            return;
        }
        switch (scenario.Components)
        {
            case 1:
                foreach (ref readonly var e in query!.GetEntities())
                {
                    ++e.Get<C1>().Value;
                }

                break;
            case 2:
                foreach (ref readonly var e in query!.GetEntities())
                {
                    e.Get<C1>().Value += e.Get<C2>().Value;
                }

                break;
            case 3:
                foreach (ref readonly var e in query!.GetEntities())
                {
                    e.Get<C1>().Value += e.Get<C2>().Value + e.Get<C3>().Value;
                }

                break;
        }
    }

    /// <summary>Проверяет каждый компонент, невмешательство в padding и total count.</summary>
    public long Verify(int steps)
    {
        long checksum = 0;
        if (scenario.IsCreation)
        {
            var index = 0;
            foreach (var e in world)
            {
                active[index++] = e;
            }

            if (index != count || new HashSet<Entity>(active).Count != count)
            {
                throw new InvalidOperationException("DefaultEcs created count mismatch");
            }
        }
        var expected = scenario.IsCreation ? 0 : steps * (scenario.Components == 3 ? 2 : 1);
        var activeIndex = 0;
        foreach (var e in active)
        {
            if (e.Get<C1>().Value != expected)
            {
                throw new InvalidOperationException("DefaultEcs active mismatch");
            }

            if (scenario.Components >= 2 && e.Get<C2>().Value != (scenario.IsCreation ? 0 : 1))
            {
                throw new InvalidOperationException("DefaultEcs C2 mismatch");
            }

            if (scenario.Components >= 3 && e.Get<C3>().Value != (scenario.IsCreation ? 0 : 1))
            {
                throw new InvalidOperationException("DefaultEcs C3 mismatch");
            }

            checksum += e.Get<C1>().Value;
            if (scenario.MultipleComposition)
            {
                var group = activeIndex % 4;
                if (e.Has<Padding1>() != (group == 0) || e.Has<Padding2>() != (group == 1) || e.Has<Padding3>() != (group == 2) || e.Has<Padding4>() != (group == 3))
                {
                    throw new InvalidOperationException("DefaultEcs composition markers mismatch");
                }
            }
            activeIndex++;
        }
        foreach (var e in padding)
        {
            if (e.Has<C1>() && e.Get<C1>().Value != 0 || scenario.Components >= 2 && e.Has<C2>() && e.Get<C2>().Value != 0 || scenario.Components >= 3 && e.Has<C3>() && e.Get<C3>().Value != 0)
            {
                throw new InvalidOperationException("DefaultEcs padding modified");
            }
        }

        var total = 0;
        foreach (var e in world)
        {
            total++;
        }

        if (total != count + padding.Length || query is not null && query.Count != count)
        {
            throw new InvalidOperationException("DefaultEcs count mismatch");
        }

        return checksum + count;
    }

    /// <summary>Закрывает query и мир после проверки.</summary>
    public void Dispose()
    {
        query?.Dispose();
        world.Dispose();
    }
}
