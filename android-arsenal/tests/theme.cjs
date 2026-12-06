const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const width of [320,390,768]){
  const p=await b.newPage({viewport:{width,height:844}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{window.__pro=localStorage.getItem('mock.pro')!=='0'; window.ArsenalNative={isPro:()=>window.__pro,proConfigured:()=>true,applyAppearance:d=>{window.__nativeDark=d},openPro:()=>{},saveState:s=>{localStorage.setItem('test.archive',s);return true}}});
  await p.goto(pathToFileURL(path.resolve('app/src/main/assets/index.html')).href);
  await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  const settings=()=>p.locator('header').getByRole('button',{name:'Настройки',exact:true}).click();
  const theme=()=>p.locator('html').getAttribute('data-theme');
  const audit=async label=>{
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' overflows at '+width);
   const failures=await p.evaluate(async()=>{let r=await axe.run({runOnly:['color-contrast','button-name','aria-valid-attr-value']});return r.violations.flatMap(v=>v.nodes.map(n=>[n.target,n.failureSummary,n.html.slice(0,100)]))});
   if(failures.length)throw Error(JSON.stringify({label,width,failures}));
  };
  await settings();assert.equal(await theme(),'light');
  await p.getByRole('button',{name:'Тёмная',exact:true}).click();
  assert.equal(await theme(),'dark');assert.equal(await p.evaluate(()=>window.__nativeDark),true);
  assert.equal(await p.getByRole('button',{name:'Тёмная',exact:true}).getAttribute('aria-pressed'),'true');
  await audit('settings');
  for(const label of ['Главная','Арсенал','Наборы','Трофеи','Хотелки','Ещё']){
   await p.locator('nav').getByText(label,{exact:true}).click();await audit(label);
  }
  await p.getByRole('button',{name:'Фидер',exact:true}).click();await audit('feeder');
  await p.locator('nav').getByText('Арсенал',{exact:true}).click();
  await p.getByRole('button',{name:'Добавить',exact:true}).click();await audit('edit');
  await p.locator('[name=name]').fill('Тёмный тест');
  await p.locator('#modal').getByRole('button',{name:'Сохранить',exact:true}).click();
  assert.equal(await p.evaluate(()=>db.items[0].name),'Тёмный тест');
  const data=await p.evaluate(()=>JSON.stringify(db));
  await settings();await p.getByRole('button',{name:'Светлая',exact:true}).click();assert.equal(await theme(),'light');
  await p.getByRole('button',{name:'Тёмная',exact:true}).click();await p.reload();assert.equal(await theme(),'dark');
  await p.evaluate(()=>{window.__pro=false;localStorage.setItem('mock.pro','0');render()});
  assert.equal(await theme(),'light');assert.equal(await p.evaluate(()=>window.__nativeDark),false);
  await settings();assert.equal(await p.getByRole('button',{name:'Тёмная',exact:true}).count(),0);
  await p.evaluate(()=>setAppearance('dark'));assert.equal(await theme(),'light');
  await p.evaluate(()=>{window.__pro=true;render()});assert.equal(await theme(),'dark');
  assert.equal(await p.evaluate(()=>localStorage.getItem('test.archive')),data);
  assert.deepEqual(errors,[]);
  await p.close();
 }console.log('PASS: dark/light, 27 dark views, reload, revoked/restored PRO, native bridge, unchanged collection');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
