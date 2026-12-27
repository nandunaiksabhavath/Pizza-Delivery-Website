import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.js';
import {MemoryStore,FileStore} from '../server/store.js';
import {seedAdmin,makePayments,createStockChecker,hashToken} from '../server/services.js';
import {loadConfig} from '../server/config.js';
import {quote,initialState} from '../server/catalog.js';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const selection={base:'thin',sauce:'tomato',cheese:'mozzarella',vegetables:['basil']};
const config={...loadConfig({APP_MODE:'demo'}),jwtSecret:'test-secret-long-enough-for-integration-tests',frontendUrl:'http://localhost:5173'};
test('catalog has 5 bases, 5 sauces, multiple cheeses/toppings and integer pricing',()=>{
  const state=initialState();
  assert.equal(state.inventory.filter(x=>x.category==='base').length,5);
  assert.equal(state.inventory.filter(x=>x.category==='sauce').length,5);
  assert.equal(quote(state,selection,2).total,55700);
  assert.throws(()=>quote(state,{...selection,vegetables:['basil','basil']},1),/different toppings/);
  assert.throws(()=>quote(state,{...selection,base:'tomato'},1),/invalid/);
  assert.throws(()=>quote(state,selection,0),/quantity/);
});
test('file store persists and serializes concurrent updates',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'oven-test-'));
  try{
    const path=join(dir,'state.json');const s=await FileStore.open(path);
    await Promise.all(Array.from({length:10},()=>s.update(state=>{state.inventory[0].stock--;return true;})));
    const again=await FileStore.open(path);assert.equal((await again.read()).inventory[0].stock,50);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('end-to-end auth, checkout, access control, inventory, alerts and tracking',async t=>{
  const store=new MemoryStore();
  await seedAdmin(store,config);
  const sent=[];const mailer={mode:'demo',send:async(to,subject,text)=>sent.push({to,subject,text})};
  const payments=makePayments(config),checkLowStock=createStockChecker(store,mailer,config);
  const app=createApp({store,config,mailer,payments,checkLowStock});
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port+'/api';
  async function request(path,{method='GET',body,cookie,origin}={}){
    const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...(origin?{Origin:origin}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
    return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
  }
  const post=(p,b,cookie)=>request(p,{method:'POST',body:b,cookie});
  const patch=(p,b,cookie)=>request(p,{method:'PATCH',body:b,cookie});
  const person={name:'Demo Customer',email:'customer@example.test',password:'Password123!'};
  assert.equal((await request('/catalog')).status,401);
  assert.equal((await request('/auth/register',{method:'POST',body:person,origin:'https://attacker.example'})).status,403);
  assert.equal((await post('/auth/register',{...person,password:'short'})).status,400);
  const reg=await post('/auth/register',{...person,role:'admin'});assert.equal(reg.status,201);
  assert.equal((await post('/auth/register',person)).status,409);
  assert.equal((await post('/auth/login',person)).status,403);
  const verifyToken=new URL(reg.data.demoLink).searchParams.get('verify');
  assert.equal((await post('/auth/verify',{token:verifyToken})).status,200);
  assert.equal((await post('/auth/verify',{token:verifyToken})).status,400);
  const logged=await post('/auth/login',person);assert.equal(logged.status,200);assert.equal(logged.data.user.role,'user');
  const user=logged.cookie;
  assert.equal((await post('/auth/admin-login',person)).status,401);
  assert.equal((await request('/admin/dashboard',{cookie:user})).status,403);
  const admin=(await post('/auth/admin-login',{email:config.adminEmail,password:config.adminPassword})).cookie;
  assert.ok(admin);assert.equal((await request('/catalog',{cookie:admin})).status,403);
  const menu=await request('/catalog',{cookie:user});assert.equal(menu.data.pizzas.length,4);
  const q=await post('/orders/quote',{selection,quantity:1},user);assert.equal(q.data.total,29300);
  assert.equal((await post('/orders',{selection,quantity:1,address:'short'},user)).status,400);
  const create=await post('/orders',{selection,quantity:1,address:'12 Green Road, Hyderabad 500001',total:1},user);assert.equal(create.status,201);assert.equal(create.data.order.total,29300);
  const id=create.data.order.id;
  let dashboard=await request('/admin/dashboard',{cookie:admin});
  assert.equal(dashboard.data.inventory.find(i=>i.id==='thin').stock,60);
  assert.equal(dashboard.data.inventory.find(i=>i.id==='thin').available,59);
  assert.equal((await post('/orders/'+id+'/confirm',{success:false},user)).status,400);
  assert.equal((await post('/orders/'+id+'/confirm',{success:true},admin)).status,403);
  const [paid1,paid2]=await Promise.all([post('/orders/'+id+'/confirm',{success:true},user),post('/orders/'+id+'/confirm',{success:true},user)]);
  assert.equal(paid1.status,200);assert.equal(paid2.status,200);assert.equal(paid1.data.order.status,'Order Received');
  dashboard=await request('/admin/dashboard',{cookie:admin});
  assert.equal(dashboard.data.inventory.find(i=>i.id==='thin').stock,59);
  assert.equal(dashboard.data.orders.length,1);
  assert.equal((await patch('/admin/orders/'+id+'/status',{status:'Sent to Delivery'},admin)).status,400);
  assert.equal((await patch('/admin/orders/'+id+'/status',{status:'In Kitchen'},admin)).status,200);
  assert.equal((await request('/orders',{cookie:user})).data.orders[0].status,'In Kitchen');
  assert.equal((await patch('/admin/orders/'+id+'/status',{status:'Sent to Delivery'},admin)).status,200);
  assert.equal((await request('/orders',{cookie:user})).data.orders[0].status,'Sent to Delivery');
  assert.equal((await patch('/admin/inventory/thin',{stock:-1,threshold:20},admin)).status,400);
  assert.equal((await patch('/admin/inventory/thin',{stock:0,threshold:20},admin)).status,200);
  await new Promise(r=>setTimeout(r,40));await post('/admin/stock-check',{},admin);
  dashboard=await request('/admin/dashboard',{cookie:admin});
  assert.equal(dashboard.data.notifications.filter(n=>n.subject.includes('Thin')).length,1);
  assert.equal((await post('/orders/quote',{selection,quantity:1},user)).status,409);
  await patch('/admin/inventory/thin',{stock:40,threshold:20},admin);
  await patch('/admin/inventory/thin',{stock:1,threshold:20},admin);
  await new Promise(r=>setTimeout(r,40));await post('/admin/stock-check',{},admin);
  assert.equal((await request('/admin/dashboard',{cookie:admin})).data.notifications.filter(n=>n.subject.includes('Thin')).length,2);
  const pending=await post('/orders',{selection,quantity:1,address:'12 Green Road, Hyderabad 500001'},user);
  assert.equal(pending.status,201);
  assert.equal((await post('/orders',{selection,quantity:1,address:'12 Green Road, Hyderabad 500001'},user)).status,409);
  assert.equal((await patch('/admin/inventory/thin',{stock:0,threshold:20},admin)).status,409);
  assert.equal((await post('/orders/'+pending.data.order.id+'/cancel',{},user)).status,200);
  assert.equal((await post('/orders/'+pending.data.order.id+'/confirm',{success:true},user)).status,409);
  const stranger={name:'Another Customer',email:'another@example.test',password:'Password123!'};
  const otherReg=await post('/auth/register',stranger);
  await post('/auth/verify',{token:new URL(otherReg.data.demoLink).searchParams.get('verify')});
  const other=(await post('/auth/login',stranger)).cookie;
  assert.equal((await post('/orders/'+id+'/confirm',{success:true},other)).status,404);
  assert.equal((await request('/orders',{cookie:other})).data.orders.length,0);
  const forgot=await post('/auth/forgot',{email:person.email});
  const resetToken=new URL(forgot.data.demoLink).searchParams.get('reset');
  assert.equal((await post('/auth/reset',{token:resetToken,password:'NewPassword123!'})).status,200);
  assert.equal((await post('/auth/reset',{token:resetToken,password:'AnotherPass123'})).status,400);
  assert.equal((await request('/auth/me',{cookie:user})).status,401);
  assert.equal((await post('/auth/login',person)).status,401);
  const newLogin=await post('/auth/login',{email:person.email,password:'NewPassword123!'});
  assert.equal(newLogin.status,200);
  assert.equal((await post('/auth/logout',{},newLogin.cookie)).status,200);
  const snapshot=await store.read();
  const customer=snapshot.users.find(u=>u.email===person.email);
  assert.notEqual(customer.passwordHash,'NewPassword123!');assert.equal(customer.resetHash,undefined);
  assert.ok(sent.some(m=>m.subject.startsWith('Low stock')));
});

test('connected configuration requires test credentials; forged payment signature is rejected before network access',async()=>{
  assert.throws(()=>loadConfig({APP_MODE:'connected'}),/JWT_SECRET/);
  const connected=loadConfig({
    APP_MODE:'connected',JWT_SECRET:'a'.repeat(48),ADMIN_EMAIL:'admin@example.test',
    ADMIN_PASSWORD:'ExamplePass123!',RAZORPAY_KEY_ID:'rzp_test_example',
    RAZORPAY_KEY_SECRET:'example_secret',SMTP_HOST:'smtp.example.test',MAIL_FROM:'admin@example.test'
  });
  const gateway=makePayments(connected);
  assert.equal(gateway.mode,'razorpay');
  await assert.rejects(gateway.verify({gatewayId:'order_123',total:29300},{
    razorpay_order_id:'order_123',razorpay_payment_id:'pay_123',razorpay_signature:'0'.repeat(64)
  }),/signature could not be verified/);
  await assert.rejects(gateway.verify({gatewayId:'order_123',total:29300},{
    razorpay_order_id:'other_order',razorpay_payment_id:'pay_123',razorpay_signature:'0'.repeat(64)
  }),/Invalid payment confirmation/);
  assert.throws(()=>loadConfig({...{
    APP_MODE:'connected',JWT_SECRET:'a'.repeat(48),ADMIN_EMAIL:'admin@example.test',
    ADMIN_PASSWORD:'ExamplePass123!',RAZORPAY_KEY_SECRET:'test',SMTP_HOST:'smtp.example.test',MAIL_FROM:'admin@example.test'
  },RAZORPAY_KEY_ID:'rzp_live_example'}),/TEST keys/);
});
