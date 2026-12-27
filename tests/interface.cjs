const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch();
 const p=await browser.newPage();
 const base=process.env.TEST_URL||'http://127.0.0.1:18973/';
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(3200);
 await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 await p.addInitScript(()=>{Storage.prototype.getItem=Storage.prototype.setItem=()=>{throw Error('保存不可')}});
 for(const width of [390,1280,320]){
  await p.setViewportSize({width,height:820});await p.goto(base);
  await p.locator('#theme-toggle').click();
  assert.equal(await p.getAttribute('html','data-theme'),'dark');
  await p.locator('#theme-toggle').click();
  for(const tab of ['home','keygen','encrypt','decrypt']){
   await p.click('#'+tab+'-tab');await p.waitForSelector('#'+tab+'.active');
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   if(process.env.CAPTURE_DIR)await p.screenshot({path:process.env.CAPTURE_DIR+'/rsa-'+width+'-'+tab+'.png'});
  }
  await p.click('#encrypt-tab');await p.fill('#plaintext','あ');
  await p.click('#clear-encrypt');assert.equal(await p.inputValue('#plaintext'),'');
  await p.click('#decrypt-tab');await p.fill('#ciphertext','123');
  await p.click('#clear-decrypt');assert.equal(await p.inputValue('#ciphertext'),'');
  assert.equal(await p.locator('h1').count(),1);console.log(width,'ok')
 }
 assert.deepEqual(errors,[]);await browser.close();
})().catch(e=>{console.error(e);process.exit(1)})
