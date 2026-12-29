@echo off
setlocal

for %%r in ("%~dp0..") do set "REPO_ROOT=%%~fr"
set "PUSH_REF=main"
set "MYTHIC_PLUS_DIR=spa/src/mythic-plus-data"
set "RAID_LOGS_DIR=spa/src/raid-log-data"
set "ARENA_FILES=spa/src/arena-ladder-2v2.json spa/src/arena-ladder-3v3.json spa/src/arena-matches.json spa/src/battlegrounds.json spa/src/battleground-collector-state.json spa/src/rated-battlegrounds.json api/AchievementLadder/Data/Guilds/tauri-guilds.txt api/AchievementLadder/Data/Guilds/evermoon-guilds.txt api/AchievementLadder/Data/Guilds/wod-guilds.txt api/AchievementLadder/Data/GuildCharacters/guildless-characters.txt"
set "ARENA_MATCH_FILES=spa/src/arena-matches.json spa/src/battlegrounds.json spa/src/battleground-collector-state.json spa/src/rated-battlegrounds.json api/AchievementLadder/Data/Guilds/tauri-guilds.txt api/AchievementLadder/Data/Guilds/evermoon-guilds.txt api/AchievementLadder/Data/Guilds/wod-guilds.txt api/AchievementLadder/Data/GuildCharacters/guildless-characters.txt"

if "%~1"=="--in-worktree" (
    set "PUSH_REF=HEAD:main"
    goto :Export
)

git -C "%REPO_ROOT%" fetch --quiet origin main
if errorlevel 1 (
    echo.
    echo git fetch failed.
    pause
    exit /b 1
)

for /f "delims=" %%b in ('git -C "%REPO_ROOT%" rev-parse --abbrev-ref HEAD') do set "BRANCH=%%b"
if /i "%BRANCH%"=="main" goto :OnMain

for /f "delims=" %%g in ('git -C "%REPO_ROOT%" rev-parse --path-format^=absolute --git-common-dir') do for %%r in ("%%g\..") do set "MAIN_FOLDER=%%~fr"
set "WORKTREE=%MAIN_FOLDER%-quick-update"
set "SETTINGS=api\AchievementLadder\appsettings.json"
echo Current branch is "%BRANCH%", so the update runs from origin/main in "%WORKTREE%".
(
    if exist "%WORKTREE%\.git" (
        git -C "%WORKTREE%" checkout --quiet --force --detach origin/main && git -C "%WORKTREE%" clean --quiet --force -d
    ) else (
        git -C "%REPO_ROOT%" worktree add --quiet --force --detach "%WORKTREE%" origin/main
    )
    if errorlevel 1 goto :WorktreeFailed
    if exist "%MAIN_FOLDER%\%SETTINGS%" copy /y "%MAIN_FOLDER%\%SETTINGS%" "%WORKTREE%\%SETTINGS%" >nul
    "%WORKTREE%\api\Run-QuickUpdate.cmd" --in-worktree
)

:WorktreeFailed
echo.
echo Could not set up the worktree "%WORKTREE%". Delete that folder and the next run makes a new one.
pause
exit /b 1

:OnMain
for /f %%n in ('git -C "%REPO_ROOT%" rev-list --count HEAD..origin/main') do set "BEHIND=%%n"
if "%BEHIND%"=="0" goto :Export

echo main is %BEHIND% commit(s) behind origin/main, so the push would be rejected.
set "CHOICE="
set /p "CHOICE=Type 1 and press Enter to pull and continue, or just press Enter to stop: "
if not "%CHOICE%"=="1" exit /b 1
(
    git -C "%REPO_ROOT%" pull --quiet --ff-only origin main
    if errorlevel 1 (
        echo.
        echo git pull failed.
        pause
        exit /b 1
    )
    "%~f0" %*
)

:Export
set "MYTHIC_PLUS_FAILED="
set "MYTHIC_PLUS_CHANGED="
set "RAID_LOGS_FAILED="
set "RAID_LOGS_CHANGED="
set "ARENA_MATCHES_FAILED="
set "ARENA_FAILED="
set "ARENA_CHANGED="
set "ARENA_PATHS="

