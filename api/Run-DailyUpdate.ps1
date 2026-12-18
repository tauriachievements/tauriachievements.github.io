<#
.SYNOPSIS
    Runs the full daily Tauri Achievements data update and publishes it to GitHub.

.DESCRIPTION
    Builds the solution once, then runs each job in order and stops at the first failure
    (MythicPlus, RaidLogGuilds, GuildAnalysis and ChristmasGiveaway only warn; a failed
    MythicPlus or ChristmasGiveaway is left out of the commit):
      MythicPlus       MythicPlusExporter       -> spa/src/mythic-plus-data (the /mythic-plus leaderboards)
      RaidLogs         RaidLogExporter          -> spa/src/raid-log-data (the /raid-logs pages)
      MythicPlusNames  MythicPlusGuildAndCharScan -> new guilds, guildless characters from M+ runs
      RaidLogNames     RaidLogGuildAndCharScan  -> new guilds, guildless characters from raid kills
      RealmFirst       RealmFirstAchievements   -> valid-realm-first-characters.txt
      Battlegrounds    BattlegroundCollector    -> battlegrounds, rated battlegrounds, rated arena matches, new guilds, guildless characters
      ArenaLadder      ArenaLadderExporter      -> the rated 2v2 and 3v3 arena ladders (the /arena page)
      GuildCharacters  GuildCharacterExporter   -> GuildCharacters.txt (retries and prunes dead guilds)
      Ladder           AchievementLadder        -> Players.csv and the rare exports
      MissingPlayers   MissingPlayerFinder      -> backfills skipped characters in rounds
      RaidLogGuilds    RaidLogExporter          -> spa/src/raid-log-data again, with the guilds of the new Players.csv
      GuildAnalysis    GuildAnalysisExporter    -> spa/src/guild-analysis (the guild pages, one scan per guild)
      ChristmasGiveaway ChristmasGiveawayExporter -> spa/src/christmas-giveaway.json (the /christmas-giveaway page)
      Publish          one "sync data" commit with every data file, then push

    Before publishing it compares the Players.csv row count with the last commit and refuses
    to publish a ladder that shrank by more than -MaxShrinkPercent.

    Retry queues and logs live in api/.work/, which git ignores, so there is nothing to
    discard afterwards.

.EXAMPLE
    .\Run-DailyUpdate.ps1
    .\Run-DailyUpdate.ps1 -From Ladder        # resume after a failed step
    .\Run-DailyUpdate.ps1 -NoPush             # commit locally, push yourself
#>
param(
    [ValidateSet('MythicPlus', 'RaidLogs', 'MythicPlusNames', 'RaidLogNames', 'RealmFirst', 'Battlegrounds', 'ArenaLadder', 'GuildCharacters', 'Ladder', 'MissingPlayers', 'RaidLogGuilds', 'GuildAnalysis', 'ChristmasGiveaway', 'Publish')]
    [string]$From = 'MythicPlus',

    [switch]$NoPush,

    [ValidateRange(0, 100)]
    [double]$MaxShrinkPercent = 2
)

$ErrorActionPreference = 'Stop'

$apiRoot = $PSScriptRoot
$repoRoot = Split-Path $apiRoot -Parent
$workDir = Join-Path $apiRoot '.work'
$logDir = Join-Path $workDir 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$logPath = Join-Path $logDir ('daily-update_{0:yyyy-MM-dd_HHmm}.log' -f (Get-Date))
$playersCsvRepoPath = 'spa/src/Players.csv'
$guildAnalysisRepoPath = 'spa/src/guild-analysis'

$guildAnalysisGuilds = @(
    @{ Realm = 'Evermoon'; Name = 'Competence Optional' },
    @{ Realm = 'Evermoon'; Name = 'Miracle' },
    @{ Realm = 'Tauri'; Name = 'Outlaws' },
    @{ Realm = 'Evermoon'; Name = 'Endless' },
    @{ Realm = 'Evermoon'; Name = 'Impaired' },
    @{ Realm = 'Evermoon'; Name = 'deeznuts' },
    @{ Realm = 'Evermoon'; Name = 'NFA' },
    @{ Realm = 'Evermoon'; Name = 'Vistustan' },
    @{ Realm = 'Evermoon'; Name = 'Skill Issue' },
    @{ Realm = 'Evermoon'; Name = 'Highly Regarded' },
    @{ Realm = 'Evermoon'; Name = 'Insidious' },
    @{ Realm = 'Evermoon'; Name = 'Final State' }
)

