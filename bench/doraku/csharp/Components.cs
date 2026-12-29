using FFS.Libraries.StaticEcs;

namespace ForgeEcs.Bench.Doraku.CSharp;

/// <summary>First integer field corresponding to upstream Component1.</summary>
internal struct C1 : IComponent
{
    public int Value;
}
/// <summary>Second integer field, equal to one for active system entities.</summary>
internal struct C2 : IComponent
{
    public int Value;
}
/// <summary>Third integer field, equal to one for active system entities.</summary>
internal struct C3 : IComponent
{
    public int Value;
}
/// <summary>Empty component for the first composition, not an ECS tag.</summary>
internal struct Padding1 : IComponent
{
}
/// <summary>Empty component for the second composition, not an ECS tag.</summary>
internal struct Padding2 : IComponent
{
}
/// <summary>Empty component for the third composition, not an ECS tag.</summary>
internal struct Padding3 : IComponent
{
}
/// <summary>Empty component for the fourth composition, not an ECS tag.</summary>
internal struct Padding4 : IComponent
{
}
