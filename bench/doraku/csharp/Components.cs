using FFS.Libraries.StaticEcs;

namespace ForgeEcs.Bench.Doraku.CSharp;

/// <summary>Первое целочисленное поле, соответствующее upstream Component1.</summary>
internal struct C1 : IComponent
{
    public int Value;
}
/// <summary>Второе целочисленное поле, равное единице у активных системных entities.</summary>
internal struct C2 : IComponent
{
    public int Value;
}
/// <summary>Третье целочисленное поле, равное единице у активных системных entities.</summary>
internal struct C3 : IComponent
{
    public int Value;
}
/// <summary>Пустой компонент первой composition, не ECS tag.</summary>
internal struct Padding1 : IComponent
{
}
/// <summary>Пустой компонент второй composition, не ECS tag.</summary>
internal struct Padding2 : IComponent
{
}
/// <summary>Пустой компонент третьей composition, не ECS tag.</summary>
internal struct Padding3 : IComponent
{
}
/// <summary>Пустой компонент четвёртой composition, не ECS tag.</summary>
internal struct Padding4 : IComponent
{
}