dotnet run --project "%~dp0QuickUpdate" -c Release
set "FAILED=%ERRORLEVEL%"
if %FAILED% LSS 0 set "FAILED=1"
if %FAILED% GTR 14 set "FAILED=1"
if "%FAILED%"=="1" (
    echo.
    echo QuickUpdate stopped before it finished, so nothing was committed. Its error is further up.
    pause
    exit /b 1
)
set /a "MYTHIC_PLUS_BIT=FAILED & 2, RAID_LOGS_BIT=FAILED & 4, ARENA_BIT=FAILED & 8"
if not "%MYTHIC_PLUS_BIT%"=="0" set "MYTHIC_PLUS_FAILED=1"
if not "%RAID_LOGS_BIT%"=="0" set "RAID_LOGS_FAILED=1"
if not "%ARENA_BIT%"=="0" set "ARENA_FAILED=1"

if defined MYTHIC_PLUS_FAILED goto :StageRaidLogs
git -C "%REPO_ROOT%" add -- %MYTHIC_PLUS_DIR%
git -C "%REPO_ROOT%" diff --cached --quiet -- %MYTHIC_PLUS_DIR%
if errorlevel 1 set "MYTHIC_PLUS_CHANGED=1"

:StageRaidLogs
if defined RAID_LOGS_FAILED goto :StageArena
git -C "%REPO_ROOT%" add -- %RAID_LOGS_DIR%
git -C "%REPO_ROOT%" diff --cached --quiet -- %RAID_LOGS_DIR%
if errorlevel 1 set "RAID_LOGS_CHANGED=1"

:StageArena
if defined ARENA_FAILED goto :Commit
git -C "%REPO_ROOT%" add -- %ARENA_FILES%
git -C "%REPO_ROOT%" diff --cached --quiet -- %ARENA_FILES%
if errorlevel 1 (
    set "ARENA_CHANGED=1"
    set "ARENA_PATHS=%ARENA_PATHS% %ARENA_FILES%"
)

:Commit
set "PATHS="
set "DATASETS="
set "LAST_DATASET="
if defined MYTHIC_PLUS_CHANGED call :AddDataset "mythic plus" "%MYTHIC_PLUS_DIR%"
if defined RAID_LOGS_CHANGED call :AddDataset "raid logs" "%RAID_LOGS_DIR%"
if defined ARENA_CHANGED call :AddDataset "arena" "%ARENA_PATHS%"

set "MESSAGE="
if defined LAST_DATASET set "MESSAGE=sync %LAST_DATASET% data"
if defined DATASETS set "MESSAGE=sync %DATASETS% and %LAST_DATASET% data"

echo.
if not defined MESSAGE (
    echo No Mythic+, raid log or arena changes to commit.
    goto :Finish
)

git -C "%REPO_ROOT%" commit --quiet --only -m "%MESSAGE%" -- %PATHS%
if errorlevel 1 (
    echo git commit failed.
    pause
    exit /b 1
)

git -C "%REPO_ROOT%" push --quiet origin %PUSH_REF%
if errorlevel 1 (
    echo Committed "%MESSAGE%", but the push failed. Run "git push origin %PUSH_REF%" in "%REPO_ROOT%" to retry.
    pause
    exit /b 1
)

echo Committed and pushed "%MESSAGE%"; GitHub Pages is building.
if "%PUSH_REF%"=="main" goto :Finish
git -C "%REPO_ROOT%" fetch --quiet . HEAD:main 2>nul
if errorlevel 1 echo Your local main did not follow origin/main. Pull it before the next run on main.

:Finish
if defined MYTHIC_PLUS_FAILED echo The Mythic+ export failed, so its data was left out. Its error is further up.
if defined RAID_LOGS_FAILED echo The raid log export failed, so its data was left out. Its error is further up.
if defined ARENA_FAILED echo The arena export failed, so its data was left out. Its error is further up.
pause
if defined MYTHIC_PLUS_FAILED exit /b 1
if defined RAID_LOGS_FAILED exit /b 1
if defined ARENA_MATCHES_FAILED exit /b 1
if defined ARENA_FAILED exit /b 1
exit /b 0

:AddDataset
if defined LAST_DATASET (
    if defined DATASETS (
        set "DATASETS=%DATASETS%, %LAST_DATASET%"
    ) else (
        set "DATASETS=%LAST_DATASET%"
    )
)
set "LAST_DATASET=%~1"
set "PATHS=%PATHS% %~2"
exit /b 0
