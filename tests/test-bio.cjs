const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function checkHeroLayout(page, label) {
  const layout = await page.evaluate(() => {
    const compact = document.body.classList.contains('is-compact-hero');
    const stacked = document.body.classList.contains('is-footer-stacked');
    const rect = selector => {
      const bounds = document.querySelector(selector).getBoundingClientRect();
      return { top: bounds.top, bottom: bounds.bottom, left: bounds.left, right: bounds.right };
    };
    const textOverflow = [];
    for (const selector of ['.footer-bio', '.footer-email', '.footer-copy', '.footer-right > span', '#caption-subtitle', '#caption-credit', '.hero-contact > p', '.hero-links', '.contact-email']) {
      const element = document.querySelector(selector);
      const bounds = !compact && selector.startsWith('#caption-')
        ? { left: document.querySelector('.site-header').getBoundingClientRect().left,
          right: document.querySelector('.site-header').getBoundingClientRect().right }
        : element.getBoundingClientRect();
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.textContent.trim() || getComputedStyle(node.parentElement).visibility === 'hidden') continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        if ([...range.getClientRects()].some(line => line.left < bounds.left - 1 || line.right > bounds.right + 1)) {
          textOverflow.push(selector);
        }
      }
    }
    const lines = [...document.querySelectorAll('.caption-line')]
      .filter(line => getComputedStyle(line).display !== 'none');
    const heroContact = document.querySelector('.hero-contact');
    const services = heroContact.querySelector('p');
    const serviceTextNodes = [...services.childNodes].filter(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
    const serviceWrapped = serviceTextNodes.some(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getClientRects().length !== 1;
    });
    const contactFontSize = parseFloat(getComputedStyle(heroContact).fontSize);
    const expectedDetailFontSize = Math.min(
      contactFontSize * .8,
      innerWidth * .0148,
      innerWidth / innerHeight < 16 / 9 || innerHeight <= 600 ? innerHeight * .026 : Infinity
    );
    return {
      compact,
      stacked,
      caption: rect('.caption'),
      captionContentBottom: lines.at(-1).getBoundingClientRect().bottom,
      captionReservedBottom: rect('.caption').top + 3 * parseFloat(getComputedStyle(document.querySelector('.caption')).lineHeight),
      track: rect('.project-track'),
      bio: rect('.footer-bio'),
      email: rect('.footer-email'),
      credit: rect('.footer-right > span'),
      copy: rect('.footer-copy'),
      header: rect('.site-header'),
      services: rect('.hero-contact > p'),
      servicesTextLeft: document.querySelector('.hero-contact > p strong').getBoundingClientRect().left,
      contactEmail: rect('.contact-email'),
      links: rect('.hero-links'),
      cv: rect('.contact-cv'),
      contact: rect('.hero-contact'),
      footer: rect('.site-footer'),
      contactVisible: document.querySelector('.hero-contact').classList.contains('is-visible'),
      serviceFontSize: parseFloat(getComputedStyle(services).fontSize),
      linkFontSize: parseFloat(getComputedStyle(heroContact.querySelector('.hero-links')).fontSize),
      expectedDetailFontSize,
      serviceWrapped,
      scrollY,
      height: innerHeight,
      width: innerWidth,
      textOverflow
    };
  });
  assert.ok(layout.caption.top + layout.scrollY >= layout.header.bottom + 23, `${label}: header clearance`);
  assert.ok(Math.abs(layout.copy.right - layout.header.right) < .1, `${label}: copyright stays at right edge`);
  assert.ok(layout.bio.right < layout.email.left, `${label}: bio/email clearance`);
  assert.ok(Math.abs(layout.servicesTextLeft - layout.services.left) < .1, `${label}: services align to left edge`);
  assert.ok(Math.abs((layout.cv.left + layout.cv.right) / 2 - (layout.links.left + layout.links.right) / 2) < .1,
    `${label}: curriculum link centered in its column`);
  assert.ok(Math.abs(layout.serviceFontSize - layout.expectedDetailFontSize) < .1, `${label}: responsive services font`);
  assert.ok(Math.abs(layout.serviceFontSize - layout.linkFontSize) < .1, `${label}: matching column font sizes`);
  assert.equal(layout.serviceWrapped, false, `${label}: service lines stay unwrapped`);
  assert.deepEqual(layout.textOverflow, [], `${label}: text must stay inside its column`);
  if (layout.compact) {
    assert.ok(Math.abs(layout.track.top - layout.caption.bottom - 72) < .1, `${label}: caption gap`);
    assert.ok(Math.abs(layout.bio.top - layout.track.bottom - 72) < .1, `${label}: bio gap`);
  } else {
    assert.ok(Math.abs(layout.caption.top - layout.height * .4) < .1, `${label}: original fullscreen caption position`);
    assert.ok(Math.abs((layout.track.top - layout.captionReservedBottom) - (layout.bio.top - layout.track.bottom)) < .1,
      `${label}: fullscreen project centering below reserved caption space: ${JSON.stringify(layout)}`);
  }
  if (layout.stacked) {
    assert.ok(Math.abs(layout.email.top - layout.bio.top) < .1, `${label}: email/bio alignment`);
    assert.ok(Math.abs(layout.email.right - layout.copy.right) < .1, `${label}: email/copyright right alignment`);
    assert.ok(Math.abs(layout.credit.right - layout.copy.right) < .1, `${label}: type credit/copyright right alignment`);
    assert.ok(layout.email.bottom + 7 <= layout.credit.top, `${label}: email/type credit clearance`);
    assert.ok(layout.credit.bottom + 7 <= layout.copy.top, `${label}: type credit/copyright clearance`);
    assert.ok(Math.abs((layout.credit.top - layout.email.bottom) - (layout.copy.top - layout.credit.bottom)) < .1,
      `${label}: equal vertical gaps in right column`);
  } else {
    const emailRatio = layout.width / layout.height < 16 / 9 ? .44 : .5;
    const expectedEmailLeft = layout.header.left + (layout.header.right - layout.header.left) * emailRatio;
    assert.ok(Math.abs(layout.email.left - expectedEmailLeft) < .1, `${label}: original fullscreen email position`);
    assert.ok(Math.abs(layout.email.bottom - layout.copy.bottom) < .1, `${label}: original fullscreen footer baseline`);
    assert.ok(layout.email.right + 15 <= layout.credit.left, `${label}: horizontal footer clearance`);
  }
  if (layout.contactVisible) {
    assert.ok(layout.links.left >= layout.contactEmail.right,
      `${label}: email/link clearance: ${JSON.stringify({ email: layout.contactEmail, links: layout.links, services: layout.services })}`);
    assert.ok(layout.services.left >= layout.links.right,
      `${label}: link/services clearance: ${JSON.stringify({ email: layout.contactEmail, links: layout.links, services: layout.services })}`);
    assert.ok(Math.abs((layout.cv.left - layout.contactEmail.right) - (layout.services.left - layout.cv.right)) < .1,
      `${label}: curriculum is centered between email and services`);
    if (layout.compact) {
      assert.ok(layout.contact.top >= layout.track.bottom - 1, `${label}: compact contact follows artwork`);
      assert.ok(layout.contact.bottom <= layout.footer.top + 1, `${label}: compact contact clears footer`);
    } else {
      const gapAbove = layout.contact.top - layout.header.bottom;
      const gapBelow = layout.caption.top - layout.contact.bottom;
      assert.ok(gapBelow >= 7, `${label}: contact/caption clearance`);
      assert.ok(Math.abs(gapAbove - gapBelow) < 1, `${label}: balanced contact spacing`);
    }
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.setViewportSize({ width: 1512, height: 982 });
  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
  await page.evaluate(() => { sessionStorage.removeItem('portfolio-crane-dismissed'); });
  await page.reload({ waitUntil: 'networkidle' });

  const cvLink = page.locator('[data-cv-download]');
  assert.equal(await cvLink.getAttribute('href'), '/CV_ENG_AndreaPintauro.pdf');
  assert.equal(await cvLink.getAttribute('download'), 'CV_ENG_AndreaPintauro.pdf');
  await page.locator('[data-language="it"]').dispatchEvent('click');
  assert.equal(await cvLink.getAttribute('href'), '/CV_AndreaPintauro.pdf');
  assert.equal(await cvLink.getAttribute('download'), 'CV_AndreaPintauro.pdf');
  await page.locator('[data-language="en"]').dispatchEvent('click');
  for (const filename of ['CV_AndreaPintauro.pdf', 'CV_ENG_AndreaPintauro.pdf']) {
    const response = await page.request.get(`http://127.0.0.1:4173/${filename}`);
    assert.equal(response.status(), 200);
    assert.match(response.headers()['content-type'], /^application\/pdf/);
    assert.equal((await response.body()).subarray(0, 5).toString(), '%PDF-');
  }
  assert.equal(await page.locator('.hero-links a[href="https://www.instagram.com/pintaunita/"]').count(), 1);
  assert.equal(await page.locator('.hero-links a[href="https://www.are.na/andrea-pintauro"]').count(), 1);
  assert.equal(await page.locator('.hero-links a[href="https://www.linkedin.com/in/andrea-pintauro-57a18925a"]').count(), 1);

  await page.goto('http://127.0.0.1:4173/projects/humh');
  assert.equal(await page.locator('.detail-gallery figure').count(), 10);
  assert.equal(await page.locator('.detail-gallery img[src*="Project-Humh-03.webp"]').count(), 0);
  const humhPanoramaImage = page.locator('.detail-gallery img[src*="Project-Humh-04.webp"]');
  await humhPanoramaImage.scrollIntoViewIfNeeded();
  const humhImage = await humhPanoramaImage.evaluate(async image => {
    await image.decode();
    return { src: image.src, width: image.naturalWidth, height: image.naturalHeight };
  });
  assert.equal(new URL(humhImage.src).pathname, '/assets/media/Project-Humh-04.webp');
  assert.equal(new URL(humhImage.src).search, '?v=20261129');
  assert.equal(humhImage.width, 14999);
  assert.equal(humhImage.height, 1373);
  await page.goto('http://127.0.0.1:4173/');

  // Check desktop bio
  const desktopBio = await page.locator('.footer-bio-name').evaluate(el => ({
    display: getComputedStyle(el).display,
    text: el.textContent,
    visible: el.getBoundingClientRect().width > 0
  }));

  // Try scrolling down on hero - should NOT trigger list view
  const beforeScroll = await page.locator('.stage').getAttribute('data-view');
  await page.mouse.move(750, 500);
  await page.mouse.wheel(0, 50);
  await page.waitForTimeout(500);
  const afterScroll = await page.locator('.stage').getAttribute('data-view');

  // Now click browse list
  await page.mouse.wheel(0, 1200);
  await page.waitForFunction(() => !document.querySelector('#crane-header'));
  await page.locator('#browse-toggle').click();
  await page.waitForTimeout(500);
  const afterClick = await page.locator('.stage').getAttribute('data-view');

  console.log(JSON.stringify({ desktopBio, beforeScroll, afterScroll, afterClick }, null, 2));

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('http://127.0.0.1:4173/');
  await page.evaluate(() => document.fonts.ready);
  const logo = page.locator('.header-resource img');
  await logo.evaluate(image => image.decode());
  assert.match(await logo.getAttribute('src'), /^https:\/\/mediaz\.andreapintauro\.com\/media\/Risorsa%205\.svg$/);

  for (const [width, height] of [[1512, 982], [1512, 801], [1512, 800], [1512, 600], [1366, 768], [1201, 801], [1200, 801], [1201, 700], [1200, 700], [1100, 600], [1024, 600], [1023, 600], [900, 768], [900, 500], [781, 982], [781, 600], [1740, 360], [1920, 700], [1920, 1080], [2560, 1080]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    await checkHeroLayout(page, `${width}x${height}`);
  }
  for (const [width, height, stacked] of [[1200, 982, false], [1150, 982, true], [1512, 700, false]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    assert.equal(await page.locator('body').evaluate(body => body.classList.contains('is-footer-stacked')), stacked,
      `${width}x${height}: stack footer only when horizontal space requires it`);
  }

  const slugs = await page.locator('.project-card').evaluateAll(cards => cards.map(card => card.dataset.slug));
  for (const [width, height] of [[781, 400], [900, 500], [1201, 801], [1512, 982], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    for (const language of ['en', 'it']) {
      await page.locator(`[data-language="${language}"]`).click();
      let reference;
      for (const slug of slugs) {
        await page.locator(`.project-card[data-slug="${slug}"]`).dispatchEvent('pointerenter');
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const layout = await page.evaluate(() => {
          const caption = document.querySelector('.caption').getBoundingClientRect();
          const track = document.querySelector('.project-track').getBoundingClientRect();
          const lines = [...document.querySelectorAll('.caption-line')]
            .filter(line => getComputedStyle(line).display !== 'none');
          return { captionTop: caption.top, captionBottom: caption.bottom, trackTop: track.top,
            contentBottom: lines.at(-1).getBoundingClientRect().bottom };
        });
        if (!reference) reference = layout;
        assert.ok(Math.abs(layout.captionTop - reference.captionTop) < .1, `${language}/${slug}/${width}: stationary caption`);
        assert.ok(Math.abs(layout.trackTop - reference.trackTop) < .1, `${language}/${slug}/${width}: stationary artwork`);
        if (await page.locator('body').evaluate(body => body.classList.contains('is-compact-hero'))) {
          assert.ok(layout.contentBottom <= layout.captionBottom + .1, `${language}/${slug}/${width}: caption fits reserved space`);
        }
      }
    }
  }
  for (const language of ['en', 'it']) {
    await page.locator(`[data-language="${language}"]`).click();
    for (const [width, height] of [[781, 400], [1024, 600], [1512, 360]]) {
      await page.setViewportSize({ width, height });
      for (const slug of slugs) {
        await page.locator(`.project-card[data-slug="${slug}"]`).dispatchEvent('pointerenter');
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await checkHeroLayout(page, `${language}/${slug}/${width}x${height}`);
      }
    }
  }
  await page.locator('[data-language="en"]').click();

  for (const language of ['en', 'it']) {
    for (const [width, height] of [[781, 600], [900, 500], [1024, 600], [1366, 768], [1512, 982], [1740, 360], [1920, 1080]]) {
      await page.reload({ waitUntil: 'networkidle' });
      await page.setViewportSize({ width, height });
      if (language === 'it') await page.locator('[data-language="it"]').click();
      await page.waitForTimeout(100);
      const baseline = await page.evaluate(() => ({
        height: document.documentElement.scrollHeight,
        compact: document.body.classList.contains('is-compact-hero')
      }));
      await page.locator('#contact-toggle').click();
      if (language === 'it') {
        assert.equal(await cvLink.textContent(), 'Scarica il mio curriculum');
      }
      await page.waitForTimeout(700);
      await checkHeroLayout(page, `contact/${language}/${width}x${height}`);
      const visible = await page.evaluate(() => ({
        height: document.documentElement.scrollHeight,
        compact: document.body.classList.contains('is-compact-hero')
      }));
      assert.ok(visible.height <= baseline.height + 1, `contact/${language}/${width}x${height}: no added page height`);
    }
  }

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await page.setViewportSize({ width: 1512, height: 982 });
  const captionTop = await page.locator('.caption').evaluate(el => el.getBoundingClientRect().top);
  await page.locator('.project-card[data-slug="humh"]').dispatchEvent('pointerenter');
  await page.waitForTimeout(100);
  assert.ok(Math.abs(await page.locator('.caption').evaluate(el => el.getBoundingClientRect().top) - captionTop) < .1,
    'animated caption stays stationary while changing projects');
  for (const [width, height] of [[1024, 420], [900, 600], [1512, 982]]) {
    await page.setViewportSize({ width, height });
    await page.locator('.project-card[data-slug="humh"]').dispatchEvent('pointerenter');
    await page.waitForTimeout(600);
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await checkHeroLayout(page, `animated/scrolled/${width}x${height}`);
  }
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.emulateMedia({ reducedMotion: 'reduce' });

  await page.setViewportSize({ width: 900, height: 768 });
  await page.locator('[data-language="it"]').click();
  await page.waitForTimeout(100);
  const translatedClearance = await page.evaluate(() =>
    document.querySelector('.hero-contact > p').getBoundingClientRect().left
      - document.querySelector('.contact-email').getBoundingClientRect().right
  );
  assert.ok(translatedClearance >= 0, 'Italian services/email clearance');
  await page.locator('[data-language="en"]').click();

  await page.locator('#browse-toggle').click();
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.site-footer').evaluate(el => getComputedStyle(el).position), 'fixed');
  assert.equal(await page.locator('.caption').evaluate(el => getComputedStyle(el).position), 'fixed');
  for (const [width, height] of [[781, 600], [900, 768], [1200, 800], [1512, 982], [1920, 1080], [2560, 1080]]) {
    await page.setViewportSize({ width, height });
    for (const progress of [0, .5, 1]) {
      await page.evaluate(progress => scrollTo({ top: (document.documentElement.scrollHeight - innerHeight) * progress, behavior: 'instant' }), progress);
      const positions = await page.evaluate(() => {
        const bounds = selector => document.querySelector(selector).getBoundingClientRect();
        const email = bounds('.footer-email');
        const bio = bounds('.footer-bio');
        const track = bounds('.project-track');
        const header = bounds('.site-header');
        return { emailLeft: email.left, emailRight: email.right, emailBottom: email.bottom,
          bioTop: bio.top, trackLeft: track.left, headerLeft: header.left };
      });
      assert.ok(Math.abs(positions.emailLeft - positions.headerLeft) < .1, `${width}: list email left aligned`);
      assert.ok(positions.emailRight + 16 <= positions.trackLeft, `${width}: list email clears scrolling artwork`);
      assert.ok(positions.emailBottom + 11 <= positions.bioTop, `${width}: list email clears bio`);
    }
  }
  await page.goto('http://127.0.0.1:4173/projects/dish-list');
  assert.equal(await page.locator('.site-footer').evaluate(el => getComputedStyle(el).position), 'fixed');

  for (const width of [900, 1512, 1920]) {
    await page.setViewportSize({ width, height: 982 });
    const measurements = [];
    for (const slug of ['humh', 'food-route']) {
      await page.goto(`http://127.0.0.1:4173/projects/${slug}`);
      await page.locator('.detail-gallery figure:last-child').scrollIntoViewIfNeeded();
      await page.waitForFunction(() => document.querySelector('.detail-gallery figure:last-child').classList.contains('is-revealed'));
      await page.waitForTimeout(100);
      measurements.push(await page.locator('.detail-gallery figure:last-child').evaluate(figure => {
        const image = figure.querySelector('img').getBoundingClientRect();
        const previous = figure.previousElementSibling.getBoundingClientRect();
        return { width: image.width, height: image.height, gap: image.top - previous.bottom };
      }));
    }
    for (const dimension of ['width', 'height']) {
      assert.ok(Math.abs(measurements[0][dimension] * 2.25 - measurements[1][dimension]) < .1,
        `${width}: Food Route final artwork ${dimension} is 125% larger than Humh`);
    }
    assert.ok(Math.abs(measurements[0].gap - measurements[1].gap) < .1,
      `${width}: Food Route and Humh final artwork gap`);
  }

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const width of [900, 1512, 1920]) {
    await page.setViewportSize({ width, height: 982 });
    await page.goto('http://127.0.0.1:4173/projects/food-route');
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await page.waitForFunction(() => document.querySelector('.detail-gallery figure:last-child').classList.contains('is-revealed'));
    await page.waitForTimeout(1100);
    const gap = await page.locator('.detail-gallery figure:last-child').evaluate(figure =>
      figure.querySelector('img').getBoundingClientRect().top
        - figure.previousElementSibling.querySelector('img').getBoundingClientRect().bottom
    );
    assert.ok(Math.abs(gap - 20) < 1, `${width}: Food Route visible gap after panorama: ${gap}px`);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://127.0.0.1:4173/');
  const mobile = await page.evaluate(() => {
    const header = document.querySelector('.mobile-bio-header').getBoundingClientRect();
    const heading = document.querySelector('.mobile-footer-heading').getBoundingClientRect();
    const email = document.querySelector('.footer-email');
    const bio = document.querySelector('.footer-bio').getBoundingClientRect();
    const copy = document.querySelector('.footer-copy').getBoundingClientRect();
    return {
      headingBottom: heading.bottom,
      headerTop: header.top,
      headerBottom: header.bottom,
      emailTop: email.getBoundingClientRect().top,
      emailBottom: email.getBoundingClientRect().bottom,
      bioTop: bio.top,
      bioBottom: bio.bottom,
      emailSize: parseFloat(getComputedStyle(email).fontSize),
      headingSize: parseFloat(getComputedStyle(document.querySelector('.mobile-footer-heading')).fontSize),
      socialSize: parseFloat(getComputedStyle(document.querySelector('.mobile-social-links')).fontSize),
      bioSize: parseFloat(getComputedStyle(document.querySelector('.footer-bio')).fontSize),
      copyCenter: (copy.left + copy.right) / 2,
      headerLogo: document.querySelector('.header-resource img').dataset.assetSource,
      headerLogoDisplay: getComputedStyle(document.querySelector('.header-resource')).display,
      headerLogoHeight: document.querySelector('.header-resource').getBoundingClientRect().height,
      headerNavSize: parseFloat(getComputedStyle(document.querySelector('.site-nav')).fontSize),
      mobileNameDisplay: getComputedStyle(document.querySelector('.site-name')).display,
      bioLogo: document.querySelector('.mobile-bio-header').getAttribute('src'),
      socialTop: document.querySelector('.mobile-social-links').getBoundingClientRect().top,
      socialBottom: document.querySelector('.mobile-social-links').getBoundingClientRect().bottom,
      socialLinks: [...document.querySelectorAll('.mobile-social-links a')].map(link => {
        const bounds = link.getBoundingClientRect();
        return { left: bounds.left, right: bounds.right, center: (bounds.left + bounds.right) / 2 };
      }),
      projectBottom: document.querySelector('.project-track').getBoundingClientRect().bottom,
      contactTop: heading.top
    };
  });
  assert.ok(mobile.headingBottom < mobile.emailTop && mobile.emailBottom < mobile.headerTop
    && mobile.headerBottom < mobile.socialTop && mobile.socialBottom < mobile.bioTop,
    'Mobile contact, logo, social links and bio appear in order');
  assert.equal(mobile.emailSize, mobile.socialSize, 'Mobile email matches social link size');
  assert.equal(mobile.headingSize, mobile.socialSize, 'Mobile heading matches social link size');
  assert.ok(Math.abs(mobile.socialLinks[0].left - 16) < 1, 'Are.na is aligned to the left');
  assert.ok(Math.abs(mobile.socialLinks[1].center - 195) < 1, 'Instagram is centered');
  assert.ok(Math.abs(mobile.socialLinks[2].right - 374) < 1, 'LinkedIn is aligned to the right');
  assert.ok(Math.abs(mobile.copyCenter - 195) < 1, 'Mobile copyright remains centered');
  assert.equal(mobile.headerLogo, 'assets/media/Risorsa 5.svg');
  assert.equal(mobile.headerLogoDisplay, 'block');
  assert.ok(Math.abs(mobile.headerLogoHeight - mobile.headerNavSize * 3.15) < .1,
    'Mobile header logo is 80% larger than before');
  assert.equal(mobile.mobileNameDisplay, 'none');
  assert.equal(mobile.bioLogo, '/assets/media/Risorsa%204.svg');
  assert.ok(mobile.socialTop >= mobile.projectBottom, 'Mobile social links appear below projects');
  assert.equal(await page.locator('.mobile-social-links a').count(), 3,
    'Mobile social links contain only the three social profiles, without a CV download');
  for (const href of [
    'https://www.are.na/andrea-pintauro',
    'https://www.instagram.com/pintaunita/',
    'https://www.linkedin.com/in/andrea-pintauro-57a18925a'
  ]) {
    assert.equal(await page.locator(`.mobile-social-links a[href="${href}"]`).count(), 1,
      `Mobile social link ${href}`);
  }
  await page.locator('[data-language="it"]').dispatchEvent('click');
  assert.equal(await page.locator('.mobile-social-links').getAttribute('aria-label'), 'Link social');
  await page.locator('[data-language="en"]').dispatchEvent('click');
  assert.equal(await page.locator('.mobile-social-links').getAttribute('aria-label'), 'Social links');
  await page.setViewportSize({ width: 781, height: 844 });
  assert.equal(await page.locator('.mobile-social-links').evaluate(el => getComputedStyle(el).display),
    'none', 'Mobile social links stay hidden on desktop');

  for (const width of [320, 375, 640, 641, 780]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(100);
    const sizes = await page.evaluate(() => {
      const email = document.querySelector('.footer-email');
      return {
        email: parseFloat(getComputedStyle(email).fontSize),
        heading: parseFloat(getComputedStyle(document.querySelector('.mobile-footer-heading')).fontSize),
        social: parseFloat(getComputedStyle(document.querySelector('.mobile-social-links')).fontSize),
        bio: parseFloat(getComputedStyle(document.querySelector('.footer-bio')).fontSize),
        overflow: email.scrollWidth > email.clientWidth,
        socialDisplay: getComputedStyle(document.querySelector('.mobile-social-links')).display,
        socialOverflow: document.querySelector('.mobile-social-links').scrollWidth
          > document.querySelector('.mobile-social-links').clientWidth
      };
    });
    assert.equal(sizes.heading, sizes.email, `${width}: heading and email match`);
    assert.equal(sizes.heading, sizes.social, `${width}: contact and social links share a size`);
    assert.equal(sizes.overflow, false, `${width}: email fits`);
    assert.equal(sizes.socialDisplay, width <= 640 ? 'grid' : 'flex',
      `${width}: mobile social links are visible`);
    assert.equal(sizes.socialOverflow, false, `${width}: mobile social links fit`);
    if (width <= 640) {
      const positions = await page.locator('.mobile-social-links').evaluate(nav => {
        const bounds = nav.getBoundingClientRect();
        return {
          left: bounds.left,
          right: bounds.right,
          center: (bounds.left + bounds.right) / 2,
          links: [...nav.querySelectorAll('a')].map(link => {
            const linkBounds = link.getBoundingClientRect();
            return { left: linkBounds.left, right: linkBounds.right, center: (linkBounds.left + linkBounds.right) / 2 };
          })
        };
      });
      assert.ok(Math.abs(positions.links[0].left - positions.left) < 1, `${width}: Are.na is left aligned`);
      assert.ok(Math.abs(positions.links[1].center - positions.center) < 1, `${width}: Instagram is centered`);
      assert.ok(Math.abs(positions.links[2].right - positions.right) < 1, `${width}: LinkedIn is right aligned`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('http://127.0.0.1:4173/');
  await page.locator('.project-card[data-slug="dish-list"]').click();
  await page.waitForTimeout(150);
  await page.locator('.project-card[data-slug="serenissima"]').click();
  await page.waitForTimeout(150);
  await page.locator('.project-card[data-slug="humh"]').click();
  const projectAnimation = await page.evaluate(async () => {
    let maxSections = 0;
    let maxAnimatingSections = 0;
    let maxFocusStep = 0;
    let previousFocus;
    const start = performance.now();
    while (performance.now() - start < 2000) {
      const sections = [...document.querySelectorAll('.mobile-expanded-project')];
      maxSections = Math.max(maxSections, sections.length);
      maxAnimatingSections = Math.max(maxAnimatingSections, sections.filter(section =>
        section.getAnimations().some(animation => animation.playState === 'running')
      ).length);
      const card = document.querySelector('.project-card[data-slug="humh"]').getBoundingClientRect();
      const focus = card.top + card.height / 2;
      if (previousFocus !== undefined) maxFocusStep = Math.max(maxFocusStep, Math.abs(focus - previousFocus));
      previousFocus = focus;
      await new Promise(requestAnimationFrame);
    }
    const firstFigure = document.querySelector('.mobile-expanded-project .mobile-overlay-figure').getBoundingClientRect();
    return {
      maxSections,
      maxAnimatingSections,
      finalProject: document.querySelector('.mobile-expanded-project')?.dataset.project,
      expanded: document.querySelector('.mobile-expanded-project')?.classList.contains('is-expanded'),
      maxFocusStep,
      firstFigureTop: firstFigure.top
    };
  });
  assert.equal(projectAnimation.maxSections, 1, 'Mobile project switches serialize closing and opening');
  assert.ok(projectAnimation.maxAnimatingSections <= 1, 'Only one mobile project section animates at a time');
  assert.equal(projectAnimation.finalProject, 'humh', 'The latest mobile project selection wins');
  assert.equal(projectAnimation.expanded, true, 'The latest mobile project finishes opening');
  assert.ok(projectAnimation.firstFigureTop >= 844 * .65
    && projectAnimation.firstFigureTop <= 844 * .75 + 1,
  'Opening a mobile project reveals the first artwork near the bottom of the viewport');
  assert.ok(projectAnimation.maxFocusStep < 16,
    `The selected project moves without frame jumps (${projectAnimation.maxFocusStep}px max)`);
  await page.locator('.project-card[data-slug="humh"]').dispatchEvent('click');
  await page.waitForTimeout(900);
  assert.equal(await page.locator('.mobile-expanded-project').count(), 0, 'Mobile project closes cleanly');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.project-card[data-slug="dish-list"]').dispatchEvent('click');
  await page.waitForTimeout(100);
  const dishSpacing = await page.locator('.mobile-expanded-project .is-panoramic').evaluate(figure => ({
    before: figure.querySelector('img').getBoundingClientRect().top
      - figure.previousElementSibling.querySelector('img').getBoundingClientRect().bottom,
    after: figure.nextElementSibling.querySelector('img').getBoundingClientRect().top
      - figure.querySelector('img').getBoundingClientRect().bottom
  }));
  assert.ok(Math.abs(dishSpacing.before - 390 * .02) < .1, 'Dish List panorama has a small upper gap');
  assert.ok(Math.abs(dishSpacing.after) < .1, 'Dish List panorama retains the gap before the GIF');

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const panorama = page.locator('.mobile-expanded-project .is-panoramic');
  await panorama.evaluate(figure => {
    figure.style.setProperty('width', '150px', 'important');
    figure.querySelector('img').style.setProperty('width', '200px', 'important');
    figure.querySelector('img').style.setProperty('max-width', 'none', 'important');
  });
  const panMetrics = await panorama.evaluate(figure => {
    const available = figure.scrollWidth - figure.clientWidth;
    return {
      available,
      distance: available,
      duration: 3000
    };
  });
  await panorama.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('.mobile-expanded-project .is-panoramic').scrollLeft > 0);
  await page.waitForTimeout(panMetrics.duration / 2);
  assert.ok(Math.abs(await panorama.evaluate(figure => figure.scrollLeft) - panMetrics.distance) < 2,
    'Mobile panorama reaches the end after 1.5 seconds');
  await page.waitForTimeout(panMetrics.duration / 2 + 100);
  assert.equal(await panorama.evaluate(figure => figure.scrollLeft), 0, 'Mobile panorama returns after three seconds total');
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(150);
  await panorama.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  assert.ok(await panorama.evaluate(figure => figure.scrollLeft) > 0, 'Mobile panorama hints again on re-entry');
  await panorama.dispatchEvent('pointerdown');
  await panorama.evaluate(figure => { figure.scrollLeft = 35; });
  await page.waitForTimeout(1000);
  assert.equal(await panorama.evaluate(figure => figure.scrollLeft), 35, 'Touch interrupts the hint without overriding the user');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await panorama.evaluate(figure => { figure.scrollLeft = 0; });
  await page.waitForTimeout(150);
  await panorama.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  assert.equal(await panorama.evaluate(figure => figure.scrollLeft), 0, 'Reduced motion disables panorama hints');

  for (const slug of ['dish-list', 'entre-panes', 'serenissima', 'convocatoria-abierta', 'humh', 'food-route']) {
    await page.goto('http://127.0.0.1:4173/');
    await page.locator(`.project-card[data-slug="${slug}"]`).dispatchEvent('click');
    await page.waitForTimeout(100);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const panoramas = page.locator('.mobile-expanded-project .mobile-overlay-figure.is-panoramic');
    for (let index = 0; index < await panoramas.count(); index++) {
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await page.waitForTimeout(150);
      const figure = panoramas.nth(index);
      await figure.scrollIntoViewIfNeeded();
      await page.waitForTimeout(2000);
      assert.ok(await figure.evaluate(element => element.scrollLeft) > 0,
        `${slug}/${index}: panorama hints at horizontal scrolling`);
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
  }
  await page.setViewportSize({ width: 700, height: 844 });
  await page.goto('http://127.0.0.1:4173/');
  await page.locator('.project-card[data-slug="food-route"]').dispatchEvent('click');
  await page.waitForTimeout(100);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const tabletPanorama = page.locator('.mobile-expanded-project .is-panoramic').first();
  await tabletPanorama.scrollIntoViewIfNeeded();
  await page.waitForTimeout(2000);
  assert.ok(await tabletPanorama.evaluate(figure => figure.scrollLeft) > 0, 'Mobile-width tablet panorama hints at scrolling');

  const fallback = await context.newPage();
  await fallback.route('https://mediaz.andreapintauro.com/media/Risorsa%205.svg', route => route.abort());
  await fallback.goto('http://127.0.0.1:4173/');
  await fallback.waitForFunction(() => {
    const image = document.querySelector('.header-resource img');
    return image.complete && image.naturalWidth > 0 && image.src.includes('/assets/media/Risorsa%205.svg');
  });
  await fallback.close();
  console.log('Responsive layout, logo fallback and mobile email checks passed.');

  await browser.close();
})().catch(error => {
  console.error(error);
  process.exit(1);
});
