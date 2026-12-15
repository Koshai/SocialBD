param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("retrieve", "generate")]
  [string]$Mode,
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]]$Rest
)

$ErrorActionPreference = "Stop"
if (-not $env:LIVE_FB01_PAGE_ID -or -not $env:LIVE_FB01_PAGE_TOKEN -or -not $env:LIVE_FB01_PROMPT_FILE) {
  Write-Error "Set LIVE_FB01_PAGE_ID, LIVE_FB01_PAGE_TOKEN, and LIVE_FB01_PROMPT_FILE in this private shell. Do not paste them into chat."
}

$tempPrompt = Join-Path ([System.IO.Path]::GetTempPath()) ("live-fb01-prompt-" + [guid]::NewGuid().ToString("n") + ".txt")
Copy-Item -LiteralPath $env:LIVE_FB01_PROMPT_FILE -Destination $tempPrompt
$savedPrompt = $env:LIVE_FB01_PROMPT_FILE
$env:LIVE_FB01_PROMPT_FILE = $tempPrompt
try {
  pnpm live-fb01:preview -- "--$Mode" @Rest
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
  $env:LIVE_FB01_PROMPT_FILE = $savedPrompt
  Remove-Item -LiteralPath $tempPrompt -Force -ErrorAction SilentlyContinue
}
