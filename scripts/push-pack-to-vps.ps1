param(
    [Parameter(Mandatory=$true)]
    [string[]]$Files
)

$ErrorActionPreference = "Stop"
$SshKey = "$HOME\.ssh\vpn_vps"
$RemoteHost = "root@156.67.101.91"
$RemoteDir = "/opt/lektio/data/curated-courses"

Write-Host "Ensuring remote directory $RemoteDir exists..."
ssh -i $SshKey -o BatchMode=yes -o ConnectTimeout=10 $RemoteHost "mkdir -p $RemoteDir"

foreach ($f in $Files) {
    if (-not (Test-Path $f)) {
        Write-Warning "Skipping missing file: $f"
        continue
    }
    $name = Split-Path $f -Leaf
    Write-Host "Uploading $name -> ${RemoteHost}:${RemoteDir}/"
    scp -i $SshKey -o BatchMode=yes -o ConnectTimeout=15 $f "${RemoteHost}:${RemoteDir}/$name"
}

Write-Host "Triggering hot cache refresh on lektio.top..."
ssh -i $SshKey -o BatchMode=yes -o ConnectTimeout=10 $RemoteHost "curl -s 'http://127.0.0.1:3000/api/catalog/curated-packs?refresh=1&summary=1' | head -c 260; echo ''"
Write-Host "Done! Hot-loaded without rebuild or restart."
