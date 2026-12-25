// Playwright CLI run-code input. Serve output/netlify-public on loopback port 8798.
async (page) => {
  const check=(condition,message)=>{if(!condition)throw Error(message);};
  const errors=[];
  const onError=error=>errors.push(error.message);
  page.on('pageerror',onError);
  try {
    await page.setViewportSize({width:1440,height:900});
    await page.goto('http://127.0.0.1:8798/');
    const dismiss=page.locator('#notice.visible #dismiss');
    if(await dismiss.count())await dismiss.click();
    const images=page.locator('#product-preview img');
    check(await images.count()===4,'Expected four product screenshots');
    for(const image of await images.all()){
      await image.scrollIntoViewIfNeeded();
      await image.evaluate(img=>img.decode());
      check(await image.evaluate(img=>img.naturalWidth>0&&img.naturalHeight>0),'Image failed to load');
    }
    const summary=page.locator('#faq-analysis summary').first();
    await summary.focus();await summary.press('Enter');
    check(await summary.evaluate(el=>el.parentElement.open),'FAQ did not open by keyboard');
    await summary.press('Enter');
    check(!await summary.evaluate(el=>el.parentElement.open),'FAQ did not close by keyboard');
    const guide=page.locator('#product-preview a[href="#guide-training"]').first();
    const guideOpen=()=>page.locator('#guide-training').evaluate(el=>el.closest('details').open);
    await guide.click();check(await guideOpen(),'Training guide did not open');
    await page.locator('#guide-training').locator('xpath=ancestor::details').locator('summary').click();
    check(!await guideOpen(),'Training guide did not close');
    await guide.click();check(await guideOpen(),'Repeated guide link did not reopen');
    const language=page.locator('[data-language-selector]');
    for(const locale of ['nl','de','en']){
      await language.selectOption(locale);
      await page.waitForFunction(code=>document.documentElement.lang===code,locale);
      if(locale!=='en')await page.waitForFunction(()=>document.querySelector('#preview-title').textContent.trim()!=='See Vride in action');
    }
    for(const width of [768,375]){
      await page.setViewportSize({width,height:812});
      check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow at '+width);
      check(await page.locator('#faq-training summary').count()>=5,'Training FAQ missing at '+width);
    }
    check(errors.length===0,'Browser errors: '+errors.join('; '));
    return {screenshots:4,faqKeyboard:true,repeatedGuide:true,languages:['nl','de','en'],viewports:[1440,768,375],pageErrors:errors};
  } finally {page.off('pageerror',onError);}
}
