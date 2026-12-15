# Security

To report a security problem, write to **{{SECURITY_EMAIL}}**. Please include what you found and how to reproduce it. We will answer within three working days, and we ask for a reasonable time to fix it before it is made public.

## How your data is protected

- Fanvue sign-in uses OAuth 2.0 with PKCE. We never ask for or see your Fanvue password.
- The app asks only for read permissions on Fanvue.
- Passwords are stored as salted scrypt hashes.
- Fanvue tokens, your saved Fanvue data and your AI key are encrypted at rest with AES-256-GCM, with a separate key for every creator.
- Each creator's console runs as its own process with its own data folder.
- Sign-in attempts are rate limited, sessions are HttpOnly cookies, and changes are accepted only from this site.
- Your AI key is never sent to your browser. AI addresses that point inside private networks are refused.
