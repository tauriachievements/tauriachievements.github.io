using System.Text.Encodings.Web;
using System.Text.Json;
using Tauri.Core.Helpers;
using Tauri.Core.Infrastructure;
using Tauri.Core.Shared;

namespace BattlegroundCollector;

public sealed class ArenaMatchArchive
{
    public const int FormatVersion = 1;
    public const string FileName = "arena-matches.json";

    private const int Rated2v2 = 2;
    private const int Rated3v3 = 3;
    private const int NoWinner = 2;

    private static readonly JsonWriterOptions WriterOptions = new()
    {
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    private readonly string _seasonStart;
    private readonly List<ArenaMap> _maps;
    private readonly List<ArenaPlayer> _players;
    private readonly List<ArenaMatch> _matches;
    private readonly Dictionary<(string Realm, int Guid), int> _playerIndexes;
    private readonly Dictionary<int, int> _playerLastMatchIds;
    private readonly HashSet<int> _mapIds;
    private readonly HashSet<int> _matchIds;

    private ArenaMatchArchive(
        string seasonStart,
        int lastMatchId,
        List<ArenaMap> maps,
        List<ArenaPlayer> players,
        List<ArenaMatch> matches
    )
    {
        _seasonStart = seasonStart;
        LastMatchId = lastMatchId;
        _maps = maps;
        _players = players;
        _matches = matches;
        _playerIndexes = players
            .Select((player, index) => (player, index))
            .ToDictionary(entry => (entry.player.Realm, entry.player.Guid), entry => entry.index);
        _playerLastMatchIds = [];
        foreach (var match in matches)
        {
            foreach (var member in match.Members)
            {
                _playerLastMatchIds[member.Player] = Math.Max(
                    _playerLastMatchIds.GetValueOrDefault(member.Player),
                    match.MatchId
                );
            }
        }
        _mapIds = maps.Select(map => map.MapId).ToHashSet();
        _matchIds = matches.Select(match => match.MatchId).ToHashSet();
    }

    public int LastMatchId { get; private set; }

    public int MatchCount => _matches.Count;

    public int NewMatchCount { get; private set; }

    public static ArenaMatchArchive Empty() => new(ArenaSeason.StartText, 0, [], [], []);

    public static async Task<ArenaMatchArchive> LoadAsync(
        string path,
        CancellationToken cancellationToken,
        TextWriter? output = null
    )
    {
        if (!File.Exists(path))
        {
            return Empty();
        }

        await using var stream = File.OpenRead(path);
        using var document = await JsonDocument.ParseAsync(
            stream,
            cancellationToken: cancellationToken
        );
        var root = document.RootElement;
        var version = root.TryGetProperty("version", out var versionElement)
            ? versionElement.GetInt32()
            : 0;
        if (version != FormatVersion)
        {
            throw new InvalidDataException(
                $"{path} has format version {version}; this collector reads version {FormatVersion}. Update the collector, or move the file aside to start a new archive."
            );
        }

        var seasonStart = root.GetProperty("seasonStart").GetString();
        if (seasonStart != ArenaSeason.StartText)
        {
            (output ?? Console.Out).WriteLine(
                $"{path} holds the season that started {seasonStart}; starting a new archive for {ArenaSeason.StartText}."
            );
            return Empty();
        }

        return new ArenaMatchArchive(
            ArenaSeason.StartText,
            root.GetProperty("lastMatchId").GetInt32(),
            root.GetProperty("maps").EnumerateArray().Select(ReadMap).ToList(),
            root.GetProperty("players").EnumerateArray().Select(ReadPlayer).ToList(),
            root.GetProperty("matches").EnumerateArray().Select(ReadMatch).ToList()
        );
    }

    public void MarkRead(int matchId) => LastMatchId = Math.Max(LastMatchId, matchId);

    public bool Add(JsonElement response)
    {
        var teamSize = BattlegroundCollectorService.ReadInt(response, "bgtype");
        var matchId = BattlegroundCollectorService.ReadInt(response, "matchid");
        var startUnix = BattlegroundCollectorService.ReadLong(response, "starttime");
        if (
            teamSize is not (Rated2v2 or Rated3v3)
            || !BattlegroundCollectorService.ReadBoolean(response, "isranked")
            || matchId <= 0
            || startUnix < ArenaSeason.Start.ToUnixTimeSeconds()
            || _matchIds.Contains(matchId)
            || !response.TryGetProperty("members", out var membersElement)
            || membersElement.ValueKind != JsonValueKind.Array
        )
        {
            return false;
        }

        var mapId = BattlegroundCollectorService.ReadInt(response, "mapid");
        if (_mapIds.Add(mapId))
        {
            _maps.Add(
                new ArenaMap(mapId, BattlegroundCollectorService.ReadString(response, "mapname"))
            );
        }

        var members = new List<ArenaMember>();
        foreach (var member in membersElement.EnumerateArray())
        {
            if (
                member.ValueKind == JsonValueKind.Object
                && BattlegroundCollectorService.ReadInt(member, "guid") > 0
            )
            {
                members.Add(ReadMember(member, matchId));
            }
        }

        _matches.Add(
            new ArenaMatch(
                matchId,
                teamSize,
                startUnix,
                BattlegroundCollectorService.ReadLong(response, "length"),
                mapId,
                WinningSide(BattlegroundCollectorService.ReadInt(response, "winner")),
                members
            )
        );
        _matchIds.Add(matchId);
        NewMatchCount++;
        return true;
    }

    public Task WriteAsync(string path, CancellationToken cancellationToken) =>
        AtomicFile.WriteAsync(path, WriteArchiveAsync, cancellationToken);

    private static int WinningSide(int winner) => winner is 0 or 1 ? 1 - winner : -1;

    private ArenaMember ReadMember(JsonElement member, int matchId)
    {
        var guid = BattlegroundCollectorService.ReadInt(member, "guid");
        var apiRealm = BattlegroundCollectorService.ReadString(member, "realmName");
        var realm = CharacterHelpers.TryResolveRealm(apiRealm, out _, out var displayRealm)
            ? displayRealm
            : apiRealm;
        var character =
            member.TryGetProperty("character-minimal-data", out var minimal)
            && minimal.ValueKind == JsonValueKind.Object
                ? minimal
                : default;
        var name =
            character.ValueKind == JsonValueKind.Object
                ? BattlegroundCollectorService.ReadString(character, "charname")
                : string.Empty;
        var player = PlayerIndex(realm, guid, name, character, matchId);

        return new ArenaMember(
            player,
            BattlegroundCollectorService.ReadInt(member, "side"),
            BattlegroundCollectorService.ReadInt(member, "specid"),
            BattlegroundCollectorService.ReadInt(member, "personal_rating"),
            BattlegroundCollectorService.ReadInt(member, "personal_rating_change"),
            BattlegroundCollectorService.ReadInt(member, "mmr_rating"),
            BattlegroundCollectorService.ReadInt(member, "mmr_rating_change"),
            BattlegroundCollectorService.ReadLong(member, "damage_done"),
            BattlegroundCollectorService.ReadLong(member, "healing_done"),
            BattlegroundCollectorService.ReadLong(member, "damage_taken"),
            BattlegroundCollectorService.ReadLong(member, "healing_taken"),
            BattlegroundCollectorService.ReadInt(member, "killing_blows"),
            BattlegroundCollectorService.ReadInt(member, "deaths")
        );
    }

    private int PlayerIndex(string realm, int guid, string name, JsonElement character, int matchId)
    {
        var named = name.Length > 0;
        var player = named
            ? new ArenaPlayer(
                guid,
                realm,
                name,
                BattlegroundCollectorService.ReadInt(character, "class"),
                BattlegroundCollectorService.ReadInt(character, "race"),
                BattlegroundCollectorService.ReadInt(character, "gender"),
                BattlegroundCollectorService.ReadInt(character, "faction"),
                BattlegroundCollectorService.ReadString(character, "guildname")
            )
            : new ArenaPlayer(guid, realm, string.Empty, 0, 0, 0, 0, string.Empty);

        if (!_playerIndexes.TryGetValue((realm, guid), out var index))
        {
            index = _players.Count;
            _players.Add(player);
            _playerIndexes[(realm, guid)] = index;
        }
        else if (
            named
            && (
                _players[index].Name.Length == 0
                || matchId > _playerLastMatchIds.GetValueOrDefault(index)
            )
        )
        {
            _players[index] = player;
        }

        _playerLastMatchIds[index] = Math.Max(
            _playerLastMatchIds.GetValueOrDefault(index),
            matchId
        );
        return index;
    }

    private async Task WriteArchiveAsync(Stream stream, CancellationToken cancellationToken)
    {
        await using var writer = new Utf8JsonWriter(stream, WriterOptions);
        var line = new JsonLineWriter(WriterOptions);

        writer.WriteStartObject();
        writer.WriteNumber("version", FormatVersion);
        writer.WriteString("seasonStart", _seasonStart);
        writer.WriteNumber("lastMatchId", LastMatchId);

        writer.WriteStartArray("maps");
        foreach (var map in _maps)
        {
            line.WriteTo(writer, item => WriteMap(item, map));
        }
        writer.WriteEndArray();

        writer.WriteStartArray("players");
        foreach (var player in _players)
        {
            line.WriteTo(writer, item => WritePlayer(item, player));
            await JsonLineWriter.FlushIfLargeAsync(writer, cancellationToken);
        }
        writer.WriteEndArray();

        writer.WriteStartArray("matches");
        foreach (var match in _matches.OrderBy(match => match.MatchId))
        {
            line.WriteTo(writer, item => WriteMatch(item, match));
            await JsonLineWriter.FlushIfLargeAsync(writer, cancellationToken);
        }
        writer.WriteEndArray();

        writer.WriteEndObject();
        await writer.FlushAsync(cancellationToken);
    }

    private static void WriteMap(Utf8JsonWriter item, ArenaMap map)
    {
        item.WriteStartArray();
        item.WriteNumberValue(map.MapId);
        item.WriteStringValue(map.Name);
        item.WriteEndArray();
    }

    private static void WritePlayer(Utf8JsonWriter item, ArenaPlayer player)
    {
        item.WriteStartArray();
        item.WriteNumberValue(player.Guid);
        item.WriteStringValue(player.Realm);
        item.WriteStringValue(player.Name);
        item.WriteNumberValue(player.Class);
        item.WriteNumberValue(player.Race);
        item.WriteNumberValue(player.Gender);
        item.WriteNumberValue(player.Faction);
        item.WriteStringValue(player.Guild);
        item.WriteEndArray();
    }

    private static void WriteMatch(Utf8JsonWriter item, ArenaMatch match)
    {
        item.WriteStartArray();
        item.WriteNumberValue(match.MatchId);
        item.WriteNumberValue(match.TeamSize);
        item.WriteNumberValue(match.StartUnix);
        item.WriteNumberValue(match.LengthMs);
        item.WriteNumberValue(match.MapId);
        item.WriteNumberValue(match.WinningSide);
        item.WriteStartArray();
        foreach (var member in match.Members)
        {
            item.WriteStartArray();
            item.WriteNumberValue(member.Player);
            item.WriteNumberValue(member.Side);
            item.WriteNumberValue(member.Spec);
            item.WriteNumberValue(member.Rating);
            item.WriteNumberValue(member.RatingChange);
            item.WriteNumberValue(member.Mmr);
            item.WriteNumberValue(member.MmrChange);
            item.WriteNumberValue(member.Damage);
            item.WriteNumberValue(member.Healing);
            item.WriteNumberValue(member.DamageTaken);
            item.WriteNumberValue(member.HealingTaken);
            item.WriteNumberValue(member.KillingBlows);
            item.WriteNumberValue(member.Deaths);
            item.WriteEndArray();
        }
        item.WriteEndArray();
        item.WriteEndArray();
    }

    private static ArenaMap ReadMap(JsonElement map) =>
        new(map[0].GetInt32(), map[1].GetString() ?? string.Empty);

    private static ArenaPlayer ReadPlayer(JsonElement player) =>
        new(
            player[0].GetInt32(),
            player[1].GetString() ?? string.Empty,
            player[2].GetString() ?? string.Empty,
            player[3].GetInt32(),
            player[4].GetInt32(),
            player[5].GetInt32(),
            player[6].GetInt32(),
            player[7].GetString() ?? string.Empty
        );

    private static ArenaMatch ReadMatch(JsonElement match) =>
        new(
            match[0].GetInt32(),
            match[1].GetInt32(),
            match[2].GetInt64(),
            match[3].GetInt64(),
            match[4].GetInt32(),
            match[5].GetInt32(),
            match[6]
                .EnumerateArray()
                .Select(member => new ArenaMember(
                    member[0].GetInt32(),
                    member[1].GetInt32(),
                    member[2].GetInt32(),
                    member[3].GetInt32(),
                    member[4].GetInt32(),
                    member[5].GetInt32(),
                    member[6].GetInt32(),
                    member[7].GetInt64(),
                    member[8].GetInt64(),
                    member[9].GetInt64(),
                    member[10].GetInt64(),
                    member[11].GetInt32(),
                    member[12].GetInt32()
                ))
                .ToList()
        );

    private sealed record ArenaMap(int MapId, string Name);

    private sealed record ArenaPlayer(
        int Guid,
        string Realm,
        string Name,
        int Class,
        int Race,
        int Gender,
        int Faction,
        string Guild
    );

    private sealed record ArenaMatch(
        int MatchId,
        int TeamSize,
        long StartUnix,
        long LengthMs,
        int MapId,
        int WinningSide,
        IReadOnlyList<ArenaMember> Members
    );

    private sealed record ArenaMember(
        int Player,
        int Side,
        int Spec,
        int Rating,
        int RatingChange,
        int Mmr,
        int MmrChange,
        long Damage,
        long Healing,
        long DamageTaken,
        long HealingTaken,
        int KillingBlows,
        int Deaths
    );
}
