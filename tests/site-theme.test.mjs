import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

// These directories are served directly by GitHub Pages and copied by the Sites build.
const publicDirectories = ['.', 'blogs', 'posts', 'Newsletters'];

test('all public pages share the Quiet Hours masthead, navigation and accessible content link', async () => {
  for (const directory of publicDirectories) {
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
      const file = path.join(directory, entry.name);
      const html = await readFile(file, 'utf8');
      if (html.startsWith('google-site-verification:')) continue;

      const css = html.match(/<link\b[^>]*href="([^"]*assets\/quiet-hours\.css)"[^>]*>/g) ?? [];
      assert.equal(css.length, 1, file);
      const stylesheet = css[0].match(/href="([^"]+)"/)[1];
      assert.equal(path.resolve(directory, stylesheet), path.resolve('assets/quiet-hours.css'), file);
      assert.match(html, /class="qh-skip" href="#main-content"/, file);
      assert.match(html, /<main\b[^>]*id="main-content"/, file);
      assert.match(html, /<footer class="qh-footer">/, file);

      const nav = html.match(/<header class="qh-mast">[\s\S]*?<nav\b[^>]*>([\s\S]*?)<\/nav>/);
      assert.ok(nav, file);
      const destinations = [...nav[1].matchAll(/href="([^"]+)"/g)].map(([, href]) => {
        const [page, fragment] = href.split('#');
        const absolute = page ? path.resolve(directory, page) : path.resolve(file);
        return path.relative('.', absolute) + (fragment ? '#' + fragment : '');
      });
      assert.deepEqual(destinations, ['index.html#services', 'index.html#workshop', 'about.html', 'contact.html'], file);
      const firstLink = nav[1].match(/<a\b[^>]*>([^<]*)<\/a>/);
      assert.equal(firstLink?.[1].trim(), 'Services', file);
    }
  }
});
