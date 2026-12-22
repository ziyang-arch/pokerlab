/* Visitor statistics with GoatCounter (https://www.goatcounter.com).

   GoatCounter sets no cookies and stores no IP addresses or other personal data, so the page needs
   no consent banner. It counts one pageview per visit (with referrer, country, browser and screen
   size) and the events below. The dashboard is at https://<CODE>.goatcounter.com.

   Events are observed here, from clicks and form submits on the page, so app.js and tourney.js need
   no changes. Each event is counted once per page load, so the numbers read as "visits that did X":
     view/tourney           opened the tournament tab (or arrived on #tourney)
     train/answer-1|10|50   answered 1, 10 or 50 quiz spots in this visit
     tourney/start          started a tournament challenge
     tourney/answer-1|10|50 acted 1, 10 or 50 times in a tournament in this visit
     lang/en|zh             switched the language
     mistakes/export|import, sync/connect, link/issue, link/home

   Only the public site counts: a local copy, a fork's Pages site or a file:// page sends nothing.
   To leave your own visits out, open https://ziyang-arch.github.io/pokerlab/#toggle-goatcounter
   once in each browser you use (it sets a flag in that browser's localStorage). */
(function () {
  'use strict';
  const CODE = 'pokerlab'; // the site code chosen when signing up at goatcounter.com
  const HOST = 'ziyang-arch.github.io';
  if (location.hostname !== HOST) return;

  const queue = [];
  const sent = new Set();
  function send(name) {
    const gc = window.goatcounter;
    if (gc && gc.count) gc.count({ path: name, title: name, event: true });
    else queue.push(name);
  }
  function once(name) {
    if (sent.has(name)) return;
    sent.add(name);
    send(name);
  }

  // Fetched only after the page has loaded, so a slow or blocked counter (some networks block it,
  // and a dropped connection can hang for a minute) never delays the trainer or its loading
  // indicator. If it never loads, the queued events are simply dropped and the page works as usual.
  function inject() {
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://gc.zgo.at/count.js';
    s.dataset.goatcounter = `https://${CODE}.goatcounter.com/count`;
    s.onload = () => { queue.splice(0).forEach(send); };
    document.head.appendChild(s);
  }
  if (document.readyState === 'complete') inject();
  else window.addEventListener('load', inject, { once: true });

  const ACTS = new Set(['fold', 'check', 'call', 'bet', 'raise']);
  const MILESTONES = [1, 10, 50];
  const answers = { train: 0, tourney: 0 };
  function answered(where) {
    answers[where] += 1;
    if (MILESTONES.includes(answers[where])) once(`${where}/answer-${answers[where]}`);
  }

  if (location.hash === '#tourney') once('view/tourney');

  // Capture phase: the app's own handlers may re-render and detach the clicked button.
  document.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target : null;
    if (!el) return;
    const tab = el.closest('[data-view]');
    if (tab) { if (tab.dataset.view === 'tourney') once('view/tourney'); return; }
    const act = el.closest('[data-act]');
    if (act) {
      const a = act.dataset.act;
      if (ACTS.has(a)) answered('train');
      else if (a === 'export-mistakes') once('mistakes/export');
      else if (a === 'import-mistakes') once('mistakes/import');
      else if (a === 'sync-connect') once('sync/connect');
      return;
    }
    const tact = el.closest('[data-tact]');
    if (tact) {
      const a = tact.dataset.tact;
      if (ACTS.has(a)) answered('tourney');
      else if (a === 'start') once('tourney/start');
      return;
    }
    if (el.closest('#lang')) {
      // The label shows the language the click switches to.
      once(el.closest('#lang').textContent.trim().toLowerCase().startsWith('en') ? 'lang/en' : 'lang/zh');
      return;
    }
    if (el.closest('#issue')) once('link/issue');
    else if (el.closest('#home')) once('link/home');
  }, true);

  document.addEventListener('submit', (e) => {
    if (e.target.id === 'custom') answered('train');
    else if (e.target.id === 't-custom') answered('tourney');
  }, true);
})();
