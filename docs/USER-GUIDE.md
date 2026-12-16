# Backstage: creator guide

Backstage is a console for your Fanvue account. It reads your Fanvue data and shows it in one calm place. It can write reply drafts with the AI service you choose. **It never sends or posts on its own and never changes a price.** If you switch on sending and posting in Settings, a message or post goes out only when you press Send, Post or Schedule on that one item and confirm.

## Getting in

1. Open the site and choose **Connect with Fanvue**.
2. Fanvue asks you to approve the permissions. Backstage asks only to read.
3. Choose a username and a password (10 characters or more). Next time, sign in with them. You do not need Fanvue each time.

**Forgot your password?** Choose **Connect with Fanvue** again. Once Fanvue confirms it is you, you can set a new password.

## What is on each screen

| Screen | What it shows |
|---|---|
| Inbox | Your chats and messages from Fanvue, newest first. The fan's plan and spend sit beside each chat. |
| Fans | Everyone with a chat, with their plan, last seen time and unread count. |
| Vault | Your media and folders from Fanvue, with tags and recommended prices. |
| Storefront | Your posts with a price, the way a fan sees them. |
| Links | Your Fanvue tracking links with clicks and new fans, and an optional link page with a short address. |
| Approvals | AI drafts waiting for you. |
| Settings | Your login, your connected Fanvue accounts, your AI connection and safety rules. |

Screens that show a **Sample figures** badge use example numbers until your own data is available there.

## AI drafts

1. Open **Settings, AI**. Choose your provider (OpenAI, Anthropic, Google, xAI, DeepSeek, OpenRouter, or any OpenAI-compatible address), paste your key, press **List models**, pick one, press **Save**. Press **Test** to check it.
2. Open a chat in the **Inbox** and press **AI draft**. The recent messages of that chat, your persona text and your rules go to **your** AI service, using **your** key.
3. Read the draft. Edit it if you like. Press **Approve and copy** and paste it into the chat on Fanvue yourself. Or, if you allowed sending in Settings, press **Send to fan** and then **Yes, send**.

The AI is told to **hold** and not draft when a fan may be under 18, asks whether they are talking to an AI, mentions self-harm, wants to meet in person or move off the platform, or asks you to stop. You see a held chat with the reason.

Your key is stored encrypted on the server and is never shown again. You pay your AI provider directly.

## Your link page

**Links** lets you choose a short address, a title and a bio, and up to 25 buttons. Fans open `https://YOUR-SITE/l/your-name`. Taps are counted (counts only, no fan information).

## Your data

Open **Account** (Settings, then "Password, data export and delete"):

- **Download my data** gives one file with your saved Fanvue data and settings. Tokens and your AI key are not included.
- **Sign out on every device** ends all your sessions.
- **Delete my account and data** removes your login, saved data, AI key and tokens from the server at once. You can also remove the app in your Fanvue settings.

## Plans

If the site is billed, you choose a plan in the Fanvue App Store. Fanvue handles payment and refunds. Come back to the site and reload.

## Help

Write to the support address in the site footer.

## Open it like an app

Backstage can be installed as an app, with its own window and its own icon, instead of a browser tab.

- **Chrome or Edge:** open the site, then choose the Install icon at the right end of the address bar (or the three-dot menu, Cast, save and share, Install page as app). A shortcut appears on your desktop and in the Start menu.
- **Windows shortcut without installing:** run `powershell -ExecutionPolicy Bypass -File scripts\app-shortcut.ps1 -Url https://YOUR-DOMAIN`. It makes a desktop shortcut that opens the site in a window with no tabs or address bar. Add `-StartMenu` for the Start menu too.
- **Installed-app shortcut:** after installing once, Chrome's shortcut looks like `chrome_proxy.exe --profile-directory=Default --app-id=...`. The id is made by Chrome on your computer; pass it to the script with `-AppId` to make more copies.
