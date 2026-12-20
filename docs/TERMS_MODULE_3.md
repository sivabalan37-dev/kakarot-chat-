# Module 3 — Terms & Privacy

## Implementation

The existing Kakarot Chat web/Capacitor app already contains the legal screen and acceptance flow. This module preserves that implementation and adds dedicated regression tests rather than duplicating the screen.

- `index.html` — accessible Terms & Privacy screen, version label, scroll region, agreement checkbox and Continue control.
- `onboarding.js` — loads published legal versions from `app_config/legal`, checks the user's acceptance of the exact version pair, requires scrolling to the end and an explicit checkbox, then saves acceptance before allowing onboarding to continue.
- `firestore.rules` — restricts acceptance records to the signed-in user and validates the accepted fields and server timestamp.
- `tests/terms.test.mjs` — regression tests for screen accessibility, scroll gate, version re-acceptance, acceptance metadata, failure handling and Firestore ownership rules.

## Legal version configuration

In Firestore, create or update `app_config/legal` with string fields:

```json
{
  "terms_version": "1.0.0",
  "privacy_version": "1.0.0"
}
```

When either version changes, the user must review and accept the new version pair. Do not change the values unless the corresponding legal text has also been reviewed and updated.

## Test

GitHub Actions runs:

```bash
node --test tests/onboarding-validation.test.mjs tests/permissions.test.mjs tests/terms.test.mjs
```

## Important release notes

- The current legal text is a product disclosure draft, not a substitute for legal review.
- Add a monitored support contact before public release because automated in-app account deletion is not implemented.
- The Firestore rules must be deployed to the correct Firebase project before production acceptance records can be saved.
- Existing Google sign-in and existing account/chat data are not intentionally modified by this module.
