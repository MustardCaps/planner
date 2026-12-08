# {{Company}} deployment (AWS)

This folder holds everything specific to {{Company}}. The rest of the repo is the core, unchanged,
and upgrades by merging a tagged release (`docs/upstream-sync.md`).

A Lambda function (`dist/lambda.js`) runs the API behind an API Gateway HTTP API; documents live in
an S3 bucket, which the function reaches with its IAM role (no access keys). The web app is static
files in a second bucket behind CloudFront, which sends `/api/*` to the HTTP API.

## Decisions (fill in from the discovery checklist in `docs/deploying.md`)

| Question | Answer |
|---|---|
| Account, region | |
| Identity provider, issuer, client ID, audience, redirect URL approved by IT | |
| Who may sign in (`access`) and who administers the planner (`admins`) | |
| Where the CloudFront domain and certificate come from | |
| Data classification and backup bucket | |

## Layout

- `infra/template.yaml` is an example AWS SAM template (data bucket, function, HTTP API, web
  bucket). It has not been deployed from the core. Review it against {{Company}}'s policies. The
  CloudFront distribution is left to {{Company}}'s own patterns.
- `ci/deploy.yml` builds, tests and deploys; `ci/backup.yml` is the nightly backup.
