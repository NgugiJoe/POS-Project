# RetailShop Integration 15A

Add these files to the existing frontend root. Do not replace the frontend or delete its existing data. The zip contains new files only; edit the existing Vite configuration separately.

## Vite configuration

Add the following inside the existing `server` object, retaining the existing plugins and other settings:

```ts
proxy: {
  '/api/': {
    target: 'http://127.0.0.1:8000',
    changeOrigin: false,
  },
},
```

Run Django on `127.0.0.1:8000`, Vite on port 5173. Keep the Django host and CSRF security settings enabled. For local testing use `http://127.0.0.1:5173/api-check.html` (or `http://localhost:5173/api-check.html`). The incoming Host is preserved so Django can compare it with the browser Origin. Do not expose a plaintext development server to the internet or use production passwords on an unsecured network.

## Automated tests

From the frontend root, using its installed TypeScript and Node (22.16+):

```cmd
npm exec -- tsc -p tsconfig.api-tests.json && node --test tests/api.test.mjs
npm run lint
npm run build
```

Add `.api-test-build/` to the frontend `.gitignore`. The 15 tests exercise a mocked fetch transport and the method/URL mappings of 42 API operations. They do not verify a live Django instance. The temporary browser check page exercises live login, session, logout, health and read permissions. Remove `api-check.html` after local integration verification; it is not a production route.

The current React pages are intentionally not connected by this bundle. They still use their previous services until 15B–15F. Do not use those pages for live business operations until all integration stages pass. Existing localStorage remains unchanged; plan any genuine data migration separately.

## Request design

The API client uses relative same-origin URLs, credentials, fresh CSRF tokens for writes, a 20-second timeout per request, and explicit errors with HTTP status when available. It never retries writes automatically. Keep the same immutable request body and UUID if a financial write is retried after an uncertain outcome; do not issue a fresh UUID until a genuinely new transaction is intended. Manual stock adjustments do not yet have server-side idempotency: reconcile their outcome before retrying an uncertain request. No credentials, session tokens or business records are persisted by the client. TypeScript wire types describe the expected contracts but are not runtime schema validation.
