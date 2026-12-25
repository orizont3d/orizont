// The first visit's language follows the browser (ro* -> Romanian, else English); `?l=ro` or `?l=en` in the link wins (the app
// writes the visitor's own choice there). The title, the description and <html lang> follow. A file of its own, not an inline
// script, so the page's script policy (script-src 'self') keeps holding. The strings are those of scripts/seo-app.ts
// (INDEX_TITLE.ro, INDEX_DESCRIPTION.ro), kept equal by scripts/seo-app.test.ts.
(function () {
  try {
    var l = new URLSearchParams(location.search).get('l');
    if (l !== 'ro' && l !== 'en') l = /^ro\b/i.test(navigator.language || '') ? 'ro' : 'en';
    if (l !== 'ro') return;
    document.documentElement.lang = 'ro';
    document.title = 'MapTheClouds Map Stories · OpenCity: hărți 3D deschise';
    var m = document.querySelector('meta[name="description"]');
    if (m) m.setAttribute('content', 'Povești 3D pe hartă despre orașe, din date deschise. Fiecare strat are sursa și licența la vedere.');
  } catch (e) { /* the page stays English */ }
})();