$steps = @(
    @{ Name = 'MythicPlus'; Project = 'MythicPlusExporter'; OnFailure = @{ LeaveOut = 'spa/src/mythic-plus-data'; RefreshWith = 'Run-MythicPlus.cmd' } },
    @{ Name = 'RaidLogs'; Project = 'RaidLogExporter' },
    @{ Name = 'MythicPlusNames'; Project = 'MythicPlusGuildAndCharScan' },
    @{ Name = 'RaidLogNames'; Project = 'RaidLogGuildAndCharScan' },
    @{ Name = 'RealmFirst'; Project = 'RealmFirstAchievements' },
    @{ Name = 'Battlegrounds'; Project = 'BattlegroundCollector' },
    @{ Name = 'ArenaLadder'; Project = 'ArenaLadderExporter' },
    @{ Name = 'GuildCharacters'; Project = 'GuildCharacterExporter' },
    @{ Name = 'Ladder'; Project = 'AchievementLadder' },
    @{ Name = 'MissingPlayers'; Project = 'MissingPlayerFinder' },
    @{ Name = 'RaidLogGuilds'; Project = 'RaidLogExporter'; OnFailure = @{ RefreshWith = 'Run-RaidLogs.cmd' } },
    @{ Name = 'GuildAnalysis'; Project = 'GuildAnalysisExporter'; Guilds = $guildAnalysisGuilds },
    @{ Name = 'ChristmasGiveaway'; Project = 'ChristmasGiveawayExporter'; OnFailure = @{ LeaveOut = 'spa/src/christmas-giveaway.json'; RefreshWith = 'Run-ChristmasGiveaway.cmd' } }
)

$publishPaths = @(
    'spa/src/lastUpdated.txt',
    'spa/src/Players.csv',
    'spa/src/RareAchievements.json',
    'spa/src/RareItems.json',
    'spa/src/RareItemFindings.json',
    'spa/src/RareMounts.json',
    'spa/src/battleground-collector-state.json',
    'spa/src/battlegrounds.json',
    'spa/src/rated-battlegrounds.json',
    'spa/src/arena-matches.json',
    'spa/src/arena-ladder-2v2.json',
    'spa/src/arena-ladder-3v3.json',
    'spa/src/mythic-plus-data',
    'spa/src/raid-log-data',
    'spa/src/christmas-giveaway.json',
    $guildAnalysisRepoPath,
    'api/AchievementLadder/Data/Guilds/tauri-guilds.txt',
    'api/AchievementLadder/Data/Guilds/evermoon-guilds.txt',
    'api/AchievementLadder/Data/Guilds/wod-guilds.txt',
    'api/AchievementLadder/Data/GuildCharacters/guildless-characters.txt',
    'api/AchievementLadder/Data/valid-realm-first-characters.txt'
)

function Write-Log([string]$Message, [string]$Color = 'Cyan') {
    $line = '[{0:yyyy-MM-dd HH:mm:ss}] {1}' -f (Get-Date), $Message
    Write-Host $line -ForegroundColor $Color
    Add-Content -Path $logPath -Value $line -Encoding UTF8
}

function Stop-Run([string]$Message) {
    Write-Log $Message 'Red'
    Write-Log "Log: $logPath" 'Red'
    exit 1
}

function Invoke-Git {
    & git -C $repoRoot @args
    if ($LASTEXITCODE -ne 0) {
        Stop-Run "git $($args -join ' ') failed with exit code $LASTEXITCODE."
    }
}

function Get-LineCount([string]$Path) {
    if (-not (Test-Path $Path)) { return 0 }
    $count = 0
    $reader = [System.IO.StreamReader]::new($Path)
    try {
        while ($null -ne $reader.ReadLine()) { $count++ }
    }
    finally {
        $reader.Dispose()
    }
    return $count
}

