# Deploying the API

`template.yaml` creates one Lambda function with a public address, one DynamoDB table for upload counts, a log group that keeps 7 days, and a role. Every name starts with `crossfoot-`.

## Before the first deploy
1. Deploy the reader: `cd model`, then `modal deploy modal_app.py`.
2. Create a Modal token for the API only, so it can be revoked on its own.
3. Save its two parts as encrypted parameters named `/crossfoot/modal-token-id` and `/crossfoot/modal-token-secret` in AWS Systems Manager. Never put them in a file here.

## Deploy
Always name the AWS profile, so the default one is never used.

```
npm run build --workspace=@crossfoot/api
sam deploy -t infra/template.yaml --stack-name crossfoot-api --resolve-s3 --capabilities CAPABILITY_NAMED_IAM --profile <profile> --region ap-south-1
```

## Close uploads
Add `--parameter-overrides UploadsEnabled=false` to the same command. The samples keep working.
