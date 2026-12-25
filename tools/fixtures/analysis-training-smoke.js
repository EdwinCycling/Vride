// Playwright CLI run-code input. Uses only the loopback synthetic fixture.
async (page) => {
  const check=(condition,message)=>{if(!condition)throw Error(message);};
  const errors=[];
  const onError=error=>errors.push(error.message);
  page.on('pageerror',onError);
  try {
    await page.goto('http://127.0.0.1:8797/landing-screens-browser.html');
    await page.locator('#dashboard').click();
    await page.locator('#awPage .aw-panel').first().waitFor();
    const outdoor=page.locator('#awTypes [data-type="outdoor"]');
    await outdoor.click();
    check(await outdoor.getAttribute('aria-pressed')==='false','Outdoor filter did not turn off');
    await page.locator('#awPeriod').selectOption('all');
    check(await outdoor.getAttribute('aria-pressed')==='false','Changing period changed ride type');
    await outdoor.click();
    const pages=await page.locator('#awNav [data-aw-page]').evaluateAll(nodes=>[...new Set(nodes.map(n=>n.dataset.awPage))]);
    const visited=[];
    for(const id of pages){
      await page.locator('#awNav .aw-nav-group').evaluateAll(groups=>groups.forEach(g=>g.open=true));
      const link=page.locator('#awNav [data-aw-page="'+id+'"]').last();
      await link.click();
      check(await link.getAttribute('aria-current')==='page','Navigation failed: '+id);
      check((await page.locator('#awTitle').innerText()).trim(),'Missing title: '+id);
      check(await page.locator('#awPage').evaluate(el=>el.children.length>0),'Empty page: '+id);
      visited.push(id);
    }
    await page.locator('#awClose').click();
    await page.locator('#training').click();
    await page.locator('.vt-panel .vt-chart').first().waitFor();
    for(const tab of ['planning','performance','data','overview']){
      const button=page.locator('.vt-panel [data-act="tab"][data-id="'+tab+'"]');
      await button.click();
      check(await button.getAttribute('aria-current')==='page','Training tab failed: '+tab);
    }
    await page.locator('.vt-panel [data-act="tab"][data-id="planning"]').click();
    await page.locator('.vt-panel [data-act="new"]').first().click();
    await page.locator('.vt-editor input[name="name"]').fill('Fictieve testtraining');
    await page.locator('.vt-editor button[type="submit"]').click();
    await page.locator('.vt-panel').getByText('Fictieve testtraining').first().waitFor();
    await page.locator('.vt-panel [data-act="tab"][data-id="data"]').click();
    await page.locator('.vt-panel form[data-role="ftp-entry"] input[name="ftp-day"]').fill('2026-01-01');
    await page.locator('.vt-panel form[data-role="ftp-entry"] input[name="ftp-watts"]').fill('245');
    await page.locator('.vt-panel form[data-role="ftp-entry"] button[type="submit"]').click();
    check(await page.locator('.vt-panel').getByText('245 W').count()>0,'Session FTP was not added');
    await page.locator('.vt-panel [data-act="close"]').click();
    check(errors.length===0,'Browser errors: '+errors.join('; '));
    return {analysisPages:visited.length,visited,trainingTabs:4,planSaved:true,sessionFtpAdded:true,pageErrors:errors};
  } finally {page.off('pageerror',onError);}
}