function Disable-ConsoleQuickEdit {
    try {
        Add-Type -Namespace DailyUpdate -Name ConsoleMode -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern IntPtr GetStdHandle(int nStdHandle);
[DllImport("kernel32.dll")] public static extern bool GetConsoleMode(IntPtr hConsoleHandle, out uint lpMode);
[DllImport("kernel32.dll")] public static extern bool SetConsoleMode(IntPtr hConsoleHandle, uint dwMode);
'@
        $enableQuickEditMode = 0x40
        $enableExtendedFlags = 0x80
        $inputHandle = [DailyUpdate.ConsoleMode]::GetStdHandle(-10)
        [uint32]$mode = 0
        if ([DailyUpdate.ConsoleMode]::GetConsoleMode($inputHandle, [ref]$mode)) {
            $newMode = [uint32](($mode -bor $enableExtendedFlags) - ($mode -band $enableQuickEditMode))
            [void][DailyUpdate.ConsoleMode]::SetConsoleMode($inputHandle, $newMode)
        }
    }
    catch {
    }
}

function Format-Duration([TimeSpan]$Duration) {
    '{0}h {1:00}m {2:00}s' -f [int][Math]::Floor($Duration.TotalHours), $Duration.Minutes, $Duration.Seconds
}

Disable-ConsoleQuickEdit
$runStopwatch = [System.Diagnostics.Stopwatch]::StartNew()
Write-Log "Daily update started (from step: $From). Log: $logPath"

$branch = (& git -C $repoRoot rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne 'main') {
    Stop-Run "Current branch is '$branch'. Switch to main before running the daily update."
}

if (-not $NoPush) {
    Invoke-Git fetch --quiet origin main
    $behind = [int](& git -C $repoRoot rev-list --count HEAD..origin/main)
    if ($behind -gt 0) {
        Stop-Run "main is $behind commit(s) behind origin/main; the push would be rejected. Run 'git pull' first."
    }
}

$baselineTempPath = Join-Path $workDir 'Players.baseline.csv'
cmd /c "git -C `"$repoRoot`" show HEAD:$playersCsvRepoPath > `"$baselineTempPath`" 2>nul"
$baselineRows = if ($LASTEXITCODE -eq 0) { Get-LineCount $baselineTempPath } else { 0 }
Remove-Item $baselineTempPath -Force -ErrorAction SilentlyContinue
Write-Log "Players.csv rows in last commit: $baselineRows"

$stepNames = @($steps | ForEach-Object { $_.Name }) + 'Publish'
$startIndex = 0
while ($stepNames[$startIndex] -ne $From) { $startIndex++ }

if ($startIndex -lt $steps.Count) {
    Write-Log 'Building solution (Release)...'
    & dotnet build (Join-Path $apiRoot 'AchievementLadder.sln') -c Release --nologo -v quiet
    if ($LASTEXITCODE -ne 0) {
        Stop-Run 'Build failed.'
    }
}

