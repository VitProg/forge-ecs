using FFS.Libraries.StaticEcs;

namespace ForgeEcs.Bench.Doraku.CSharp;

/// <summary>Отдельный статический тип мира benchmark, не мир Unity-игры.</summary>
internal struct BenchWorld : IWorldType
{
}
/// <summary>Короткий alias существующего C# World API.</summary>
internal abstract class W : World<BenchWorld>
{
}

/// <summary>Адаптер реального StaticECS 2.2.9, с generic foreach API и проверкой padding.</summary>
internal sealed class StaticFixture : IFixture
{
    private readonly Scenario scenario;
    private readonly int count;
    private readonly W.Entity[] active;
    private readonly W.Entity[] padding;

    /// <summary>Создаёт мир и системные entities вне измеряемого прохода.</summary>
    public StaticFixture(Scenario scenario, int count)
    {
        this.scenario = scenario;
        this.count = count;
        active = new W.Entity[count];
        padding = new W.Entity[count * scenario.Padding];
        W.Create();
        W.Types().Component<C1>();
        if (scenario.Components >= 2)
        {
            W.Types().Component<C2>();
        }

        if (scenario.Components >= 3)
        {
            W.Types().Component<C3>();
        }

        if (scenario.MultipleComposition)
        {
            W.Types().Component<Padding1>().Component<Padding2>().Component<Padding3>().Component<Padding4>();
        }

        W.Initialize();
        if (!scenario.IsCreation)
        {
            Setup();
        }
    }

    /// <summary>Располагает padding непосредственно перед каждой активной entity.</summary>
    private void Setup()
    {
        for (var i = 0; i < count; i++)
        {
            for (var j = 0; j < scenario.Padding; j++)
            {
                var entity = W.NewEntity<Default>();
                padding[i * scenario.Padding + j] = entity;
                if (scenario.Components > 1)
                {
                    switch (j % scenario.Components)
                    {
                        case 0:
                            entity.Add<C1>();
                            break;
                        case 1:
                            entity.Add<C2>();
                            break;
                        case 2:
                            entity.Add<C3>();
                            break;
                    }
                }
            }
            var value = W.NewEntity<Default>();
            active[i] = value;
            value.Add<C1>();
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
                        value.Add<Padding1>();
                        break;
                    case 1:
                        value.Add<Padding2>();
                        break;
                    case 2:
                        value.Add<Padding3>();
                        break;
                    case 3:
                        value.Add<Padding4>();
                        break;
                }
            }
        }
    }

    /// <summary>Измеряет одиночное создание или scalar query проход; SIMD и workers не используются.</summary>
    public void Step()
    {
        if (scenario.IsCreation)
        {
            for (var i = 0; i < count; i++)
            {
                var entity = W.NewEntity<Default>();
                entity.Add<C1>();
                if (scenario.Components >= 2)
                {
                    entity.Add<C2>();
                }

                if (scenario.Components >= 3)
                {
                    entity.Add<C3>();
                }
            }
            return;
        }
        switch (scenario.Components)
        {
            case 1:
                foreach (var e in W.Query<All<C1>>().Entities())
                {
                    ++e.Ref<C1>().Value;
                }

                break;
            case 2:
                foreach (var e in W.Query<All<C1, C2>>().Entities())
                {
                    e.Ref<C1>().Value += e.Read<C2>().Value;
                }

                break;
            case 3:
                foreach (var e in W.Query<All<C1, C2, C3>>().Entities())
                {
                    e.Ref<C1>().Value += e.Read<C2>().Value + e.Read<C3>().Value;
                }

                break;
        }
    }

    /// <summary>Проверяет все payload и padding, а не только итоговую сумму.</summary>
    public long Verify(int steps)
    {
        long checksum = 0;
        if (scenario.IsCreation)
        {
            var index = 0;
            foreach (var e in W.Query<All<C1>>().Entities())
            {
                active[index++] = e;
            }

            if (index != count || new HashSet<W.Entity>(active).Count != count)
            {
                throw new InvalidOperationException("StaticECS created count mismatch");
            }
        }
        var expected = scenario.IsCreation ? 0 : steps * (scenario.Components == 3 ? 2 : 1);
        var activeIndex = 0;
        foreach (var entity in active)
        {
            if (entity.Read<C1>().Value != expected)
            {
                throw new InvalidOperationException("StaticECS active C1 mismatch");
            }

            if (scenario.Components >= 2 && entity.Read<C2>().Value != (scenario.IsCreation ? 0 : 1))
            {
                throw new InvalidOperationException("StaticECS C2 mismatch");
            }

            if (scenario.Components >= 3 && entity.Read<C3>().Value != (scenario.IsCreation ? 0 : 1))
            {
                throw new InvalidOperationException("StaticECS C3 mismatch");
            }

            checksum += entity.Read<C1>().Value;
            if (scenario.MultipleComposition)
            {
                var group = activeIndex % 4;
                if (entity.Has<Padding1>() != (group == 0) || entity.Has<Padding2>() != (group == 1) || entity.Has<Padding3>() != (group == 2) || entity.Has<Padding4>() != (group == 3))
                {
                    throw new InvalidOperationException("StaticECS composition markers mismatch");
                }
            }
            activeIndex++;
        }
        foreach (var entity in padding)
        {
            if (entity.Has<C1>() && entity.Read<C1>().Value != 0 || scenario.Components >= 2 && entity.Has<C2>() && entity.Read<C2>().Value != 0 || scenario.Components >= 3 && entity.Has<C3>() && entity.Read<C3>().Value != 0)
            {
                throw new InvalidOperationException("StaticECS padding modified");
            }
        }
        var actualCount = 0;
        foreach (var entity in W.Query().Entities())
        {
            actualCount++;
        }

        if (actualCount != count + padding.Length)
        {
            throw new InvalidOperationException("StaticECS total count mismatch");
        }

        return checksum + count;
    }

    /// <summary>Закрывает статический мир до создания следующего независимого fixture.</summary>
    public void Dispose()
    {
        W.Destroy();
    }
}
