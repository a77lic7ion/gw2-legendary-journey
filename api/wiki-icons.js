// Vercel function: resolve item icons from the GW2 Wiki's File: pages.
export default async function handler(req, res) {
  try {
    const names = String(req.query.names || '').split('|').filter(Boolean).slice(0, 50);
    if (!names.length) return res.status(400).json({ error: 'names required' });

    const titles = names.map((n) => 'File:' + n + '.png');
    const url = 'https://wiki.guildwars2.com/api.php?' + new URLSearchParams({
      action: 'query',
      prop: 'imageinfo',
      iiprop: 'url|size',
      iiurlwidth: '64',
      titles: titles.join('|'),
      format: 'json',
      redirects: '1',
    }).toString();

    const r = await fetch(url, {
      headers: { 'User-Agent': 'LegendaryJourney/1.0 (https://gw2-legendary-journey.vercel.app)' },
    });
    if (!r.ok) throw new Error('wiki HTTP ' + r.status);
    const d = await r.json();

    const icons = {};
    for (const p of Object.values(d.query && d.query.pages || {})) {
      const ii = p.imageinfo && p.imageinfo[0];
      if (ii && ii.thumburl) {
        const clean = String(p.title).replace(/^File:/, '').replace(/\.png$/, '');
        icons[clean] = ii.thumburl;
      }
    }

    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.status(200).json({ icons });
  } catch (e) {
    return res.status(502).json({ error: e.message || 'wiki request failed' });
  }
}