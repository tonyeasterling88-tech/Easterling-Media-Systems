import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const html = await readFile('index.html', 'utf8');
const css = await readFile('assets/home.css', 'utf8');
const sharedCss = await readFile('assets/quiet-hours.css', 'utf8');
const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? '';

function tags(source, element) {
  return source.match(new RegExp('<' + element + '\\b[^>]*>', 'gi')) ?? [];
}

function attribute(tag, name) {
  return tag.match(new RegExp('\\b' + name + '\\s*=\\s*(["\'])(.*?)\\1', 'i'))?.[2];
}

function section(id) {
  const pattern = new RegExp('<section\\b[^>]*\\bid="' + id + '"[^>]*>([\\s\\S]*?)<\\/section>');
  return main.match(pattern)?.[1] ?? '';
}

function countAttribute(name) {
  return tags(main, '[a-z][a-z0-9-]*').filter(tag => new RegExp('\\s' + name + '(?:\\s|=|>)').test(tag)).length;
}

test('home describes the pilot in search, social previews, and organization data', () => {
  const site = 'https://www.easterlingmediasystems.com/';
  const links = tags(html, 'link').filter(tag => attribute(tag, 'rel') === 'canonical');
  assert.deepEqual(links.map(tag => attribute(tag, 'href')), [site]);

  const meta = Object.fromEntries(tags(html, 'meta').map(tag => [
    attribute(tag, 'property') || attribute(tag, 'name'),
    attribute(tag, 'content'),
  ]));
  assert.match(meta.description, /30.day local marketing pilot/i);
  assert.equal(meta['og:url'], site);
  assert.equal(meta['og:type'], 'website');
  assert.equal(meta['twitter:card'], 'summary_large_image');
  assert.equal(meta['og:image'], site + 'assets/quiet-hours-cafe.webp');
  assert.equal(meta['twitter:image'], meta['og:image']);
  assert.match(meta['og:image:alt'], /café/);
  for (const key of ['og:title', 'og:description', 'twitter:title', 'twitter:description']) assert.ok(meta[key]);

  const schema = JSON.parse(html.match(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)[1]);
  assert.equal(schema['@type'], 'Organization');
  assert.equal(schema.url, site);
  assert.match(schema.name, /Easterling Media & Systems/);
});

test('pilot shows the café photograph and gives an internal inquiry path before the example', async () => {
  const firstSection = main.match(/<section\b[^>]*>([\s\S]*?)<\/section>/i)?.[1] ?? '';
  assert.match(firstSection, /30-day local marketing pilot/i);
  assert.match(firstSection, /<h1\b[^>]*>Marketing for<br\s*\/?>your <em>quiet hours\.<\/em><\/h1>/i);
  assert.match(firstSection, /href="(?:\.\/|\/)?contact\.html(?:#[\w-]+)?">Ask Tony about a pilot/);
  assert.match(firstSection, /href="#pilot">See an example/);
  const [image] = tags(firstSection, 'img');
  assert.equal(attribute(image, 'src'), 'assets/quiet-hours-cafe.webp');
  assert.match(attribute(image, 'alt'), /café table.*cappuccino.*croissant/i);
  assert.equal(attribute(image, 'width'), '1450');
  assert.equal(attribute(image, 'height'), '967');
  assert.notEqual(attribute(image, 'loading'), 'lazy');
  const imageBytes = await readFile(attribute(image, 'src'));
  assert.equal(imageBytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(imageBytes.toString('ascii', 8, 12), 'WEBP');

  const pilot = section('pilot');
  assert.match(pilot, /A Tuesday at the café/);
  assert.deepEqual([...pilot.matchAll(/<dt>([^<]+)<\/dt>/g)].map(match => match[1]), ['The hours', 'The offer', 'The measure']);
  assert.match(pilot, /same two hours before and during the 30-day pilot/);
  assert.match(pilot, /<details\b[^>]*>\s*<summary>What happens after 30 days\?<\/summary>[\s\S]*?<\/details>/);
});

test('workshop provides direct paths to four real collections', async () => {
  const links = tags(section('workshop'), 'a').map(tag => attribute(tag, 'href'));
  assert.deepEqual(links, ['builds.html', 'blogs.html', 'newsletters.html', 'nagikumo-chillfi.html#season-one']);
  for (const link of links) {
    const [file, fragment] = link.split('#');
    const destination = await readFile(file, 'utf8');
    assert.match(destination, /<main\b/i);
    if (fragment) assert.ok(destination.includes('id="' + fragment + '"'));
  }
});

test('newsletter, writing and visitor totals remain accessible under the pilot', async () => {
  for (const hook of ['data-newsletter-home-issue', 'data-newsletter-archive-status', 'data-site-total-visits', 'data-site-your-visits', 'data-site-other-visits']) {
    assert.equal(countAttribute(hook), 1, hook);
  }

  const scripts = tags(html, 'script');
  for (const filename of ['site.js', 'newsletters.js']) {
    const matches = scripts.filter(tag => (attribute(tag, 'src') || '').split('?')[0] === 'assets/' + filename);
    assert.equal(matches.length, 1, filename);
    assert.match(matches[0], /\bdefer\b/);
  }

  const issues = JSON.parse(await readFile('assets/newsletter-issues.json', 'utf8')).issues;
  const fallback = main.match(/data-newsletter-home-issue>([\s\S]*?)<\/h3>/)?.[1] ?? '';
  const url = attribute(tags(fallback, 'a')[0], 'href');
  const issue = issues.find(item => 'newsletters.html?issue=' + item.slug + '#newsletter-reader' === url);
  assert.ok(issue, 'static fallback links to an issue in the newsletter archive');
  assert.ok(fallback.includes(issue.title));
  assert.match(main, /<time datetime="\d{4}-\d{2}-\d{2}">/);
  const note = tags(main, 'a').map(tag => attribute(tag, 'href')).find(href => href.startsWith('posts/'));
  assert.ok(note);
  assert.match(await readFile(note, 'utf8'), /Build for the Next Episode/i);
});

test('semantic headings, skip target, and controls work without a homepage script', () => {
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)[1];
  const [skip] = tags(body, 'a');
  assert.equal(attribute(skip, 'href'), '#main-content');
  assert.equal(tags(html, 'main').length, 1);
  assert.equal(attribute(tags(html, 'main')[0], 'id'), 'main-content');
  assert.equal(tags(html, 'footer').length, 1);
  for (const nav of tags(html, 'nav')) assert.ok(attribute(nav, 'aria-label') || attribute(nav, 'aria-labelledby'));

  const levels = [...main.matchAll(/<h([1-6])\b/gi)].map(match => Number(match[1]));
  assert.equal(levels[0], 1);
  assert.equal(levels.filter(number => number === 1).length, 1);
  assert.ok(levels.includes(2));
  levels.slice(1).forEach((level, index) => assert.ok(level <= levels[index] + 1));

  assert.doesNotMatch(main, /\bdata-reveal\b|<section\b[^>]*\bhidden\b/);
  assert.match(sharedCss, /:focus-visible\s*\{[^}]*outline:\s*[1-9]/);
  assert.match(css, /@media\s*\(max-width:\s*680px\)\s*\{[\s\S]*?\.qh-home-hero\s*\{[^}]*grid-template-columns:\s*1fr/);
  assert.match(css, /min-height:\s*4[4-9]px/);
});
