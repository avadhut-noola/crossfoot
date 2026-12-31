# Asks for the API's Modal token and saves it as two free, encrypted parameters.
# Nothing is shown on screen, written to a file or kept in the command history.
param(
  [string]$AwsProfile = "crossfoot",
  [string]$Region = "ap-south-1"
)

function Save-Parameter([string]$Name, [string]$Label, [string]$Start) {
  do {
    $typed = Read-Host "Paste the $Label (starts with $Start), then press Enter" -AsSecureString
    $value = [Net.NetworkCredential]::new("", $typed).Password.Trim()
    $ok = $value.StartsWith($Start)
    if (-not $ok) { Write-Host "That does not start with $Start. Please try again." }
  } until ($ok)

  aws ssm put-parameter --name $Name --value $value --type SecureString --tier Standard `
    --overwrite --profile $AwsProfile --region $Region --output text
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Not saved. The error is above."
    exit 1
  }
  Write-Host "Saved $Name"
}

Save-Parameter "/crossfoot/modal-token-id" "token ID" "ak-"
Save-Parameter "/crossfoot/modal-token-secret" "token secret" "as-"
Write-Host "Done. Both parts of the key are saved."