$skippedSteps = @()
for ($i = $startIndex; $i -lt $steps.Count; $i++) {
    $step = $steps[$i]
    Write-Log "=== [$($i + 1)/$($steps.Count)] $($step.Name): $($step.Project) ==="
    $stepStopwatch = [System.Diagnostics.Stopwatch]::StartNew()

    if ($step.Guilds) {
        $outputDirectory = Join-Path $repoRoot $guildAnalysisRepoPath
        $failedGuilds = @()
        foreach ($guild in $step.Guilds) {
            $guildLabel = "$($guild.Realm) - $($guild.Name)"
            Write-Log "Scanning $guildLabel"
            & dotnet run --project (Join-Path $apiRoot $step.Project) -c Release --no-build -- $guild.Realm $guild.Name --output-directory $outputDirectory
            $exitCode = $LASTEXITCODE
            if ($exitCode -ne 0) {
                $failedGuilds += $guildLabel
                Write-Log "$guildLabel failed with exit code $exitCode; its page keeps the last scan." 'Yellow'
            }
        }

        $elapsed = Format-Duration $stepStopwatch.Elapsed
        if ($failedGuilds.Count -gt 0) {
            Write-Log ("$($step.Name) finished in $elapsed with $($failedGuilds.Count) of $($step.Guilds.Count) guild(s) failed: " +
                "$($failedGuilds -join ', '). Publishing the rest; rescan with: .\Run-DailyUpdate.ps1 -From $($step.Name)") 'Yellow'
        }
        else {
            Write-Log "$($step.Name) finished in $elapsed." 'Green'
        }
        continue
    }

    & dotnet run --project (Join-Path $apiRoot $step.Project) -c Release --no-build
    $exitCode = $LASTEXITCODE

    $elapsed = Format-Duration $stepStopwatch.Elapsed
    if ($exitCode -ne 0 -and $step.OnFailure) {
        $skippedSteps += $step
        if ($step.OnFailure.LeaveOut) {
            Write-Log ("$($step.Name) failed with exit code $exitCode after $elapsed. Leaving $($step.OnFailure.LeaveOut) out of " +
                'the commit, so the site keeps its last export, and going on with the next step.') 'Yellow'
        }
        else {
            Write-Log ("$($step.Name) failed with exit code $exitCode after $elapsed. Its files stay as they were before it ran, " +
                'and going on with the next step.') 'Yellow'
        }
        continue
    }
    if ($exitCode -ne 0) {
        Stop-Run "$($step.Name) failed with exit code $exitCode after $elapsed. Fix the problem, then resume with: .\Run-DailyUpdate.ps1 -From $($step.Name)"
    }
    Write-Log "$($step.Name) finished in $elapsed." 'Green'
}

$currentRows = Get-LineCount (Join-Path $repoRoot $playersCsvRepoPath)
Write-Log "Players.csv rows now: $currentRows (last commit: $baselineRows)"

if ($baselineRows -gt 0) {
    $minimumRows = [int][Math]::Floor($baselineRows * (1 - $MaxShrinkPercent / 100))
    if ($currentRows -lt $minimumRows) {
        Stop-Run ("Players.csv shrank from $baselineRows to $currentRows rows (more than $MaxShrinkPercent%). " +
            'Not publishing: the API was probably unstable. Rerun the scan, or if the drop is real publish anyway with: ' +
            '.\Run-DailyUpdate.ps1 -From Publish -MaxShrinkPercent 100')
    }
}

$missingGuilds = Get-LineCount (Join-Path $workDir 'MissingGuildsToScan.txt')
$missingPlayers = Get-LineCount (Join-Path $workDir 'MissingPlayersToScan.txt')
Write-Log "Left for next run: $missingGuilds guild(s), $missingPlayers character(s) (in api/.work)."

$leftOutPaths = @($skippedSteps | ForEach-Object { $_.OnFailure.LeaveOut } | Where-Object { $_ })
$existingPublishPaths = @($publishPaths | Where-Object { $leftOutPaths -notcontains $_ -and (Test-Path (Join-Path $repoRoot $_)) })
Invoke-Git add -- @existingPublishPaths

& git -C $repoRoot diff --cached --quiet -- @existingPublishPaths
if ($LASTEXITCODE -eq 0) {
    Write-Log 'No data changes to publish.' 'Yellow'
}
else {
    Invoke-Git commit --quiet --only -m 'sync data' -- @existingPublishPaths
    Write-Log "Committed 'sync data'." 'Green'

    if ($NoPush) {
        Write-Log 'Skipping push (-NoPush). Run "git push origin main" when ready.' 'Yellow'
    }
    else {
        Invoke-Git push --quiet origin main
        Write-Log 'Pushed to origin/main; GitHub Pages is building.' 'Green'
    }
}

foreach ($step in $skippedSteps) {
    if ($step.OnFailure.LeaveOut) {
        Write-Log "$($step.Name) failed, so its data wasn't published. Refresh it on its own with: $($step.OnFailure.RefreshWith)" 'Yellow'
    }
    else {
        Write-Log "$($step.Name) failed, so its files went out as they were before it ran. Refresh them with: $($step.OnFailure.RefreshWith)" 'Yellow'
    }
}

Write-Log "Daily update finished in $(Format-Duration $runStopwatch.Elapsed)." 'Green'
