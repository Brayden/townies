import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium, browserOptions } from './helpers/browser.mjs';
const bundle = await build({
  stdin: {
    contents: `import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import ActivityDock from './app/game/ActivityDock';import TownChatButton from './app/game/TownChatButton';import JobDock from './app/game/JobDock';import TownHeader from './app/game/TownHeader';
import TownWorkMenu from './app/game/TownWorkMenu';
import {townWorkCatalog} from './app/game/townWork';
import {EMPTY_PLANNING} from './app/game/charters';
function Checklist(){
  const complete=location.search==='?complete',now=Date.now();
  const catalog=townWorkCatalog(EMPTY_PLANNING);
  // Leave only paper and mowing available, with the completed cleaner between them.
  const data={town:{id:'test',name:'Willowbrook',project:0},resident:{coins:0},peers:[],planning:EMPTY_PLANNING,
    worldWork:catalog.filter(j=>j.id!=='mow').flatMap(j=>{
      const targets=!complete&&j.id==='paper'?j.targets.slice(0,1):j.targets;
      return targets.map(t=>({id:t.id,completed:now}));
    }),
    lawnCuts:complete?catalog.find(j=>j.id==='mow').targets.map(t=>t.id):[]};
  const [starts,setStarts]=useState([]);
  const work=<TownWorkMenu data={data} disabled={location.search==='?busy'} onStart={job=>setStarts(prev=>[...prev,job])}/>;
  return <main className="game"><TownHeader active data={data} work={work}/><output>{starts.join(',')}</output></main>
}
// A paper shift consumes Space at the window unless the HUD handles it first.
if(location.pathname==='/work')window.addEventListener('keydown',e=>{if(e.key===' ')e.preventDefault()});
function Test(){const [open,setOpen]=useState(false),[unread,setUnread]=useState(12);const chat=<TownChatButton unread={unread} open={open} onClick={()=>{setOpen(v=>!v);setUnread(0)}}/>;return <main className="game"><TownHeader data={null} active={false} onElection={()=>{}} onTown={()=>{}} onSettings={()=>{}}/>{location.hash?<JobDock chat={chat} resident={{job:'paper',shift:location.hash==='#sweep'?'sweep':'paper',mowing:location.hash==='#mow',items:[],papers:12}} busy={false} patches={2} coins={3} completed={1} waterProgress={0} onAction={()=>{}} canAction onFindNext={()=>{}} onVisitStation={()=>{}} onFinish={()=>{}}/>:<ActivityDock selected={null} unread={unread} chatOpen={open} onSelect={()=>{}} onChat={()=>{setOpen(v=>!v);setUnread(0)}}/>}<div className="map-hud"/>{!open&&<div className="mobile-controls"><div className="joystick"/></div>}{open&&<section id="town-chat" className="hud town-chat paper"><div className="chat-messages">Town conversation</div><input aria-label="Message"/></section>}</main>}createRoot(document.getElementById('root')).render(location.pathname==='/work'?<Checklist/>:<Test/>);`,
    loader: 'tsx',
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'iife',
  define: { 'process.env.NODE_ENV': '"production"' },
});
const css = (await readFile('app/globals.css', 'utf8'))
  .split('\n')
  .slice(5)
  .join('\n');
const server = createServer((req, res) =>
  res.end(
    `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>${css}</style><div id="root"></div><script>${bundle.outputFiles[0].text}</script>`,
  ),
);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ ...browserOptions });
try {
  const page = await browser.newPage();
  for (const size of [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 844, height: 390 },
    { width: 1440, height: 900 },
  ])
    for (const job of ['', '#paper', '#mow', '#sweep']) {
      await page.setViewportSize(size);
      await page.goto(
        `http://127.0.0.1:${server.address().port}/${job ? job.slice(1) : 'idle'}${job}`,
      );
      const button = page.locator('.chat-dock-button');
      await button.waitFor();
      const b = await button.boundingBox(),
        dock = await page.locator('.bottom-dock').boundingBox();
      assert.equal(
        await button.getAttribute('aria-label'),
        'Chat, 12 unread messages',
      );
      assert.equal(await page.locator('.town-chat-unread').innerText(), '12');
      assert.equal(await page.locator('.town-chat-anchor').count(), 0);
      assert.ok(
        b.y >= dock.y && b.y + b.height <= dock.y + dock.height,
        'Chat lives inside the dock',
      );
      assert.ok(
        await page
          .locator('.bottom-dock')
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
        'All dock controls fit',
      );
      if (!job)
        assert.deepEqual(
          await page.locator('.bottom-dock button').allTextContents(),
          ['Home', 'Work', 'Journal', 'Chat12', 'Town'],
        );
      const joystick = page.locator('.mobile-controls');
      if (await joystick.isVisible()) {
        const j = await joystick.boundingBox();
        assert.ok(j.y + j.height <= dock.y, 'Joystick clears the dock');
      }
      await button.click();
      assert.equal(await button.getAttribute('aria-expanded'), 'true');
      assert.equal(
        await page.locator('.town-chat-unread').count(),
        0,
        'Badge clears when unread count becomes zero',
      );
      const panel = await page.locator('#town-chat').boundingBox();
      assert.ok(panel.x >= 0 && panel.x + panel.width <= size.width);
      assert.ok(
        panel.y >= 0 && panel.y + panel.height <= b.y,
        'Conversation appears above its button',
      );
      await button.click();
      assert.equal(await page.locator('#town-chat').count(), 0);
    }
  console.log(
    'PASS: five dock tabs, integrated Chat and unread badge, badge clearing, open/close, and no dock/joystick overlap across phone, landscape, desktop and paper/mowing/sweeping shifts.',
  );
  const trigger = page.getByRole('button', { name: /^Town work/ });
  const popup = page.getByRole('dialog', { name: 'Pitch in around town' });
  const focused = (locator) =>
    locator.and(page.locator(':focus')).waitFor({ state: 'visible' });
  const closed = async () => {
    await popup.waitFor({ state: 'hidden' });
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
    await focused(trigger);
  };
  for (const [width, height] of [
    [1440, 900],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    const url = `http://127.0.0.1:${server.address().port}/work`;
    await page.goto(url);
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
    // The project button precedes the checklist on wide screens only.
    if (width > 700) await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await focused(trigger);
    await page.keyboard.press('Space');
    const paper = popup.getByRole('button', {
      name: /Paper carrier: 1 of 50 homes complete\. 49 left/,
    });
    await focused(paper);
    assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
    assert.equal(
      await popup
        .getByRole('button', { name: /Street cleaner: .*All done/ })
        .isDisabled(),
      true,
    );
    assert.equal(
      await popup
        .getByRole('progressbar', { name: 'Paper carrier' })
        .getAttribute('aria-valuetext'),
      '1 of 50 homes complete',
    );
    await page.keyboard.press('Tab');
    const mower = popup.getByRole('button', { name: /Lawn mower/ });
    await focused(mower);
    await page.keyboard.press('Escape');
    await closed();
    assert.equal(await page.locator('output').textContent(), '');

    await page.keyboard.press('Enter');
    await focused(paper);
    await page.keyboard.press('Tab');
    await focused(mower);
    await page.keyboard.press('Enter');
    await closed();
    assert.equal(await page.locator('output').textContent(), 'mow');

    for (const state of ['busy', 'complete']) {
      await page.goto(url + '?' + state);
      await trigger.press('Enter');
      await focused(popup.getByRole('list', { name: 'Job progress' }));
      assert.equal(await popup.locator('button:enabled').count(), 0);
      if (state === 'complete') {
        assert.match(
          await trigger.getAttribute('aria-label'),
          /All jobs complete/,
        );
        assert.equal(
          await popup.locator('[aria-live="polite"]').innerText(),
          'All jobs complete',
        );
        await page.keyboard.press('Escape');
        await closed();
      } else {
        await page.keyboard.press('Tab');
        await focused(
          page.getByRole('button', { name: 'Settings and controls' }),
        );
        await popup.waitFor({ state: 'hidden' });
      }
    }
  }
  console.log(
    'PASS: town work keyboard access, progress, job choice, disabled and completed states.',
  );
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
