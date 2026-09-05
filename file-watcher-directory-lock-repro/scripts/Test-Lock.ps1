$directory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\repro-workspace\a\b'))
$renamedDirectory = "$directory-renamed"

try {
    Rename-Item -LiteralPath $directory -NewName 'b-renamed' -ErrorAction Stop
    Rename-Item -LiteralPath $renamedDirectory -NewName 'b' -ErrorAction Stop
    Write-Error "NOT REPRODUCED: Windows allowed renaming '$directory'."
    exit 1
}
catch {
    if (Test-Path -LiteralPath $renamedDirectory) {
        Rename-Item -LiteralPath $renamedDirectory -NewName 'b'
    }

    if ($_.Exception.HResult -ne -2147024891) {
        throw
    }

    Write-Host "REPRODUCED: Windows denied renaming '$directory'."
    Write-Host $_.Exception.Message
}
