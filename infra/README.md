# Deploying

## Website
AWS Amplify builds and publishes the site whenever `main` changes, using `amplify.jsonc`. Other branches get a preview address, where uploads do not work because the API only accepts the websites in `AllowedOrigins`.

## API

`template.yaml` creates one Lambda function with a public address, one DynamoDB table for upload counts, a log group that keeps 7 days, and a role. Every name starts with `crossfoot-`.

## Before the first deploy
1. Deploy the reader: `cd model`, then `modal deploy modal_app.py`.
2. Create a Modal token for the API only, so it can be revoked on its own.
3. Run `infra/save-key.ps1 modal` and paste the two parts when asked. It saves them as encrypted parameters in AWS Systems Manager, on the free Standard tier. Never put them in a file here.

## Deploy
Always name the AWS profile, so the default one is never used.

```
npm run build --workspace=@crossfoot/api
sam deploy -t infra/template.yaml --stack-name crossfoot-api --resolve-s3 --capabilities CAPABILITY_NAMED_IAM --profile <profile> --region ap-south-1
```

## Change the model host
The `Extractor` parameter picks where Patram runs: `modal` (default) or `zerogpu`.

1. Collect the Space's files with `python model/space/stage.py`, then upload everything in `model/space/dist` to a Gradio Space on ZeroGPU hardware.
2. In the Space's settings, add a secret named `HF_TOKEN`: a read token from an account that has access to Patram. It is used only to download the model.
3. Run `infra/save-key.ps1 huggingface` and paste a separate read token for the API.
4. Deploy with `--parameter-overrides Extractor=zerogpu SpaceUrl=https://<owner>-<space>.hf.space`.

To go back, deploy with `Extractor=modal`. Change the upload notice in `apps/web/src/UploadScreen.tsx` with each switch, because it names the host and how long results are kept.

## Close uploads
Add `--parameter-overrides UploadsEnabled=false` to the same command. SAM remembers parameter values, so set it back to `true` the same way. The samples keep working.
