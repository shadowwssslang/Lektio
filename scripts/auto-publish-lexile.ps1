# Auto-build, commit, and deploy daily Lexile graded reader updates
# Safe: only stages src/lib/lexileGradedCoursesEn.ts and src/lib/gradedCourses.ts

$ErrorActionPreference = "Continue"
$RepoDir = "C:\Users\Lenovo\Documents\Lektio_Code"
$LogFile = Join-Path $RepoDir "scripts\auto-publish-lexile.log"
$TargetFiles = @("src/lib/lexileGradedCoursesEn.ts", "src/lib/gradedCourses.ts")

function Write-Log {
    param([string]$Message)
    $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    "[$ts] $Message" | Out-File -FilePath $LogFile -Append -Encoding utf8
}

Set-Location $RepoDir
Write-Log "=== Auto-publish check started ==="

# 1. Verify active branch is feat/clean-v4
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne "feat/clean-v4") {
    Write-Log "Skipped: current branch is '$branch' (expected 'feat/clean-v4')."
    exit 0
}

# 2. Check if target Lexile files changed
$status = git status --porcelain -- $TargetFiles
if ([string]::IsNullOrWhiteSpace(($status -join ""))) {
    Write-Log "No changes in Lexile graded reader files. Skipping."
    exit 0
}

Write-Log "Detected changes:`n$($status -join "`n")"

# 3. Verify production build before committing
Write-Log "Running npm.cmd run build..."
$buildOutput = & npm.cmd run build 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Log "ERROR: Build failed (exit $LASTEXITCODE). Aborting commit."
    ($buildOutput | Select-Object -Last 30) | Out-File -FilePath $LogFile -Append -Encoding utf8
    exit 1
}
Write-Log "Build succeeded."

# 4. Stage only Lexile files and commit
git add -- $TargetFiles
git diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
    Write-Log "Nothing staged after git add. Skipping."
    exit 0
}

$dateStr = Get-Date -Format "yyyy-MM-dd"
git commit -m "content: daily Lexile graded readers update ($dateStr)"
if ($LASTEXITCODE -ne 0) {
    Write-Log "ERROR: git commit failed."
    exit 1
}

# 5. Push feat/clean-v4
git push origin feat/clean-v4
if ($LASTEXITCODE -ne 0) {
    Write-Log "ERROR: git push origin feat/clean-v4 failed."
    exit 1
}
Write-Log "Pushed feat/clean-v4."

# 6. Merge cleanly into main and push for Vercel production
git fetch origin
git checkout main
if ($LASTEXITCODE -ne 0) {
    Write-Log "ERROR: git checkout main failed. Staying on current branch."
    git checkout feat/clean-v4 | Out-Null
    exit 1
}

git pull origin main
git merge feat/clean-v4 --no-edit
if ($LASTEXITCODE -ne 0) {
    Write-Log "ERROR: git merge feat/clean-v4 failed. Aborting merge and returning to feat/clean-v4."
    git merge --abort | Out-Null
    git checkout feat/clean-v4 | Out-Null
    exit 1
}

git push origin main
if ($LASTEXITCODE -ne 0) {
    Write-Log "ERROR: git push origin main failed."
    git checkout feat/clean-v4 | Out-Null
    exit 1
}

git checkout feat/clean-v4
Write-Log "SUCCESS: Merged and pushed to main. Returned to feat/clean-v4."
exit 0
