// Vercel serverless function: forwards a message from the site's chat to Annie's Telegram.
// The bot token and chat id live only in Vercel's Environment Variables
// (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID) — never in the page itself.
const ALLOWED = [
  'https://anynersisyan.com', 'https://www.anynersisyan.com',
  'https://annienersisyan.github.io', 'https://any-portfolio-five.vercel.app'
];

module.exports = async (req, res) => {
  const origin = req.headers.origin || '';
  if (ALLOWED.includes(origin)) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;

  // setup help, only while the chat id is still missing: /api/contact?whoami lists who has written to the bot,
  // so Annie can copy her own chat id into TELEGRAM_CHAT_ID. Once that is set this answers nothing.
  if (req.method === 'GET' && req.query && 'whoami' in req.query) {
    if (!token) return res.status(503).json({ ok: false, error: 'no_token' });
    if (chat) return res.status(404).json({ ok: false });
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/getUpdates`), j = await r.json();
      const seen = {};
      for (const u of (j.result || [])) { const c = (u.message || u.edited_message || {}).chat; if (c && c.type === 'private') seen[c.id] = c.first_name || c.username || ''; }
      return res.status(200).json({ ok: true, chats: Object.entries(seen).map(([id, name]) => ({ id, name })) });
    } catch (_) { return res.status(502).json({ ok: false }); }
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false });

  if (!token || !chat) return res.status(503).json({ ok: false, error: 'not_configured' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (_) { body = {}; } }
  body = body || {};
  if (body.company) return res.status(200).json({ ok: true });          // honeypot field: bots fill it, people don't
  const from = String(body.from || '').trim().slice(0, 200);
  const msg = String(body.message || '').trim().slice(0, 3500);
  if (!from || !msg) return res.status(400).json({ ok: false, error: 'empty' });

  const page = String(body.page || '').slice(0, 200);
  const text = `✦ New message from the portfolio\n\nFrom: ${from}\n\n${msg}` + (page ? `\n\n— ${page}` : '');
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true })
    });
    return res.status(r.ok ? 200 : 502).json({ ok: r.ok });
  } catch (_) {
    return res.status(502).json({ ok: false });
  }
};
