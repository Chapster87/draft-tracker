# ESPN Fantasy API Research: mDraftDetail

This document summarizes findings on interacting with the ESPN Fantasy Football API for draft data.

## Endpoint Structure
The endpoint for fetching draft details is:
`https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/{SEASON}/segments/0/leagues/{LEAGUE_ID}?view=mDraftDetail`

### Required Headers & Authentication
Authentication is required to access league data. Requests must be authenticated via cookies in the `Cookie` header.

#### 1. Cookies
*   **`espn_s2`**: The primary session token.
*   **`SWID`**: The user identifier. **Crucially, the `SWID` must be wrapped in curly braces** (e.g., `{1234-5678-90AB-CDEF}`). Failure to include the braces often results in authentication failure or redirects.

**Example Cookie Header Format:**
`espn_s2={TOKEN}; SWID={{USER_ID}};`

#### 2. Headers
To avoid bot detection and common login redirects, the following headers are recommended:
*   **`Cookie`**: The formatted cookie string.
*   **`Referer`**: `https://fantasy.espn.com/`
*   **`User-Agent`**: Use a standard, modern browser User-Agent string (e.g., Chrome/120.0.0.0).
*   **`Origin`**: `https://fantasy.espn.com`

## Troubleshooting Login Redirects
If you are receiving a login page (HTML) instead of JSON:
1.  **Verify Cookies**: Check if your `ESPN_S2` and `SWID` are still active. They can expire.
2.  **Check `SWID` Formatting**: Ensure the `SWID` is wrapped in `{}`.
3.  **League Visibility**: Ensure the league is accessible by the account associated with the cookies. If the league is private, the account must be a member.
4.  **Endpoint Accuracy**: Ensure the `SEASON` and `LEAGUE_ID` are correct.
