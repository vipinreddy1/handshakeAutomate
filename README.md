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
6. Adjust settings as needed:
   - `PAGE_SIZE` (default `25`)
   - `MAX_JOBS_TO_FETCH` (default `1000`)
   - `DEFAULT_AI_SWE_STRATEGY` keyword and scoring rules
7. Run the script from the browser console while still on your Handshake site (so auth/session cookies are present).
8. Check console output for:
   - `API totalCount`
   - `Total jobs`
   - `AI/SWE matches`
   - final table of filtered jobs
