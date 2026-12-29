using RaidLogExporter;

namespace AchievementLadder.Tests;

public class RaidItemTooltipParserTests
{
    private const string Gauntlets = """
        <table class="tooltip-table"><tr><td><b class="q4">Fitted Ironbark Gauntlets</b><br /><span class="q i">Item Level 850</span><br />Binds when picked up<table width="100%"><tr><td>Hands</td><th>Plate</th></tr></table><span class="ia">427 Armor</span><br /><span class="s1">+1532 Stamina</span><br /><span class="s2">+1021 [Strength or Intellect]</span><br /></td></tr></table><table class="tooltip-table"><tr><td><span class="q2 s3">+884 Haste&nbsp;<small>(<a href="javascript:;" onclick="g_setRatingLevel(this,110,36,884)">2.08%&nbsp;@&nbsp;L110</a>)</small></span><br /><!--sockets-->Durability 55 / 55<br />Requires Level 110<br />Sell Price: <span class="moneygold">28</span></td></tr></table>
        """;

    private const string Recipe = """
        <table class="tooltip-table"><tr><td><b class="q3">Vantus Rune Technique: Ursoc</b><br /><b class="dsc q2" style="font-size:12px">Rank 1</b><br /><span class="q i">Item Level 110</span><br />Unique<br />Requires <a href="?skill=773" class="q1">Inscription</a> (800)</td></tr></table><table class="tooltip-table"><tr><td><!--sockets--><span class="q2">Use:  <a href="?spell=1" class="q2">Teaches you how to craft a Vantus Rune: Ursoc.</a></span></td></tr></table>
        """;

    private const string Claw = """
        <table class="tooltip-table"><tr><td><b class="q6">Claw of N'Zoth</b><br /><span class="q i">Item Level 110</span><br />Unique (5)<br /></td></tr></table><table class="tooltip-table"><tr><td><!--sockets-->Classes: <span class="c5">Priest</span><br /><span class="q2">Use: Unlocks the Claw of N'Zoth appearance.</span><br /><span class="q">"It twitches."</span></td></tr></table>
        """;

    [Fact]
    public void Parse_KeepsTheItemLevelAndTheStats()
    {
        var tooltip = RaidItemTooltipParser.Parse(Gauntlets, 139225);

        Assert.NotNull(tooltip);
        Assert.Equal((139225, 850), (tooltip.ItemId, tooltip.ItemLevel));
        Assert.Equal(
            ["427 Armor", "+1532 Stamina", "+1021 Strength or Intellect", "+884 Haste"],
            tooltip.Stats
        );
        Assert.Equal("", tooltip.Description);
    }

    [Fact]
    public void Parse_KeepsWhoCanUseTheItemAndWhatItDoes()
    {
        var recipe = RaidItemTooltipParser.Parse(Recipe, 139635);
        var claw = RaidItemTooltipParser.Parse(Claw, 139569);

        Assert.NotNull(recipe);
        Assert.Equal(["Requires Inscription (800)"], recipe.Stats);
        Assert.Equal("Use: Teaches you how to craft a Vantus Rune: Ursoc.", recipe.Description);
        Assert.NotNull(claw);
        Assert.Equal(["Classes: Priest"], claw.Stats);
        Assert.Equal(
            "Use: Unlocks the Claw of N'Zoth appearance.\n\"It twitches.\"",
            claw.Description
        );
    }

    [Fact]
    public void Parse_ReadsNothingWithoutAnItemLevel()
    {
        Assert.Null(
            RaidItemTooltipParser.Parse("<table><tr><td>Item not found</td></tr></table>", 1)
        );
    }

    [Theory]
    [InlineData(
        "Equip: Your damaging spells have a chance for a swarm of carrion insects to engulf your target, dealing 0 Nature damage over 10 sec.",
        "Equip: Your damaging spells have a chance for a swarm of carrion insects to engulf your target, dealing Nature damage over 10 sec."
    )]
    [InlineData(
        "Use: Increases your maximum health by 0, and your Armor by 0. Lasts 30 sec.",
        "Use: Increases your maximum health, and your Armor. Lasts 30 sec."
    )]
    [InlineData(
        "Use: Deals 0 Shadow damage to enemies in the area each second. While you remain in this area, you gain 0 Leech.",
        "Use: Deals Shadow damage to enemies in the area each second. While you remain in this area, you gain Leech."
    )]
    [InlineData(
        "Equip: When you fall below 50% health a Shadow Reflection manifests, absorbing 0% of damage taken for 20 sec. Prevents up to 0 total damage. This may only occur once every 2 min.",
        "Equip: When you fall below 50% health a Shadow Reflection manifests, absorbing damage taken for 20 sec. This may only occur once every 2 min."
    )]
    [InlineData(
        "Equip: Generate extra appendages for 10 sec that attack nearby enemies for 0 Physical damage every ${10 sec1}.2 sec.",
        "Equip: Generate extra appendages for 10 sec that attack nearby enemies for Physical damage."
    )]
    [InlineData(
        "Use: Gain 10 charges. This may only occur once every 0.5.1 sec. When all are applied, each deals 0 Shadow damage.",
        "Use: Gain 10 charges. When all are applied, each deals Shadow damage."
    )]
    [InlineData(
        "Equip: Your spells deal up to 0 additional damage as Shadow. Every 20 sec2 sec Nightmare Corruption attempts to spread to a nearby enemy.",
        "Equip: Your spells deal additional damage as Shadow. Nightmare Corruption attempts to spread to a nearby enemy."
    )]
    [InlineData("Equip: Grants $192082s% increased movement speed.", "")]
    [InlineData(
        "Use: Grants 75 Artifact Power to your currently equipped Artifact.",
        "Use: Grants 75 Artifact Power to your currently equipped Artifact."
    )]
    public void CleanEffect_LeavesOutWrongAmountsAndTheSentencesThatStayWrong(
        string text,
        string expected
    )
    {
        Assert.Equal(expected, RaidItemTooltipParser.CleanEffect(text));
    }
}
