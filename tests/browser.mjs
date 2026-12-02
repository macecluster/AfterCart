import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const base = 'http://127.0.0.1:5173'
const asset = require.resolve('axe-core/axe.min.js')
const processes = [
  spawn(process.execPath,['apps/api/src/local.ts'], {stdio:'inherit'}),
  spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--strictPort'],{stdio:'inherit'}),
  spawn(process.execPath,['node_modules/vite/bin/vite.js','--config','apps/admin/vite.config.ts','--host','127.0.0.1','--strictPort'],{stdio:'inherit'}),
]
let browser
try {
  for (const url of [base + '/v1/health','http://127.0.0.1:5174']) {
    for(let i=0;;i++) {
      if(await fetch(url,{signal:AbortSignal.timeout(1000)}).then(response=>response.ok).catch(()=>false)) break
      if(i===79) throw new Error('Server unavailable: '+url)
      await new Promise(resolve=>setTimeout(resolve,250))
    }
  }
  await mkdir('artifacts',{recursive:true})
  browser = await chromium.launch({executablePath:process.env.AFTERCART_CHROMIUM || undefined})
  const scan = async page => {
    await page.addScriptTag({path:asset})
    const errors = await page.evaluate(async () => (await window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(({id,nodes})=>[id,nodes.map(node=>node.target)]))
    assert.deepEqual(errors,[])
  }
  for(const width of [390,1440]) {
    const context=await browser.newContext({viewport:{width,height:width===390?844:1050},deviceScaleFactor:2,reducedMotion:'reduce'})
    const page=await context.newPage()
    page.on('pageerror',error=>{throw error})
    page.on('console',message=>{if(message.type()==='error') console.error(message.text())})
    page.on('response',response=>{if(response.status()>=400) console.error(response.status(),response.url())})
    for(const theme of ['light','dark']) {
      for(const state of ['full','sparse','empty']) {
        await page.goto(base+'/app/overview?demo=1')
        await page.getByLabel('Demo dataset').selectOption(state)
        await page.getByRole('heading',{name:'Total spending',exact:true}).waitFor({timeout:6000}).catch(async error=>{console.error(await page.locator('body').innerText());throw error})
        const count = {full:5,sparse:1,empty:0}[state]
        await page.getByText(count + ' purchases',{exact:true}).waitFor()
        if((await page.locator('html').getAttribute('data-theme'))!==theme) await page.getByRole('button',{name:theme==='dark'?'Use dark theme':'Use light theme'}).click()
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
        await scan(page)
        await page.screenshot({path:`artifacts/${width}-${theme}-${state}.png`,fullPage:true})
      }
    }
    await page.getByLabel('Demo dataset').selectOption('full')
    await page.getByText('5 purchases',{exact:true}).waitFor()
    await page.getByLabel('Order date range').selectOption('90')
    await page.getByText('6 purchases',{exact:true}).waitFor()
    if(width===390) {
      await page.getByRole('button',{name:'More'}).click()
      await page.getByRole('dialog',{name:'More'}).waitFor()
      await scan(page)
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({state:'hidden'})
    }
    await page.getByRole('link',{name:'Orders',exact:true}).click()
    await page.getByRole('searchbox').fill('Zalando')
    await page.getByRole('link',{name:/Nike Air Max/}).click()
    await page.getByRole('heading',{name:'Shipment history'}).waitFor()
    assert.equal(await page.locator('.timeline').filter({hasText:'DHL'}).count(),2)
    await page.getByRole('link',{name:'Refunds',exact:true}).click()
    await page.getByLabel('Refund status filter').selectOption('open')
    assert.equal(await page.locator('.ledger').count(),2)
    await page.locator('.ledger summary').first().click()
    await scan(page)
    await page.screenshot({path:`artifacts/${width}-dark-refunds.png`,fullPage:true})
    await page.goto(base)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    await scan(page)
    await page.screenshot({path:`artifacts/${width}-dark-home.png`,fullPage:true})
    await page.getByRole('link',{name:'Try the demo'}).click()
    for(let i=0;i<6;i++) await page.getByRole('button',{name:'Continue'}).click()
    await page.getByText('5 orders found in your import preview').waitFor()
    await page.getByRole('link',{name:'Open dashboard'}).click()
    await page.getByRole('button',{name:'Switch to German'}).click()
    await page.getByRole('heading',{name:'Einkaufsübersicht'}).waitFor()
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    await scan(page)
    await page.goto('http://127.0.0.1:5174')
    await page.getByText('An authorized administrator session is required.').waitFor()
    await context.close()
    console.log(`Verified ${width}px layouts, data states, accessibility and navigation`)
  }
} finally {
  await browser?.close()
  for (const process of processes) process.kill()
}
