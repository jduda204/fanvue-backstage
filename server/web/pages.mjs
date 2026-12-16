/* The pages the gateway writes itself: sign-in, first-time setup, account,
   paywall and the legal pages. Plain HTML with no scripts, so a strict
   content security policy holds. */

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export function layout(config, title, body, { wide = false } = {}) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · ${esc(config.productName)}</title><link rel="icon" href="/favicon.ico"><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#14110e"><link rel="stylesheet" href="/web/site.css"></head>
<body><header class="top"><div class="logo">B</div><div class="brand">${esc(config.productName)}</div></header>
<main${wide ? '' : ''}>${body}</main>
<footer><span>© ${new Date().getFullYear()} ${esc(config.company)}</span><a href="/privacy">Privacy Policy</a><a href="/terms">Terms of Service</a><a href="/support">Support</a><a href="/security">Security</a><a href="${esc(config.appUrl)}">Find ${esc(config.productName)} in the Fanvue App Store</a></footer></body></html>`
}

const msg = (kind, text) => (text ? `<div class="${kind}">${esc(text)}</div>` : '')

export function loginPage(config, { error = '', note = '', signupsOpen = true } = {}) {
  return layout(
    config,
    'Sign in',
    `<section class="hero"><div>
<h1>Your Fanvue creator console, <em>one calm place</em>.</h1>
<p class="lead">See fans, inbox, vault and link page together, and get AI reply drafts that you approve before anything is sent.</p>
<ul class="ticks"><li>Connects to your Fanvue account with Fanvue's own sign-in. We never see your Fanvue password.</li>
<li>${esc(config.productName)} reads by default. If you allow sending, a message or post goes out only when you press the button for it. It never changes a price.</li>
<li>Bring your own AI. OpenAI, Anthropic, Google, xAI, DeepSeek, OpenRouter or any OpenAI-compatible service.</li></ul></div>
<div class="card"><h2>Sign in</h2>${msg('err', error)}${msg('ok', note)}
<form method="post" action="/web/login"><label for="u">Username</label><input id="u" name="username" type="text" autocomplete="username" autocapitalize="none" required>
<label for="p">Password</label><input id="p" name="password" type="password" autocomplete="current-password" required>
<button class="btn block" type="submit">Sign in</button></form>
${
  signupsOpen
    ? `<div class="or">new here?</div><a class="btn ghost block" href="/web/signup">Connect with Fanvue</a>
<p class="small" style="margin:14px 0 0">First time, you sign in with Fanvue, then choose a username and password for next visits. Forgot your password? Connect with Fanvue again to set a new one.</p>`
    : '<p class="small">New sign-ups are closed for now.</p>'
}</div></section>`,
  )
}

export function finishPage(config, { mode, handle, username = '', error = '' }) {
  const reset = mode === 'reset'
  return layout(
    config,
    reset ? 'Set a new password' : 'Choose your login',
    `<div class="card" style="max-width:480px;margin:28px auto"><h2>${reset ? 'Set a new password' : 'Fanvue is connected'}</h2>
<p class="small">${
      reset
        ? `This Fanvue account${handle ? ` (@${esc(handle)})` : ''} already has a login. Your username is <b>${esc(username)}</b>. Pick a new password.`
        : `Signed in as ${handle ? `<b>@${esc(handle)}</b>` : 'your Fanvue account'}. Choose a username and password, so next time you can sign in without going through Fanvue.`
    }</p>${msg('err', error)}
<form method="post" action="/web/finish">
${reset ? '' : `<label for="u">Username</label><input id="u" name="username" type="text" value="${esc(username)}" autocomplete="username" autocapitalize="none" required>`}
<label for="p">${reset ? 'New password' : 'Password'}</label><input id="p" name="password" type="password" autocomplete="new-password" minlength="10" required>
<label for="p2">Repeat the password</label><input id="p2" name="password2" type="password" autocomplete="new-password" minlength="10" required>
<p class="small" style="margin:10px 0 0">At least 10 characters.</p>
<button class="btn block" type="submit">${reset ? 'Save and open the console' : 'Create login and open the console'}</button></form></div>`,
  )
}

export function notConnectedPage(config, why) {
  return layout(
    config,
    'Not connected',
    `<div class="card" style="max-width:520px;margin:28px auto"><h2>Fanvue is not connected yet</h2>
