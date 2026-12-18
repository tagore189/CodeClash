param(
  [ValidateSet('Plan', 'Backup', 'Restore')][string]$Mode = 'Plan',
  [string]$ArchivePath,
  [string]$AgeRecipient,
  [string]$AgeIdentity,
  [string]$TargetDatabase = 'codeclash_restore_verification'
)
$ErrorActionPreference = 'Stop'
$workspace = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$mongoUri = $env:CODECLASH_SYNTHETIC_MONGO_URI
$match = [regex]::Match($mongoUri, '^mongodb://(127\.0\.0\.1|localhost):27018/([A-Za-z0-9_-]+)(\?.*)?$')
if (-not $match.Success) {
  throw 'This preparation script accepts only an isolated loopback MongoDB on port 27018. Set CODECLASH_SYNTHETIC_MONGO_URI for a synthetic database.'
}
$databaseName = $match.Groups[2].Value
if ($databaseName.StartsWith('ccodeclash_', [System.StringComparison]::Ordinal)) {
  $databaseName = $databaseName.Substring(1)
}
if ($TargetDatabase -notmatch '^codeclash_[A-Za-z0-9_-]{1,48}$') { throw 'TargetDatabase must be a new codeclash_* synthetic database name.' }
if ($databaseName -notmatch '^codeclash_(synthetic|test)[A-Za-z0-9_-]*$') { throw 'Source database name must be explicitly synthetic or test.' }
if (-not $ArchivePath) { throw 'ArchivePath must point outside the repository.' }
$archiveFullPath = [System.IO.Path]::GetFullPath($ArchivePath)
if ($archiveFullPath.StartsWith($workspace, [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Encrypted archives must be stored outside the Git workspace.' }
if ($Mode -eq 'Restore') {
  if (-not $AgeIdentity) { throw 'AgeIdentity is required to decrypt a backup.' }
  $identityFullPath = [System.IO.Path]::GetFullPath($AgeIdentity)
  if ($identityFullPath.StartsWith($workspace, [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Age identities must be stored outside the Git workspace.' }
}
if ($Mode -eq 'Plan') {
  [pscustomobject]@{ Mode = $Mode; Source = 'loopback:27018 synthetic database'; Target = $TargetDatabase; Archive = $archiveFullPath; Encryption = 'age'; Executed = $false } | ConvertTo-Json
  return
}
foreach ($tool in @('mongodump', 'mongorestore', 'age')) {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "Required tool is unavailable: $tool" }
}
if (-not $AgeRecipient -and $Mode -eq 'Backup') { throw 'AgeRecipient is required to encrypt a backup.' }
if (-not (Test-Path (Split-Path -Parent $archiveFullPath))) { throw 'Archive parent directory must already exist.' }

if ($Mode -eq 'Backup') {
  $tempDirectory = Join-Path ([System.IO.Path]::GetTempPath()) ("codeclash-backup-" + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tempDirectory | Out-Null
  $plainArchive = Join-Path $tempDirectory 'backup.archive.gz'
  Write-Output "Temporary plaintext archive: $plainArchive (removed before exit)"
  try {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
      $uriNoDb = 'mongodb://127.0.0.1:27018/?directConnection=true'
      & mongodump --uri=$uriNoDb --db=$databaseName --archive=$plainArchive --gzip
      $dumpExit = $LASTEXITCODE
      & age --recipient $AgeRecipient --output $archiveFullPath $plainArchive
      $ageExit = $LASTEXITCODE
    } finally {
      $ErrorActionPreference = $prevEap
    }
    if ($dumpExit -ne 0) { throw 'mongodump failed.' }
    if ($ageExit -ne 0) { Remove-Item -LiteralPath $archiveFullPath -Force -ErrorAction SilentlyContinue; throw 'age encryption failed.' }
    Get-FileHash -Algorithm SHA256 -LiteralPath $archiveFullPath | Select-Object Algorithm, Hash, Path | ConvertTo-Json
  } finally {
    Remove-Item -LiteralPath $tempDirectory -Recurse -Force
  }
  return
}

if ($Mode -eq 'Restore') {
  if (-not (Test-Path -LiteralPath $archiveFullPath)) { throw 'Encrypted archive does not exist.' }
  if ($TargetDatabase -eq $databaseName) { throw 'Restore target must be a separate database.' }
  if (-not (Get-Command mongosh -ErrorAction SilentlyContinue)) { throw 'Required tool is unavailable: mongosh' }
  $neutralUri = 'mongodb://127.0.0.1:27018/?directConnection=true'
  $targetExists = & mongosh --quiet $neutralUri --eval "db.getMongo().getDBNames().includes('$TargetDatabase')"
  if ($LASTEXITCODE -ne 0) { throw 'Unable to inspect the synthetic restore target.' }
  if (($targetExists | Out-String).Trim() -eq 'true') { throw 'Restore target already exists; choose a new synthetic database name.' }
  $tempDirectory = Join-Path ([System.IO.Path]::GetTempPath()) ("codeclash-restore-" + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tempDirectory | Out-Null
  Write-Output "Temporary decrypted archive: $tempDirectory (removed before exit)"
  $tempArchive = Join-Path $tempDirectory 'restore.archive.gz'
  $neutralUri = 'mongodb://127.0.0.1:27018/?directConnection=true'
  $restoreExit = 1
  try {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
      & age --decrypt --identity $identityFullPath --output $tempArchive $archiveFullPath
      $decExit = $LASTEXITCODE
      if ($decExit -eq 0) {
        & mongorestore --uri=$neutralUri --archive=$tempArchive --gzip --nsFrom="$databaseName.*" --nsTo="$TargetDatabase.*"
        $restoreExit = $LASTEXITCODE
      }
    } finally {
      $ErrorActionPreference = $prevEap
    }
    if ($decExit -ne 0) { throw 'age decryption failed.' }
    if ($restoreExit -ne 0) { throw 'mongorestore failed.' }
  } finally {
    Remove-Item -LiteralPath $tempDirectory -Recurse -Force
  }
}
