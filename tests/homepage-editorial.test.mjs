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

test('home describes local marketing in search, social previews, and organization data', () => {
  const site = 'https://www.easterlingmediasystems.com/';
  const links = tags(html, 'link').filter(tag => attribute(tag, 'rel') === 'canonical');
  assert.deepEqual(links.map(tag => attribute(tag, 'href')), [site]);

  const meta = Object.fromEntries(tags(html, 'meta').map(tag => [
    attribute(tag, 'property') || attribute(tag, 'name'),
    attribute(tag, 'content'),
  ]));
  assert.match(meta.description, /marketing services/i);
  assert.doesNotMatch(html, /\bpilots?\b|30.day/i);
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

test('home introduces marketing services with an uncaptioned photograph and a direct contact link', async () => {
  const firstSection = main.match(/<section\b[^>]*>([\s\S]*?)<\/section>/i)?.[1] ?? '';
  assert.match(firstSection, /Local business marketing/);
  assert.equal(tags(firstSection, 'figcaption').length, 0);
  assert.match(firstSection, /<h1\b[^>]*>Marketing for<br\s*\/?>your <em>quiet hours\.<\/em><\/h1>/i);
  assert.match(firstSection, /href="contact\.html">Get in touch<\/a>/);
  assert.match(firstSection, /href="#services">Explore services/);
  const [image] = tags(firstSection, 'img');
  assert.equal(attribute(image, 'src'), 'assets/quiet-hours-cafe.webp');
  assert.match(attribute(image, 'alt'), /café table.*cappuccino.*croissant/i);
  assert.equal(attribute(image, 'width'), '1450');
  assert.equal(attribute(image, 'height'), '967');
  assert.notEqual(attribute(image, 'loading'), 'lazy');
  const imageBytes = await readFile(attribute(image, 'src'));
  assert.equal(imageBytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(imageBytes.toString('ascii', 8, 12), 'WEBP');

  const services = section('services');
  assert.match(services, /Local campaign planning/);
  assert.deepEqual([...services.matchAll(/<dt>([^<]+)<\/dt>/g)].map(match => match[1]), ['Timing', 'Offer', 'Results']);
});

test('workshop projects include original media and direct links to the work', async () => {
  const projects = [...section('workshop').matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/g)];
  assert.ok(projects.length >= 2);
  for (const [, project] of projects) {
    const [preview] = tags(project, 'img');
    assert.ok(preview && attribute(preview, 'alt'));
    const asset = await readFile(attribute(preview, 'src'));
    assert.ok(asset.length > 0);
    const links = tags(project, 'a').map(tag => attribute(tag, 'href'));
    const destination = links.find(link => link.startsWith('https://'));
    const projectPage = links.find(link => link.includes('.html') && !link.startsWith('https://'));
    assert.ok(destination && projectPage, 'each example has a direct action and a project page');
    const original = await readFile(projectPage.split('#')[0], 'utf8');
    const publicLinks = tags(original, 'a').map(tag => attribute(tag, 'href')).filter(href => href?.startsWith('https://'));
    assert.ok(publicLinks.some(href => new URL(href).href === new URL(destination).href), 'direct action matches the site’s own project page');
  }
});

test('each editorial excerpt is verbatim and links to its published source', async () => {
  const editorial = section('editorial');
  const archive = JSON.parse(await readFile('assets/newsletter-issues.json', 'utf8'));
  const quotes = [...editorial.matchAll(/<blockquote cite="([^"]+)">([\s\S]*?)<\/blockquote>/g)];
  assert.ok(quotes.length >= 2);
  for (const [, href, excerpt] of quotes) {
    const url = new URL(href, 'https://www.easterlingmediasystems.com/');
    const source = url.searchParams.has('issue')
      ? archive.issues.find(issue => issue.slug === url.searchParams.get('issue'))?.html
      : await readFile(url.pathname.slice(1), 'utf8');
    assert.ok(source, 'published source exists');
    const paragraphs = [...excerpt.matchAll(/<p>([^<]+)<\/p>/g)].map(match => match[1]);
    assert.ok(paragraphs.length > 0);
    for (const paragraph of paragraphs) assert.ok(source.includes(paragraph), 'quotation matches source');
    assert.ok(editorial.includes('href="' + href + '"'), 'reader can continue into the same piece');
  }
  assert.ok(editorial.includes('href="newsletters.html#newsletter-reader"'));
  assert.equal(countAttribute('data-newsletter-archive-status'), 0);
  for (const metric of ['data-site-total-visits', 'data-site-your-visits', 'data-site-other-visits']) {
    assert.equal(countAttribute(metric), 1, metric);
  }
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
