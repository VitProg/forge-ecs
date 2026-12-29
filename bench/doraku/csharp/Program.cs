using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace ForgeEcs.Bench.Doraku.CSharp;

/// <summary>Точка входа одинакового скалярного протокола для реальных C# ECS.</summary>
internal static class Program
{
    /// <summary>Читает параметры, проверяет каждый sample вне таймера и сохраняет JSON.</summary>
    private static void Main(string[] args)
    {
        var options = Options.Parse(args);
        var results = new List<CaseResult>();
        foreach (var framework in new[] { "StaticECS", "Arch", "DefaultEcs" })
        {
            foreach (var scenario in Scenarios.All)
            {
                if (options.Framework is not null && options.Framework != framework)
                {
                    continue;
                }

                if (options.Scenario is not null && options.Scenario != scenario.Name)
                {
                    continue;
                }

                var result = Measure(framework, scenario, options);
                results.Add(result);
                Console.Error.WriteLine($"{framework} {scenario.Name} padding={scenario.Padding}: {result.MeanMs:F6} ms/pass");
            }
        }

        var document = new
        {
            schemaVersion = 1,
            runtime = new
            {
                name = ".NET",
                version = Environment.Version.ToString(),
                description = RuntimeInformation.FrameworkDescription,
                os = RuntimeInformation.OSDescription,
                architecture = RuntimeInformation.ProcessArchitecture.ToString()
            },
            upstream = new
            {
                repository = "https://github.com/Doraku/Ecs.CSharp.Benchmark",
                commit = "e04b02726a8332015ee02efa8d1287cefe418c8a",
                adaptation = "Normalized scalar single-thread workloads. All adapters use C2/C3=1 and actual padding; not original BenchmarkDotNet results."
            },
            libraries = new
            {
                StaticECS = "2.2.9",
                Arch = "1.2.8.1-alpha",
                DefaultEcs = "0.17.2"
            },
            adapters = new
            {
                StaticECS = "Query<All<...>>.Entities foreach",
                Arch = "InlineQuery<IForEach<...>> scalar",
                DefaultEcs = "EntitySet.GetEntities scalar"
            },
            generatedAtUtc = DateTime.UtcNow,
            staticEcsSource = new
            {
                version = "2.2.9",
                commit = "5f89bb6485c952ac702c89f4ac5a891971fb8cb6",
                origin = "external StaticECS 2.2.9 source path compiled unchanged as net8 Release"
            },
            configuration = new
            {
                entityCount = options.Entities,
                warmup = options.Warmup,
                iterations = options.Iterations,
                samples = options.Samples,
                creationWarmup = options.CreateWarmup,
                collectBetweenFixtures = true
            },
            methodology = "Custom Stopwatch harness, not BenchmarkDotNet. Setup, validation, checksum and cleanup excluded. Samples are normalized to one pass. GC.GetAllocatedBytesForCurrentThread counts managed allocation only, not native or retained memory.",
            results,
        };
        var json = JsonSerializer.Serialize(document, new JsonSerializerOptions { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase });
        if (options.Output is { } output)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(output))!);
            File.WriteAllText(output, json);
        }
        else
        {
            Console.WriteLine(json);
        }
    }

    /// <summary>Создаёт независимые fixtures; измеряет только создание или системный проход.</summary>
    private static CaseResult Measure(string framework, Scenario scenario, Options options)
    {
        if (scenario.IsCreation)
        {
            for (var i = 0; i < options.CreateWarmup; i++)
            {
                Collect();
                using var warm = CreateFixture(framework, scenario, options.Entities);
                warm.Step();
                warm.Verify(1);
            }
        }

        var samples = new List<Sample>();
        var iterations = scenario.IsCreation ? 1 : options.Iterations;
        for (var sample = 0; sample < options.Samples; sample++)
        {
            Collect();
            using var fixture = CreateFixture(framework, scenario, options.Entities);
            if (!scenario.IsCreation)
            {
                for (var i = 0; i < options.Warmup; i++)
                {
                    fixture.Step();
                }
            }

            var bytes = GC.GetAllocatedBytesForCurrentThread();
            var start = Stopwatch.GetTimestamp();
            for (var i = 0; i < iterations; i++)
            {
                fixture.Step();
            }

            var totalMs = Stopwatch.GetElapsedTime(start).TotalMilliseconds;
            var totalBytes = GC.GetAllocatedBytesForCurrentThread() - bytes;
            var checksum = fixture.Verify(scenario.IsCreation ? 1 : options.Warmup + iterations);
            samples.Add(new(totalMs / iterations, totalMs, (double)totalBytes / iterations, totalBytes, checksum));
        }
        Collect();
        if (samples.Any(sample =>
        {
            return sample.Checksum != samples[0].Checksum;
        }))
        {
            throw new InvalidOperationException("Nondeterministic checksum");
        }

        var values = samples.Select(sample =>
        {
            return sample.ElapsedMs;
        }).Order().ToArray();
        var mean = values.Average();
        var median = values.Length % 2 == 0 ? (values[values.Length / 2 - 1] + values[values.Length / 2]) / 2 : values[values.Length / 2];
        var stddev = values.Length > 1 ? Math.Sqrt(values.Sum(value =>
        {
            return Math.Pow(value - mean, 2);
        }) / (values.Length - 1)) : 0;
        return new(framework, scenario.Name, options.Entities, scenario.Padding, options.Entities * (scenario.Padding + 1), iterations,
            samples, mean, median, stddev, median * 1_000_000 / options.Entities);
    }

    /// <summary>Выбирает реальную ECS без подмены C# массивным baseline.</summary>
    private static IFixture CreateFixture(string framework, Scenario scenario, int count)
    {
        switch (framework)
        {
            case "StaticECS":
                return new StaticFixture(scenario, count);

            case "Arch":
                return new ArchFixture(scenario, count);

            case "DefaultEcs":
                return new DefaultFixture(scenario, count);

            default:
                throw new ArgumentOutOfRangeException(nameof(framework));
        }
    }

    /// <summary>Принудительный GC выполняется только между fixtures, вне измеряемых действий.</summary>
    private static void Collect()
    {
        GC.Collect();
        GC.WaitForPendingFinalizers();
        GC.Collect();
    }
}