<p class="small">${esc(why || 'The Fanvue sign-in did not finish.')}</p>
<a class="btn block" href="/api/auth/start">Try the Fanvue sign-in again</a>
<form method="post" action="/web/logout"><button class="btn ghost block" type="submit">Cancel</button></form></div>`,
  )
}

export function accountPage(config, { user, plan, notice = '', error = '' }) {
  return layout(
    config,
    'Account',
    `<div class="card" style="max-width:720px;margin:20px auto"><h2>Your account</h2>${msg('ok', notice)}${msg('err', error)}
<table><tr><th>Username</th><td>${esc(user.username)}</td></tr><tr><th>Fanvue account</th><td>${user.handle ? '@' + esc(user.handle) : 'not read yet'}</td></tr>
<tr><th>Plan</th><td>${esc(plan)}</td></tr></table>
<p><a class="btn" href="/">Back to the console</a></p>
<h2 style="margin-top:28px">Change password</h2>
<form method="post" action="/web/password"><div class="row"><div><label for="c">Current password</label><input id="c" name="current" type="password" autocomplete="current-password" required></div>
<div><label for="n">New password</label><input id="n" name="password" type="password" autocomplete="new-password" minlength="10" required></div></div>
<button class="btn" style="margin-top:14px" type="submit">Change password</button></form>
<h2 style="margin-top:28px">Your data</h2>
<p class="small">Download everything this app holds about you, as one file. Your Fanvue tokens and AI key are not included.</p>
<p><a class="btn ghost" href="/web/export">Download my data</a></p>
<form method="post" action="/web/logout-all"><button class="btn ghost" type="submit">Sign out on every device</button></form>
<h2 style="margin-top:28px">Delete my account</h2>
<p class="small">This removes your login, the saved copy of your Fanvue data, your AI key and your Fanvue tokens from this site, at once. It cannot be undone. You can also remove the app in your Fanvue settings.</p>
<form method="post" action="/web/delete"><div class="row"><div><label for="d">Password</label><input id="d" name="password" type="password" autocomplete="current-password" required></div>
<div><label for="t">Type DELETE to confirm</label><input id="t" name="confirm" type="text" autocomplete="off" required></div></div>
<button class="btn danger" style="margin-top:14px" type="submit">Delete my account and data</button></form></div>`,
  )
}

export function paywallPage(config, { reason, checkoutUrl }) {
  return layout(
    config,
    'Subscription needed',
    `<div class="card" style="max-width:560px;margin:28px auto"><h2>Choose a plan to continue</h2>
<p class="small">${esc(reason || `${config.productName} is billed through Fanvue.`)}</p>
<a class="btn block" href="${esc(checkoutUrl)}">Choose a plan on Fanvue</a>
<p class="small" style="margin-top:14px">Plans and payment are handled by Fanvue, not by this site. Come back here when you have subscribed; this page refreshes your plan.</p>
<p><a class="btn ghost" href="/">I have subscribed. Check again.</a> <a class="btn ghost" href="/account">Account</a></p></div>`,
  )
}

/* Small markdown: headings, paragraphs, lists, bold, links. The legal files
   are written by the operator, so this is the only markup they need. */
export function markdown(src) {
  const inline = (t) =>
    esc(t)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+|\/[^)\s]*)\)/g, '<a href="$2">$1</a>')
  const out = []
  let list = false
  let para = []
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`)
    para = []
  }
  for (const raw of src.split('\n')) {
    const line = raw.trimEnd()
    const h = line.match(/^(#{1,3})\s+(.*)$/)
    const li = line.match(/^\s*[-*]\s+(.*)$/)
    if (li) {
      flush()
      if (!list) out.push('<ul>')
      list = true
      out.push(`<li>${inline(li[1])}</li>`)
      continue
    }
    if (list) {
      out.push('</ul>')
      list = false
    }
    if (h) {
      flush()
      out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`)
    } else if (!line.trim()) flush()
    else para.push(line.trim())
  }
  flush()
  if (list) out.push('</ul>')
  return out.join('\n')
}

export function docPage(config, title, html) {
  return layout(config, title, `<article class="doc card" style="margin:20px auto">${html}</article>`)
}
