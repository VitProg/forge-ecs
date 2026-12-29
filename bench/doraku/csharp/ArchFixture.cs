using Arch.Core;
using Arch.Core.Utils;

namespace ForgeEcs.Bench.Doraku.CSharp;

/// <summary>Arch scalar inline query with normalized C2/C3 and actual padding.</summary>
internal sealed class ArchFixture : IFixture
{
    private readonly World world = World.Create();
    private readonly Scenario scenario;
    private readonly int count;
    private readonly Entity[] active;
    private readonly Entity[] padding;
    private readonly ComponentType[] archetype;
    private readonly QueryDescription query;
    private Increment1 update1;
    private Increment2 update2;
    private Increment3 update3;

    /// <summary>Scalar structure without a delegate, matching upstream Arch_MonoThread.</summary>
    private struct Increment1 : IForEach<C1>
    {
        public void Update(ref C1 c1)
        {
            ++c1.Value;
        }
    }
    /// <summary>Scalar addition of two components.</summary>
    private struct Increment2 : IForEach<C1, C2>
    {
        public void Update(ref C1 c1, ref C2 c2)
        {
            c1.Value += c2.Value;
        }
    }
    /// <summary>Scalar addition of three components.</summary>
    private struct Increment3 : IForEach<C1, C2, C3>
    {
        public void Update(ref C1 c1, ref C2 c2, ref C3 c3)
        {
            c1.Value += c2.Value + c3.Value;
        }
    }

    /// <summary>Archetype matches the filter; system reserve/setup is outside the timer.</summary>
    public ArchFixture(Scenario scenario, int count)
    {
        this.scenario = scenario;
        this.count = count;
        active = new Entity[count];
        padding = new Entity[count * scenario.Padding];
        archetype = scenario.Components switch
        {
            1 => [typeof(C1)],
            2 => [typeof(C1), typeof(C2)],
            _ => [typeof(C1), typeof(C2), typeof(C3)]
        };
        query = new QueryDescription { All = archetype };
        if (!scenario.IsCreation)
        {
            world.Reserve(archetype, count);
            Setup();
        }
    }

    /// <summary>Creates padding with the same composition and four compositions through components.</summary>
    private void Setup()
    {
        for (var i = 0; i < count; i++)
        {
            for (var j = 0; j < scenario.Padding; j++)
            {
                var e = scenario.Components == 1 ? world.Create([]) : (j % scenario.Components) switch
                {
                    0 => world.Create<C1>(),
                    1 => world.Create<C2>(),
                    _ => world.Create<C3>()
                };
                padding[i * scenario.Padding + j] = e;
            }
            var value = world.Create(archetype);
            active[i] = value;
            if (scenario.Components >= 2)
            {
                world.Set(value, new C2 { Value = 1 });
            }

            if (scenario.Components >= 3)
            {
                world.Set(value, new C3 { Value = 1 });
            }

            if (scenario.MultipleComposition)
            {
                switch (i % 4)
                {
                    case 0:
                        world.Add<Padding1>(value);
                        break;
                    case 1:
                        world.Add<Padding2>(value);
                        break;
                    case 2:
                        world.Add<Padding3>(value);
                        break;
                    case 3:
                        world.Add<Padding4>(value);
                        break;
                }
            }
        }
    }

    /// <summary>Reserve during creation is included in the timer, as in the original Arch benchmark.</summary>
    public void Step()
    {
        if (scenario.IsCreation)
        {
            world.Reserve(archetype, count);
            for (var i = 0; i < count; i++)
            {
                world.Create(archetype);
            }

            return;
        }
        switch (scenario.Components)
        {
            case 1:
                world.InlineQuery<Increment1, C1>(in query, ref update1);
                break;
            case 2:
                world.InlineQuery<Increment2, C1, C2>(in query, ref update2);
                break;
            case 3:
                world.InlineQuery<Increment3, C1, C2, C3>(in query, ref update3);
                break;
        }
    }

    /// <summary>Checks active entities, untouched padding, and total entity count.</summary>
    public long Verify(int steps)
    {
        long checksum = 0;
        if (scenario.IsCreation)
        {
            var index = 0;
            world.Query(in query, (Entity e) =>
            {
                active[index++] = e;
            });
            if (index != count || new HashSet<Entity>(active).Count != count)
            {
                throw new InvalidOperationException("Arch created count mismatch");
            }
        }
        var expected = scenario.IsCreation ? 0 : steps * (scenario.Components == 3 ? 2 : 1);
        var activeIndex = 0;
        foreach (var e in active)
        {
            if (world.Get<C1>(e).Value != expected)
            {
                throw new InvalidOperationException("Arch active mismatch");
            }

            if (scenario.Components >= 2 && world.Get<C2>(e).Value != (scenario.IsCreation ? 0 : 1))
            {
                throw new InvalidOperationException("Arch C2 mismatch");
            }

            if (scenario.Components >= 3 && world.Get<C3>(e).Value != (scenario.IsCreation ? 0 : 1))
            {
                throw new InvalidOperationException("Arch C3 mismatch");
            }

            checksum += world.Get<C1>(e).Value;
            if (scenario.MultipleComposition)
            {
                var group = activeIndex % 4;
                if (world.Has<Padding1>(e) != (group == 0) || world.Has<Padding2>(e) != (group == 1) || world.Has<Padding3>(e) != (group == 2) || world.Has<Padding4>(e) != (group == 3))
                {
                    throw new InvalidOperationException("Arch composition markers mismatch");
                }
            }
            activeIndex++;
        }
        foreach (var e in padding)
        {
            if (world.Has<C1>(e) && world.Get<C1>(e).Value != 0 || scenario.Components >= 2 && world.Has<C2>(e) && world.Get<C2>(e).Value != 0 || scenario.Components >= 3 && world.Has<C3>(e) && world.Get<C3>(e).Value != 0)
            {
                throw new InvalidOperationException("Arch padding modified");
            }
        }

        if (world.Size != count + padding.Length)
        {
            throw new InvalidOperationException("Arch total count mismatch");
        }

        return checksum + count;
    }

    /// <summary>Closes the world after each sample.</summary>
    public void Dispose()
    {
        World.Destroy(world);
    }
}
