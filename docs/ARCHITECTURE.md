# Following a feature through Mini Mailroom

The frontend groups code by feature. Components render UI, hooks own loading and
cancellation, and named API functions call the shared JSON helper. The backend
uses routers for HTTP/authentication, services for user actions, and integration
code for Google/AWS. Dependencies are assembled explicitly in
[`create_app()`](../server/app/application.py).

The main request paths are:

```text
Frontend: component → hook → feature api.ts → lib/http.ts
Backend:  router → GmailService → GmailClient → Google
```

Routers enforce authentication and validate requests. Services perform mail actions;
the client handles Google's HTTP API. `GmailCredentials` loads and refreshes tokens
through `AuthStore` and `CredentialVault`. Components declare the props they need;
hooks own their state and requests. Only `application.py` assembles backend objects.

## Sign in and sign out

1. [`App`](../client/src/App.tsx) calls
   [`useSession`](../client/src/features/auth/useSession.ts), which loads `/auth/me`
   through [`getSession()`](../client/src/features/auth/api.ts).
   [`AccountPanel`](../client/src/features/auth/AccountPanel.tsx) renders loading,
   sign-in, and account states. Cleanup aborts account requests on unmount.
2. The sign-in link opens `/auth/google/login` in the
   [auth router](../server/app/auth/router.py). The router generates browser-bound
   state, a PKCE verifier, and a nonce. The
   [`GoogleOAuth`](../server/app/auth/google_oauth.py) provider constructs the
   Google authorization URL. The store saves the short-lived pending attempt.
3. The callback validates and consumes state once, then calls
   `GoogleOAuth.exchange()` to exchange the code and verify the ID token and nonce.
   [`GmailCredentials.capture()`](../server/app/mail/credentials.py) encrypts tokens
   with the [vault](../server/integrations/google/credential_vault.py) and preserves
   an existing refresh token when Google does not return a new one.
4. The router saves a new session, revokes any previous browser session, sets the
   HttpOnly cookie, and redirects to the frontend. `useSession.signOut()` posts to
   `/auth/logout`; the router checks the request origin and current session.
   The same action revokes the Google grant, rotates the user's session generation,
   conditionally deletes the credential, and clears the browser cookies. A failed provider
   revocation preserves the connection for retry; a concurrent credential change
   produces a conflict rather than deleting newer data.

## Load the inbox and open a message

1. Furniture and [`MailNavigation`](../client/src/features/room/MailNavigation.tsx)
   open the same mailbox destinations. The compose form and reply drafts stay
   mounted across switches. [`RoomFolder`](../client/src/features/room/RoomFolder.tsx) coordinates
   [`Inbox`](../client/src/features/mail/Inbox.tsx) and
   [`MessageDetail`](../client/src/features/mail/MessageDetail.tsx).
   [`Mailbox`](../client/src/features/mail/Mailbox.tsx) shares these components
   on `/dev`. The list stays mounted while reading so going back restores
   scroll position and focus.
2. [`useInbox`](../client/src/features/mail/useInbox.ts) owns the current page,
   refresh, loading, errors and the expanded or compact layout. Only the layout
   preference is saved to local storage. It keeps a history of Gmail page tokens for the
   selected folder, label, query and unread filter. Changing any of these resets
   pagination and cancels the previous request. The
   [mail API functions](../client/src/features/mail/api.ts) call
   `GET /api/mail/messages` for browsing and `POST /api/mail/search` for
   searches so private queries stay out of URL logs.
3. The [mail router](../server/app/mail/router.py) authenticates the session and
   calls [`GmailService.folder()`](../server/app/mail/service.py). The service loads
   a page and fetches metadata with a bounded thread pool. The
   [formatters](../server/app/mail/formatting.py) convert payloads for display.
4. [`GmailClient.request()`](../server/app/mail/gmail_client.py) checks granted
   scopes and asks `GmailCredentials` to load/refresh tokens. Refresh saves with a
   conditional update so it cannot overwrite a newer login or refresh. HTTP errors
   become safe messages; a rejected 401 can refresh and retry once.
