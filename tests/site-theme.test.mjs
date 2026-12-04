import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

// These directories are served directly by GitHub Pages and copied by the Sites build.
const publicDirectories = ['.', 'blogs', 'posts', 'Newsletters'];
const siteRoot = 'https://www.easterlingmediasystems.com/';
const expectedMenus = {
  Services: ['index.html#services', 'contact.html#contact-title'],
  Workshop: ['index.html#workshop', 'builds.html', 'index.html#editorial', 'newsletters.html', 'nagikumo-chillfi.html#season-one'],
  About: ['about.html', 'blogs/how-i-built-and-published-my-first-app.html'],
  Contact: ['contact.html', 'mailto:tonyeasterlingappsdev@gmail.com'],
};

test('all public pages share the Quiet Hours masthead, navigation and accessible content link', async () => {
  for (const directory of publicDirectories) {
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
      const file = path.join(directory, entry.name);
      const html = await readFile(file, 'utf8');
      if (html.startsWith('google-site-verification:')) continue;

      const pageUrl = new URL(file.split(path.sep).join('/'), siteRoot);
      const css = [...html.matchAll(/<link\b[^>]*href="([^"]*assets\/quiet-hours\.css(?:\?[^"]+)?)"[^>]*>/g)];
      assert.equal(css.length, 1, file);
      const stylesheet = new URL(css[0][1], pageUrl);
      assert.equal(stylesheet.pathname, '/assets/quiet-hours.css', file);
      assert.ok(stylesheet.searchParams.get('v'), 'The shared CSS must have a cache version on ' + file);
      assert.match(html, /class="qh-skip" href="#main-content"/, file);
      assert.match(html, /<main\b[^>]*id="main-content"/, file);
      assert.match(html, /<footer class="qh-footer">/, file);

      const nav = html.match(/<header class="qh-mast">[\s\S]*?<nav\b[^>]*>([\s\S]*?)<\/nav>/);
      assert.ok(nav, file);
      const groups = [...nav[1].matchAll(/<details class="qh-menu" name="qh-primary">\s*<summary>([^<]+)<\/summary>\s*<ul class="qh-menu-panel">([\s\S]*?)<\/ul>\s*<\/details>/g)];
      assert.deepEqual(groups.map(group => group[1]), Object.keys(expectedMenus), file);
      for (const [, name, items] of groups) {
        const destinations = [...items.matchAll(/<a href="([^"]+)"[^>]*>\s*<strong>[^<]+<\/strong>\s*<span>[^<]+<\/span>\s*<\/a>/g)]
          .map(([, href]) => new URL(href, pageUrl).href.replace(siteRoot, ''));
        assert.deepEqual(destinations, expectedMenus[name], file + ' ' + name);
      }

      const scripts = [...html.matchAll(/<script defer src="([^"]*quiet-hours-nav\.js)"><\/script>/g)];
      assert.equal(scripts.length, 1, file);
      assert.equal(new URL(scripts[0][1], pageUrl).pathname, '/assets/quiet-hours-nav.js', file);
    }
  }
});
