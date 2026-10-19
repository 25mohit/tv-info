# AWS deployment

The web application runs on Amplify Hosting. A separate EventBridge Scheduler
invokes one small Lambda each day. MongoDB Atlas remains the shared database,
Amazon SES sends authentication email, and no Redis server or permanent worker
is required. The same Lambda also handles bounded TMDB search fallbacks when a
public search has no local matches; Amplify invokes it with its Compute role so
the TMDB token never needs to be stored in Amplify.

## 1. Deploy the daily Lambda from CloudShell

Open AWS CloudShell in **Asia Pacific (Mumbai) / `ap-south-1`**, clone this
repository, and run:

```bash
git clone YOUR_GITHUB_REPOSITORY_URL tv-info
cd tv-info
sam build
sam deploy --guided
```

Use these guided-deploy answers:

- Stack name: `tvinfo-automation`
- AWS Region: `ap-south-1`
- `MongoDbUri`: the full Atlas `mongodb+srv://...` value
- `MongoDbName`: `tvinfo` (or the database name already in your URI)
- `TmdbApiToken`: your TMDB read access token
- `DailyMaxItems`: `10`
- Confirm changes before deploy: `Y`
- Allow SAM CLI IAM role creation: `Y`
- Save arguments to configuration file: `N` (this avoids writing secrets to a
  local `samconfig.toml`)

The template creates one ARM64 Node.js 22 Lambda, one 09:00 Asia/Kolkata daily
schedule, and seven-day CloudWatch log retention. The scheduler invokes only
one target, while the code enforces a MongoDB daily lock to prevent overlapping
runs and caps each run to 50 items even if an environment variable is
accidentally set higher. Reserved concurrency is intentionally not configured
because new AWS accounts can have a regional concurrency quota of 10, and AWS
does not permit a reservation that reduces unreserved concurrency below 10.

To test once without waiting for the schedule:

```bash
aws lambda invoke --function-name tvinfo-daily-tmdb-sync response.json
cat response.json
```

After the test, `/admin` should show the run, each processed title, TMDB request
events, durations, failures, and daily usage totals.

## 2. Create the Amplify compute role

Still in CloudShell, deploy the included least-privilege role:

```bash
aws cloudformation deploy \
  --template-file infrastructure/amplify-compute-role.yaml \
  --stack-name tvinfo-amplify-role \
  --parameter-overrides SesIdentity=tvinfo.space SesConfigurationSet=tvinfo-transactional TmdbSearchFunctionName=tvinfo-daily-tmdb-sync \
  --capabilities CAPABILITY_NAMED_IAM
```

Copy its ARN:

```bash
aws cloudformation describe-stacks \
  --stack-name tvinfo-amplify-role \
  --query 'Stacks[0].Outputs[?OutputKey==`ComputeRoleArn`].OutputValue' \
  --output text
```

## 3. Create the Amplify application

1. Open **AWS Amplify → Create new app → GitHub** and select this repository
   and production branch.
2. Amplify detects the included `amplify.yml`. Keep the build image on Amazon
   Linux 2023; `.nvmrc` selects Node.js 22.
3. In **App settings → Environment variables**, add the values below.
4. In **App settings → IAM roles / Compute role**, select the role whose ARN
   was output above. It grants only SES sending and invocation of the named
   TMDB Lambda.
5. Save and deploy.

Required Amplify variables:

```text
MONGODB_URI=mongodb+srv://...
MONGODB_DB_NAME=tvinfo
BETTER_AUTH_SECRET=<openssl rand -base64 32>
BETTER_AUTH_URL=https://tvinfo.space
NEXT_PUBLIC_SITE_URL=https://tvinfo.space
ADMIN_USER_IDS=<comma-separated Better Auth user ids>
EMAIL_FROM=no-reply@tvinfo.space
EMAIL_FROM_NAME=TV Info
SES_REGION=ap-south-1
SES_CONFIGURATION_SET=tvinfo-transactional
SES_EVENT_WEBHOOK_SECRET=<your existing random secret>
EMAIL_REQUIRE_VERIFICATION=true
AUTOMATION_TMDB_CONFIGURED=true
INGESTION_TMDB_ENABLED=true
TMDB_DAILY_MAX_ITEMS=10
TMDB_DAILY_CRON=0 9 * * *
TMDB_DAILY_TIMEZONE=Asia/Kolkata
TMDB_SEARCH_FUNCTION_NAME=tvinfo-daily-tmdb-sync
```

Only add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` if Google login is in
use. Do **not** add AWS access keys, Redis variables, or the TMDB token to
Amplify. Amplify receives SES permission from its compute role; the TMDB token
exists only on the Lambda.

## 4. Create the MongoDB Search indexes

The advanced search uses three Atlas Search indexes named `tvinfo_search`, one
on each of `series`, `movies`, and `people`. From a trusted development machine
where `.env` contains the Atlas connection string, run:

```bash
npm run search:indexes
```

Atlas builds search indexes asynchronously. In Atlas, open **Database → Search
& Vector Search** and wait until all three indexes show `READY`. Until then the
application falls back to its compatible MongoDB aggregation search.

## 5. Connect the domain

In **Amplify → Domain management**, add `tvinfo.space`, map the root domain and
`www` as desired, and let Amplify provision the certificate. Keep
`BETTER_AUTH_URL` and `NEXT_PUBLIC_SITE_URL` equal to the final HTTPS origin.
If Google login is enabled, add the production callback URL shown by Better
Auth to the Google OAuth client.

## 6. Verify production

Check these in order:

1. `/register`, verification email, login, logout, and password reset.
2. A normal user cannot open `/admin`; an ID in `ADMIN_USER_IDS` can.
3. Watchlist add/remove persists after signing out and back in.
4. `/admin` shows Database connected, TMDB configured, Audit logging active,
   and Daily automation ready.
5. Invoke the Lambda once and inspect the new run from Admin.
6. Confirm SES delivery/bounce events reach
   `https://tvinfo.space/api/webhooks/ses?token=YOUR_SECRET`.
7. Search for a misspelling such as `ptter`. If no local title matches, confirm
   Lambda imports TMDB results and the same search is subsequently served from
   MongoDB.

MongoDB Atlas must allow outbound connections from Amplify and Lambda. The
current `0.0.0.0/0` rule permits this but should be paired with a unique,
strong, least-privilege database user because serverless egress addresses are
not fixed without paid VPC/NAT infrastructure.

## Cost guards

- Lambda timeout is five minutes, memory is 512 MB, and the daily item cap
  defaults to `10`.
- The schedule invokes once per day and retries only once.
- The daily database lock prevents duplicate processing.
- TMDB requests run sequentially at four requests per second or less.
- Public TMDB fallback is used only for local zero-result searches, caches each
  normalized query for 24 hours, imports at most six matches, and accepts at
  most 50 uncached fallback queries per day by default.
- CloudWatch logs expire after seven days; detailed MongoDB request logs expire
  after 90 days.
- Amplify hosts only the Next.js application; it does not run a queue worker,
  Docker container, Redis server, or scheduler loop.
