// Run from repo root: node docs/superpowers/features/20261227-pm-automation/verify-prototype.mjs
// Visual baselines are generated from the unified local prototype; business APIs are never called.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..','..');
const require=createRequire(path.join(root,'frontend/package.json'));
const {chromium,expect}=require('@playwright/test');
const dir=path.join(root,'docs/product/06-prototype/pm');
const base=pathToFileURL(path.join(dir,'index.html')).href;
const route='#/settings/automation';
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{headless:true,executablePath:process.env.CHROMIUM_PATH}:{headless:true,channel:process.env.PM_BROWSER_CHANNEL||'chrome'});
const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,locale:'zh-CN'});
const page=await context.newPage();
const errs=[];page.on('pageerror',error=>errs.push(String(error)));
const shots=[
 ['157-P13-default',''],['158-P13-empty','state=empty'],['159-P13-loading','state=loading'],['160-P13-error','state=error'],['161-P13-network','state=network'],['162-P13-permission','state=permission'],['163-P13-readonly','state=readonly'],['164-P13-dense','state=dense'],['165-P13-long','state=long'],['166-P13-dark','theme=dark'],
 ['167-P13-new','overlay=new'],['168-P13-edit','overlay=edit&aid=101'],['169-P13-invalid','overlay=new&state=invalid'],['170-P13-publish','overlay=edit&aid=101&review=publish'],['171-P13-trial','overlay=edit&aid=101&review=trial'],['172-P13-disable','overlay=disable&aid=101'],['173-P13-enable','overlay=enable&aid=103'],['174-P13-archive','overlay=archive&aid=103'],['175-P13-discard','overlay=edit&aid=101&review=discard'],
 ['176-P14-default','atab=logs'],['177-P14-empty','atab=logs&state=empty'],['178-P14-loading','atab=logs&state=loading'],['179-P14-error','atab=logs&state=error'],['180-P14-network','atab=logs&state=network'],['181-P14-permission','atab=logs&state=permission'],['182-P14-dense','atab=logs&state=dense'],['183-P14-long','atab=logs&state=long'],['184-P14-dark','atab=logs&theme=dark'],['185-P14-partial','atab=logs&overlay=run&aid=1007'],['186-P14-success','atab=logs&overlay=run&aid=1006'],['187-P14-failed','atab=logs&overlay=run&aid=1004'],['188-P14-skipped','atab=logs&overlay=run&aid=1005'],['189-P14-running','atab=logs&overlay=run&aid=1002'],['190-P14-readonly','atab=logs&state=readonly&overlay=run&aid=1007'],['191-P13-edit-actions','overlay=edit&aid=101&scroll=bottom'],['192-P13-toggle-error','state=toggle-error']
];
async function nav(params='',capture=true){await page.goto(base+route+'?'+[params,capture?'capture=1':''].filter(Boolean).join('&'));await expect(page.locator('.auto-page')).toBeVisible();await page.waitForTimeout(60)}
try{
 for(const [name,params] of shots){
   await nav(params);
   if(params.includes('overlay='))await expect(page.locator('#auto-dialog[open]')).toBeVisible();
   if(process.env.PM_CAPTURE!=='0')await page.screenshot({path:path.join(dir,'shots',name+'.png'),animations:'disabled'});
   console.log('shot',name);
 }
 await nav('',false);
 await expect(page.getByRole('heading',{name:'自动化规则'})).toBeVisible();
 await page.getByRole('searchbox',{name:'搜索规则'}).fill('任务完成');
 await page.getByRole('button',{name:'查询',exact:true}).click();
 await expect(page.locator('.auto-table tbody tr')).toHaveCount(1);
 await page.getByRole('button',{name:'重置',exact:true}).click();
 await expect(page.locator('.auto-table tbody tr')).toHaveCount(5);
 await page.getByRole('switch',{name:'高优先级缺陷自动指派 启用状态'}).click();
 await page.getByRole('button',{name:'确认停用'}).click();
 await expect(page.getByRole('switch',{name:'高优先级缺陷自动指派 启用状态'})).toHaveAttribute('aria-checked','false');
 await page.getByRole('switch',{name:'高优先级缺陷自动指派 启用状态'}).click();
 await page.getByRole('button',{name:'确认启用'}).click();
 await expect(page.getByRole('switch',{name:'高优先级缺陷自动指派 启用状态'})).toHaveAttribute('aria-checked','true');
 // Draft save and publication are distinct.
 await page.getByRole('button',{name:'新建规则',exact:true}).click();
 await page.getByRole('button',{name:'发布规则',exact:true}).click();
 await expect(page.getByRole('alert')).toHaveText('请输入规则名称');
 await page.getByLabel('规则名称',{exact:true}).fill('原型回归测试');
 await page.getByRole('button',{name:'添加条件'}).click();
 await page.getByLabel('条件 1 字段').selectOption('assignee');
 await page.getByLabel('条件 1 运算符').selectOption('empty');
 await page.getByRole('button',{name:'添加动作'}).click();
 await page.getByRole('button',{name:'保存草稿'}).click();
 let row=page.locator('.auto-table tr').filter({hasText:'原型回归测试'});
 await expect(row).toContainText('草稿');
 await row.getByRole('button',{name:'编辑',exact:true}).click();
 await page.getByRole('button',{name:'试运行',exact:true}).click();
 await expect(page.getByText('试运行 · 不写入工作项')).toBeVisible();
 await page.getByRole('button',{name:'关闭试运行'}).click();
 await page.getByRole('button',{name:'发布规则',exact:true}).click();
 await page.getByRole('button',{name:'确认发布',exact:true}).click();
 row=page.locator('.auto-table tr').filter({hasText:'原型回归测试'});
 await expect(row).toContainText('已启用');
 await row.getByRole('button',{name:'编辑',exact:true}).click();
 await page.getByLabel('规则名称',{exact:true}).fill('原型回归测试修改草稿');
 await page.getByRole('button',{name:'保存草稿'}).click();
 await expect(row).toContainText('有未发布修改');
 await expect(page.getByText('原型回归测试修改草稿',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'执行日志',exact:true}).click();
 await page.getByLabel('日志时间范围').selectOption('30');
 await page.getByRole('button',{name:'查询',exact:true}).click();
 await expect(page.getByText('RUN-1000',{exact:true})).toBeVisible();
 await page.getByLabel('日志时间范围').selectOption('7');
 await page.getByRole('button',{name:'查询',exact:true}).click();
 await expect(page.getByText('RUN-1000',{exact:true})).toHaveCount(0);
 await expect(page.getByText('RUN-1007',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'RUN-1007'}).click();
 await expect(page.getByText('部分成功',{exact:true}).last()).toBeVisible();
 await expect(page.locator('#auto-dialog')).toContainText('已尝试 3 次');
 await page.getByRole('button',{name:'重试失败步骤'}).click();
 await expect(page.locator('#auto-dialog')).toContainText('等待重试');
 await page.getByRole('button',{name:'关闭',exact:true}).last().click();
 await nav('state=readonly');
 await expect(page.getByRole('button',{name:'新建规则',exact:true})).toHaveCount(0);
 await expect(page.getByRole('switch').first()).toBeDisabled();
 // Old pages and the overview remain usable.
 for(const hash of ['#/overview','#/workbench','#/settings/issue-types','#/settings/fields?type=task','#/settings/workflow?type=task','#/global/fields','#/global/statuses']){
  await page.goto(base+hash);await expect(page.locator('.sidebar')).toBeVisible();await expect(page.locator('.main')).toBeVisible();
  if(hash==='#/overview')await expect(page.getByText('自动化规则',{exact:true}).first()).toBeVisible();
 }
 assert.deepEqual(errs,[]);
 console.log('PASS: '+shots.length+' state boards; rule search, toggle, draft, validation, publish, dry-run, log detail/retry, permission and existing routes.');
}finally{await context.close();await browser.close()}
