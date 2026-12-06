const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 const errors=[];
 for(const width of (process.env.AUDIT_ONLY?[320]:[320,390,768])){
 const p=await browser.newPage({viewport:{width,height:844}});
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{window.ArsenalNative={proConfigured:()=>true,isPro:()=>false,openPro:()=>{window.__proOpen=true},proPrice:()=> 'Цена при оформлении'}});
 await p.goto(pathToFileURL(path.resolve('app/src/main/assets/index.html')).href);
 await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
 const audit=async label=>{
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' overflows at '+width);
  const violations=await p.evaluate(async()=>{let r=await axe.run({runOnly:['color-contrast','button-name','aria-valid-attr-value']});return r.violations.flatMap(v=>v.nodes.map(n=>[v.id,n.target,n.failureSummary,n.html.slice(0,200)]))});
  if(violations.length) errors.push({label,width,violations});
 };
 await audit('home');
 for(const label of ['Арсенал','Наборы','Трофеи','Хотелки','Ещё']){
   await p.locator('nav').getByText(label,{exact:true}).click();
   await audit(label);
 }
 await p.getByRole('button',{name:'Фидер',exact:true}).click();await audit('feeder');
 await p.locator('header').getByRole('button',{name:'Настройки',exact:true}).click();await audit('settings');
 await p.getByRole('button',{name:'Подробнее',exact:true}).click();
 assert.equal(await p.evaluate(()=>window.__proOpen),true);
 await p.getByRole('button',{name:'Экспорт / резервная копия'}).click();await audit('backup');
 await p.locator('#modal').getByRole('button',{name:'Закрыть',exact:true}).click();
 await p.getByRole('button',{name:'Посмотреть пример оформления'}).click();await audit('demo');
 await p.getByRole('button',{name:'Понятно',exact:true}).click();
 await p.locator('nav').getByText('Арсенал',{exact:true}).click();
 await p.getByRole('button',{name:'Добавить',exact:true}).click();await audit('add');
 await p.close();
 }
 if(process.env.AUDIT_ONLY){console.dir(errors,{depth:null});return}
 assert.deepEqual(errors,[]);
 console.log('PASS: 11 screens × 3 widths; text contrast, button names, ARIA and layout');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
