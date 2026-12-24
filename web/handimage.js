/* One hand as a picture (分享图), for chat groups where a picture says more than a link: the stakes and the result, your
   cards and the board, the action street by street, the hands shown down and your decisions with their grades. Drawn on a
   canvas in the browser, in the light colours whatever the page's. Like a link, it names nobody: seats go by position and
   you are Hero. Uses app.js's and tourney.js's words (actText, gNames); called by web/hands.js. */
'use strict';

const HI = {
  W: 1080, pad: 56, bg: '#fcfaf8', ink: '#352f2a', muted: '#7a7067', line: '#dfd8d1', accent: '#a6634b', hero: '#f6ebe4', chip: '#f3eee8',
  win: '#4d7a35', lose: '#b0382b', suit: { s: '#2a2420', h: '#c0392b', d: '#3d6a9e', c: '#3f7d4a' },
  font: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif',
};
// r: a hand's row (web/hands.js mhRow). Returns the picture as a PNG data URL.
function handImage(r) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  canvas.width = HI.W; canvas.height = 10;
  canvas.height = Math.ceil(hiPaint(g, r)); // (painted once to find its height, then again on a canvas that tall)
  g.fillStyle = HI.bg; g.fillRect(0, 0, HI.W, canvas.height);
  hiPaint(g, r);
  return canvas.toDataURL('image/png');
}

function hiPaint(g, r) {
  const { rec, a } = r;
  const h = HandHistory.toLibrary(rec);
  const names = positions(rec.p.length);
  const right = HI.W - HI.pad;
  let y = HI.pad;
  const text = (s, x, size, { color = HI.ink, bold = false, align = 'left', max = right - HI.pad } = {}) => { // (max: squeezed to fit)
    g.font = `${bold ? 700 : 400} ${size}px ${HI.font}`;
    g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle';
    g.fillText(s, x, y, max);
    return g.measureText(s).width;
  };
  const box = (x, top, w, tall, rad, fill, stroke) => {
    g.beginPath();
    if (g.roundRect) g.roundRect(x, top, w, tall, rad); else g.rect(x, top, w, tall); // (older in-app browsers: square corners)
    g.fillStyle = fill; g.fill();
    g.strokeStyle = stroke; g.lineWidth = 2; g.stroke();
  };
  const cards = (cs, x, w) => cs.forEach((c, i) => {
    const left = x + i * (w + 12);
    box(left, y, w, w * 1.38, 12, '#fffdfb', '#d3c7ba');
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = HI.suit[c[1]];
    g.font = `800 ${w * 0.5}px ${HI.font}`; g.fillText(c[0] === 'T' ? '10' : c[0], left + w / 2, y + w * 0.44);
    g.font = `${w * 0.5}px ${HI.font}`; g.fillText(SUIT[c[1]], left + w / 2, y + w * 0.98);
  });
  // chips in a row, on to the next line where they do not fit: [words, Hero's]
  const chips = (list) => {
    let x = HI.pad;
    for (const [s, mine] of list) {
      g.font = `${mine ? 700 : 400} 32px ${HI.font}`;
      const w = g.measureText(s).width + 32;
      if (x + w > right && x > HI.pad) { x = HI.pad; y += 66; }
      box(x, y, w, 54, 12, mine ? HI.hero : HI.chip, mine ? HI.accent : HI.line);
      g.fillStyle = HI.ink; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(s, x + 16, y + 28);
      x += w + 12;
    }
    y += 54 + 26;
  };
  const rule = () => { g.fillStyle = HI.line; g.fillRect(HI.pad, y, right - HI.pad, 2); y += 30; };
  const who = (s) => (s === rec.hero ? 'Hero' : names[s]);

  y += 26;
  const w = text(mhBb(r.net), right, 60, { color: r.net < 0 ? HI.lose : HI.win, bold: true, align: 'right' });
  text([mhStakes(rec), t('mhSeats', { n: rec.p.length }), `Hero: ${names[rec.hero]}`].join(' · '), HI.pad, 34, { color: HI.muted, max: right - HI.pad - w - 30 });
  y += 58;
  cards(split(rec.h[rec.hero]), HI.pad, 120);
  cards(split(rec.b), HI.pad + 308, 120);
  y += 166 + 40;

  let pot = h.bl.reduce((x, b, s) => x + Math.min(b, h.s[s]) + h.dead[s], 0);
  for (let st = 0; st < 4; st++) {
    const acts = h.a.filter((x) => x[1] === st);
    if (!acts.length) continue;
    rule();
    y += 8;
    text(t(`street${st}`), HI.pad, 34, { bold: true });
    text(`${t('pot')} ${bb(pot)}`, right, 30, { color: HI.muted, align: 'right' });
    y += 34;
    const list = [];
    acts.forEach((x, i) => { // (folds one after another share a chip, as in the page's action line)
      const last = list[list.length - 1];
      if (x[2] === 'f' && x[0] !== rec.hero && i && acts[i - 1][2] === 'f' && acts[i - 1][0] !== rec.hero) {
        last[0] = `${last[0].slice(0, -t('foldMany').length - 1)} ${names[x[0]]} ${t('foldMany')}`;
      } else list.push([`${who(x[0])} ${x[2] === 'f' ? t('foldMany') : actText(x)}`, x[0] === rec.hero]);
      pot += x[3];
    });
    chips(list);
  }
  if (h.sd.length) {
    rule(); y += 8;
    text(t('showdown'), HI.pad, 34, { bold: true });
    y += 34;
    chips(h.sd.map(([s, cat, top]) => [`${who(s)} ${split(rec.h[s]).map(cardText).join(' ')} · ${hcText(cat, top)}`, s === rec.hero]));
  }
  if (r.ds.length) {
    rule(); y += 8;
    text(t('mhHeroMoves'), HI.pad, 34, { bold: true });
    y += 54;
    for (const { d, dd, g: grade } of r.ds) {
      text(`${t(`street${d.st}`)} · ${actName(dd.you)}`, HI.pad, 32);
      const good = grade && (grade.grade === 'best' || grade.grade === 'good');
      text(grade ? `${GRADE_MARK[grade.grade] || ''} ${t('gNames')[grade.grade]}${a.scope === 'approx' ? ` (${t('mhApprox')})` : ''}`.trim() : t('mhNotGraded'), right, 32,
        { align: 'right', bold: !!grade, color: !grade ? HI.muted : good ? HI.win : HI.lose });
      y += 50;
    }
    y += 6;
  }
  if (rec.rit) { rule(); y += 8; text(t('mhRit'), HI.pad, 28, { color: HI.muted }); y += 34; }
  rule(); y += 8;
  text(t('title'), HI.pad, 30, { color: HI.muted });
  text(SITE_URL.replace(/^https:\/\/|\/$/g, ''), right, 30, { color: HI.accent, align: 'right' });
  return y + 26 + HI.pad / 2;
}