/// <summary>Конфигурация командной строки; small-count smoke не заменяет финальный замер.</summary>
internal sealed record Options(int Entities = 100000, int Warmup = 10, int Iterations = 20, int Samples = 5, int CreateWarmup = 2,
    string? Output = null, string? Framework = null, string? Scenario = null)
{
    /// <summary>Принимает только именованные параметры и проверяет положительные размеры.</summary>
    public static Options Parse(string[] args)
    {
        var values = new Dictionary<string, string>();
        for (var i = 0; i < args.Length; i += 2)
        {
            if (i + 1 >= args.Length || !args[i].StartsWith("--", StringComparison.Ordinal))
            {
                throw new ArgumentException("Expected --key value");
            }

            values.Add(args[i], args[i + 1]);
        }
        int Read(string key, int fallback, int minimum = 1)
        {
            var value = values.TryGetValue(key, out var raw) ? int.Parse(raw) : fallback;
            if (value < minimum)
            {
                throw new ArgumentOutOfRangeException(key);
            }

            return value;
        }
        return new(Read("--entities", 100000), Read("--warmup", 10, 0), Read("--iterations", 20), Read("--samples", 5), Read(values.ContainsKey("--creation-warmup") ? "--creation-warmup" : "--create-warmup", 2, 0),
            values.GetValueOrDefault("--output"), values.GetValueOrDefault("--framework"), values.GetValueOrDefault("--scenario"));
    }
}

/// <summary>Один независимый fixture поддерживает замер, валидацию и освобождение.</summary>
internal interface IFixture : IDisposable
{
    /// <summary>Выполняет один полный измеряемый проход.</summary>
    void Step();
    /// <summary>Проверяет значения, padding и количество сущностей вне таймера.</summary>
    long Verify(int steps);
}

/// <summary>Сценарий задаёт число компонентов, характер прохода и actual padding.</summary>
internal sealed record Scenario(string Name, int Components, int Padding = 0, bool IsCreation = false, bool MultipleComposition = false);

/// <summary>Семь upstream-сценариев развёрнуты в десять наборов параметров.</summary>
internal static class Scenarios
{
    /// <summary>Padding не добавляется в MultipleComposition, где меняется только composition.</summary>
    public static readonly Scenario[] All = [
        new("CreateEntityWithOneComponent", 1, IsCreation: true),
        new("CreateEntityWithTwoComponents", 2, IsCreation: true),
        new("CreateEntityWithThreeComponents", 3, IsCreation: true),
        new("SystemWithOneComponent", 1), new("SystemWithOneComponent", 1, 10),
        new("SystemWithTwoComponents", 2), new("SystemWithTwoComponents", 2, 10),
        new("SystemWithThreeComponents", 3), new("SystemWithThreeComponents", 3, 10),
        new("SystemWithTwoComponentsMultipleComposition", 2, MultipleComposition: true),
    ];
}

/// <summary>Сырые данные sample: elapsedMs/allocatedBytes нормализованы к одному проходу.</summary>
internal sealed record Sample(double ElapsedMs, double TotalElapsedMs, double AllocatedBytes, long TotalAllocatedBytes, long Checksum);
/// <summary>Агрегаты используют одинаковые единицы с TypeScript-стендом.</summary>
internal sealed record CaseResult(string Framework, string Scenario, int EntityCount, int EntityPadding, int TotalEntities,
    int IterationsPerSample, IReadOnlyList<Sample> Samples, double MeanMs, double MedianMs, double StdDevMs, double NsPerEntity);