5. [`useMessageReader`](../client/src/features/mail/useMessageReader.ts) cancels
   the previous message request before loading
   `/api/mail/messages/{id}`. The backend selects HTML and plain text from Gmail's
   structured message and limits response bytes and nesting. Regular attachments
   contribute only a name and size. Inline images have separate type and size
   limits.
   [`EmailBody`](../client/src/features/mail/EmailBody.tsx) sanitizes HTML and
   displays it in a sandboxed frame. Its image policy allows HTTPS and `data:`
   sources. Automatic loading previously left `http://` image URLs as written,
   so images such as icons and illustrations on a sender's CDN were blocked.
   The preview now rewrites `http://` URLs in `<img src>` to `https://` before
   rendering. The browser requests the same resource over HTTPS without a
   referrer. If the host cannot serve the image over HTTPS, the image stays
   unavailable. For the text view, the reader prefers the original plain part
   and falls back to extracting text from a sanitized copy of the HTML.
6. After a successful open, the reader removes `UNREAD` with a separate
   `POST /api/mail/messages/{id}/labels` if needed. Failed or cancelled loads
   leave read status alone. All GET routes remain read-only. Quick actions
   and reader tools share the same label and move operations. The reader
   updates the list from the returned labels. It rechecks filtered
   results when you go back. Trash and restore use Gmail's trash and untrash
   operations. Undo applies the inverse move and reloads the current page.

## Profile and contact photos

The verified Google ID token may supply the signed-in user's picture.
The separate **Use Google contact photos** flow requests `contacts.readonly`
and binds that choice to the pending sign-in. The API checks the session
preference and the credential's granted scopes before calling the People API.

[`MailAvatar`](../client/src/features/mail/MailAvatar.tsx) batches at most 20
addresses per `POST /api/mail/contact-photos`, keeping addresses out of URLs.
The server requests only email addresses and photo fields for up to three
pages of 1,000 contacts. It returns matching, non-default Google-hosted HTTPS
pictures. The client reuses matches in memory for the current account.
The mailbox stays usable while photos load or if lookup fails.

## Send email

1. [`ComposeForm`](../client/src/features/mail/ComposeForm.tsx) owns the draft,
   sending flag, errors, and success notice. A synchronous ref blocks duplicate
   submissions before React can disable the form. A successful send clears the
   draft; failures retain it.
2. `sendMail()` posts JSON and the `X-Mailroom-Request` header to `/api/mail/send`.
   The router authenticates the user, checks origin, and validates the
   [`MailDraft`](../server/app/mail/schemas.py), including single-line headers.
3. `GmailService.send()` uses `encode_draft()` to create a plain-text MIME message
   and sends it through `GmailClient`. Transport errors and server errors do not
   trigger automatic retries: delivery may already have occurred. Check Sent in
   Gmail before manually retrying an uncertain result.
4. [`ReplyBox`](../client/src/features/mail/ReplyBox.tsx) keeps pending sends
   and drafts in memory per account and message. It posts only the displayed
   recipient and body to `/api/mail/messages/{id}/reply`. The server reloads
   metadata in the signed-in mailbox and verifies the address against Reply-To
   or From for received mail, or To for sent mail. It builds the subject,
   In-Reply-To, References and Gmail thread ID from the original message.
   Missing threading information or ambiguous recipients disable quick reply.

## Paths, storage, and Docker

- Settings load `server/.env` regardless of the current working directory.
  Built frontend assets remain at `client/dist` relative to the repository root.
- Authentication records and encrypted credentials share the existing store;
  browser tokens are hashed into `session-v2#` keys, intentionally invalidating
  old bearer-key sessions. A per-user generation marker invalidates sessions
  across devices on sign-out. Credentials expire 30 days after capture/refresh;
  login and session expiry are enforced independently of DynamoDB TTL cleanup.
- `rate_limit.py` uses atomic DynamoDB counters (or bounded, locked local counters)
  for login, callback, mail, send, and sign-out quotas. Source IPs are hashed;
  forwarding headers are not trusted automatically. Memory stores prune expired
  state and refuse unbounded growth.
- `APP_ENV=production` validates deployment configuration on every host. Lambda
  enforces it automatically. HTTP middleware bounds request bodies and adds
  browser security headers. Strict CSP/HSTS and disabled API docs apply in production.
- The client secret is retrieved lazily by
  [`GoogleClientSecret`](../server/integrations/google/client_secret.py), so
  anonymous health/account checks do not contact AWS.
- The [Dockerfile](../Dockerfile) copies `main.py`, `app/`, and `integrations/` in
  both backend test and runtime stages. The runtime serves frontend assets from
  `/app/client/dist` and still starts `uvicorn main:app` as a non-root user.
- CodeBuild uses the same Docker test target, then builds and smoke-tests the
  runtime image. Tests use fake Google/AWS boundaries; they never send real email.
