const {chromium}=require(process.cwd()+'/frontend/node_modules/playwright'),dir=process.cwd()+'/docs/superpowers/features/20261225-login-refresh/prototype';
(async()=>{let b=await chromium.launch({channel:'chrome'}),page=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2});page.on('pageerror',e=>console.error(e));let states=require(dir+'/prototype-spec.json').pages[0].states;
for(let s of [...states,'dark','help','mobile']){
if(s==='mobile')await page.setViewportSize({width:390,height:844})
await page.goto('file://'+dir+'/index.html?capture=1&'+(s==='help'?'overlay=help':s==='dark'?'theme=dark':'state='+s)+'#/login')
if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error(s)
await page.screenshot({path:dir+'/shots/01-login-'+s+'.png'})
if(s==='default'){await page.click('form .submit');await page.getByText('请输入账号').waitFor();await page.fill('#account','demo');await page.fill('#pw','example');await page.click('#eye');await page.click('form .submit');await page.getByText('返回登录').waitFor();await page.click('header button');await page.keyboard.press('Escape');console.log('interaction OK')}
}await b.close()})().catch(e=>{console.error(e);process.exit(1)})
