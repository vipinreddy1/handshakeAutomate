# Handshake Automate

Filtering on Handshake is a mess right now. Built-in filters often do not work well and show irrelevant jobs.

This repo is an attempt to use Handshake's GraphQL responses and apply our own filtering strategy so results are closer to what we actually want.

Feel free to modify the strategy, query logic, and scoring rules.

## Setup

1. Clone this repo and open it in VS Code.
2. Open `src/script.js`.
3. In your browser, go to your Handshake domain (example: `https://asu.joinhandshake.com`) and log in.
4. Open DevTools `Network` tab, find the `JobSearchQuery` GraphQL request, and copy the `body` value.
5. Paste that value into `requestBodyTemplate` in `src/script.js`.
6. Adjust settings in `src/script.js`:
   - `PAGE_SIZE` (default `25`)
   - `MAX_JOBS_TO_FETCH` (default `10000`)
   - `REQUEST_INTERVAL_MS` (default `2000`)
   - `MIN_MATCHED_KEYWORDS` (default `4`)
   - `MATCH_KEYWORDS` (naive keyword list)
   - `TITLE_MATCH_KEYWORDS` (title-only override list)
7. Run the script from the browser console while still on your Handshake site (so auth/session cookies are present).
8. Check console output for:
   - `API totalCount`
   - `Total jobs`
   - `Unique jobs after description de-dupe`
   - `Keyword matches`
   - final table of filtered jobs

## Current Filtering Logic

1. Fetches paginated GraphQL job results using base64 `after` cursors.
2. Applies a 2-second delay between page requests (`REQUEST_INTERVAL_MS`).
3. De-duplicates jobs by normalized description hash.
4. Naive keyword matching:
   - `score = number of matched keywords` from `MATCH_KEYWORDS`
   - include job if `score >= MIN_MATCHED_KEYWORDS`
5. Title override:
   - if job title matches any `TITLE_MATCH_KEYWORDS`, include it even when score is below threshold.
6. Sorts filtered results by:
   - newest `datePosted` first
   - then higher `score`

## Output Columns

- `jobUrl`
- `title`
- `employer`
- `datePosted`
- `titleMatch`
- `score`
- `titleMatchedKeywords`
- `matchedKeywords`
