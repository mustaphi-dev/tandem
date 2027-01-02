# ADR-0017: Auth emails keep the built-in sender until a mail server is connected

- Status: proposed
- Date: 2026-12-26
- Deciders: owner (to accept), builder agent (proposed)
- Issue: none. The owner asked for Tandem-styled auth emails on 2026-12-26.

## Context

Tandem sends auth email through the Amplify backend: a password-reset link, and a verification link if email verification is turned on. The backend's built-in emails do not use Tandem's colours or type.

Amplify applies files in `email-templates/` only when `backend.auth.platform.customEmail.smtp` is set. [Auth emails](https://docs.aws.amazon.com/amplify/latest/userguide/backend-auth-email.html) says the backend then sends every auth email through that server and does not fall back to the shared sender. A wrong host, password, or missing secret makes each auth email fail. This environment has no SMTP host, user name, or password, and no verified sending domain.

## Options considered

1. **Write the templates and leave the shared sender in place**: the designed emails are in the repo, and live mail stays on the built-in sender until SMTP secrets exist. Pros: reset mail keeps working. Cons: people still receive the built-in design until the owner connects a server.
2. **Turn on custom SMTP now**: templates would be used. Cons: there are no credentials to store, and a guessed server would stop password-reset mail.
3. **Do nothing**: live mail stays generic, and there is no Tandem design ready to deploy.

## Decision

Add Tandem templates for password reset and email verification. Do not set `platform.customEmail.smtp` until the owner provides an SMTP server and stores its secrets.

## Why

A designed email that never arrives is worse than the built-in email. The templates can be deployed as soon as SMTP is connected, without rewriting them.

## Consequences

- Good: the reset and verification emails have a finished Tandem layout, with the required `{{resetUrl}}` and `{{confirmationUrl}}` links.
- Bad, and accepted: until SMTP is configured, Amplify ignores these files and keeps sending the built-in emails. Deploy warns that the templates are unused.
- Follow-up: the owner chooses the sending domain and SMTP provider, stores `SMTP_USERNAME` and `SMTP_PASSWORD` as backend secrets, adds the `smtp` block, and sends one test reset.

## Security and UK compliance impact

The templates add no new personal data and no tracking pixel. (See the update below about the logo.) They are account emails, not marketing. Connecting SMTP later sends the recipient's address and the reset link through that mail provider, which needs a processor contract and a transfer check. That step is not taken in this change.

## How we will know it was right

`tests/email-templates.test.mjs` checks the subjects, required links, and Tandem colours. After SMTP is connected, one password-reset email should arrive with the Tandem layout, and a wrong SMTP password should be treated as a failed send, not a silent fallback.

## Update, 2027-01-02: dark design and a logo image

The owner asked for the emails to match the new landing page and to use the Tandem mark in shades of white.

- Email apps such as Gmail do not show SVG, so the mark is a PNG, `public/assets/mark-white.png`, loaded from the production site. Amplify gives templates no variable for the site's address, so it is written out. If the site moves to another domain, change it in both files.
- The address is the same for every reader and carries no token. Still, when an email app loads it, our host can see an IP address and a time, as with any request to the site. It is not recorded against a person or used to measure opens.
- The name "Tandem" is text beside the mark, so the email makes sense with images blocked.
- Deploy the site before turning on SMTP. Until then the image address does not exist.
