import express from 'express';
import helmet from 'helmet';
import {rateLimit} from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {HttpError,quote,checkStock,available,pizzas,statuses,deliveryFee} from './catalog.js';
import {token,hashToken,emailValid,passwordValid,normalizeEmail} from './services.js';
const sanitizeUser=u=>({id:u.id,name:u.name,email:u.email,role:u.role});
const cleanOrder=o=>({
  id:o.id, name:o.name, quantity:o.quantity, items:o.items, subtotal:o.subtotal, deliveryFee:o.deliveryFee,
  total:o.total,address:o.address,customer:o.customer,paymentState:o.paymentState,status:o.status,
  createdAt:o.createdAt,updatedAt:o.updatedAt,expiresAt:o.expiresAt,gatewayId:o.gatewayId,history:o.history
});
export function createApp({store,config,mailer,payments,checkLowStock}){
  const app=express();
  app.disable('x-powered-by');
  app.use(helmet({
    contentSecurityPolicy:{directives:{
      defaultSrc:["'self'"],scriptSrc:["'self'",'https://checkout.razorpay.com'],
      frameSrc:['https://api.razorpay.com','https://checkout.razorpay.com'],
      connectSrc:["'self'",'https://api.razorpay.com','https://checkout.razorpay.com'],
      imgSrc:["'self'",'data:','https://*.razorpay.com'],styleSrc:["'self'","'unsafe-inline'"],
      upgradeInsecureRequests:null
    }}, crossOriginEmbedderPolicy:false
  }));
  app.use(express.json({limit:'32kb'}));
  // Same-origin/known frontend browser mutations only; CLI clients may omit Origin.
  app.use('/api',(req,res,next)=>{
    res.set('Cache-Control','no-store');
    if(!['GET','HEAD','OPTIONS'].includes(req.method) && req.headers.origin){
      const frontend=new URL(config.frontendUrl);
      const allowed=new Set([frontend.origin,`http://localhost:${config.port}`,`http://127.0.0.1:${config.port}`]);
      if(['localhost','127.0.0.1'].includes(frontend.hostname)){
        frontend.hostname=frontend.hostname==='localhost'?'127.0.0.1':'localhost';allowed.add(frontend.origin);
      }
      if(!allowed.has(req.headers.origin))return next(new HttpError(403,'Request origin is not allowed.'));
    }
    next();
  });
  const limit=rateLimit({windowMs:15*60*1000,limit:60,standardHeaders:'draft-8',legacyHeaders:false,
    message:{error:'Too many requests. Please try again later.'}});
  const cookieOptions={httpOnly:true,sameSite:'strict',secure:config.cookieSecure,path:'/'};
  const cookieName='oven_session';
  function login(res,u){
    const signed=jwt.sign({sub:u.id,role:u.role,v:u.version},config.jwtSecret,{expiresIn:'8h',algorithm:'HS256'});
    res.cookie(cookieName,signed,{...cookieOptions,maxAge:8*3600*1000});
    res.json({user:sanitizeUser(u)});
  }
  function auth(role){
    return async(req,res,next)=>{
      const cookie=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='));
      if(!cookie)throw new HttpError(401,'Please sign in first.');
      let payload;
      try{payload=jwt.verify(cookie.slice(cookieName.length+1),config.jwtSecret,{algorithms:['HS256']});}
      catch{throw new HttpError(401,'Your session expired. Please sign in again.');}
      const state=await store.read();
      const user=state.users.find(u=>u.id===payload.sub && u.verified && u.version===payload.v && u.role===payload.role);
      if(!user)throw new HttpError(401,'Your session expired. Please sign in again.');
      if(role && user.role!==role)throw new HttpError(403,'You do not have access to this page.');
      req.user=user;next();
    };
  }
  function link(path,value){return config.frontendUrl.replace(/\/$/,'')+'/?'+path+'='+encodeURIComponent(value);}
  async function deliver(to,subject,url,text){
    await mailer.send(to,subject,text+'\n\n'+url);
  }
  app.get('/api/health',(_req,res)=>res.json({ok:true,mode:config.connected?'connected':'demo'}));
  app.get('/api/config',(_req,res)=>res.json({mode:config.connected?'connected':'demo',paymentMode:payments.mode,razorpayKey:config.razorpayKey||null}));
  app.post('/api/auth/register',limit,async(req,res)=>{
    const {name,password}=req.body||{};
    const email=normalizeEmail(req.body?.email);
    if(typeof name!=='string'||name.trim().length<2||name.trim().length>80||!emailValid(email)||!passwordValid(password))
      throw new HttpError(400,'Enter a valid name, email and password (8–72 bytes).');
    const value=token(),passwordHash=await bcrypt.hash(password,12);
    await store.update(state=>{
      if(state.users.some(u=>u.email===email))throw new HttpError(409,'An account with this email already exists.');
      state.users.push({id:token(),name:name.trim(),email,passwordHash,role:'user',verified:false,version:0,
        verifyHash:hashToken(value),verifyExpires:Date.now()+24*3600*1000});
    });
    const url=link('verify',value);
    try{await deliver(email,'Verify your Oven & Crust account',url,'Welcome! Verify your email using this link (valid for 24 hours).');}
    catch{throw new HttpError(503,'Account created, but email delivery failed. Use Resend verification.');}
    res.status(201).json({message:'Check your email to verify your account.',...(!config.connected?{demoLink:url}:{})});
  });
  app.post('/api/auth/resend',limit,async(req,res)=>{
    const email=normalizeEmail(req.body?.email),value=token();
    const found=await store.update(state=>{
      const u=state.users.find(x=>x.email===email&&x.role==='user'&&!x.verified);
      if(!u)return false;
      u.verifyHash=hashToken(value);u.verifyExpires=Date.now()+24*3600*1000;return true;
    });
    const url=link('verify',value);
    if(found)await deliver(email,'Verify your account',url,'Use this new verification link.');
    res.json({message:'If the account needs verification, a link has been sent.',...(!config.connected&&found?{demoLink:url}:{})});
  });
  app.post('/api/auth/verify',limit,async(req,res)=>{
    const value=req.body?.token;
    if(typeof value!=='string'||value.length!==64)throw new HttpError(400,'Invalid verification link.');
    await store.update(state=>{
      const u=state.users.find(x=>x.verifyHash===hashToken(value)&&x.verifyExpires>Date.now());
      if(!u)throw new HttpError(400,'Verification link is invalid or expired.');
      u.verified=true;delete u.verifyHash;delete u.verifyExpires;
    });
    res.json({message:'Email verified. You can now sign in.'});
  });
  for(const [path,role] of [['login','user'],['admin-login','admin']]){
    app.post('/api/auth/'+path,limit,async(req,res)=>{
      const email=normalizeEmail(req.body?.email),password=req.body?.password;
      if(typeof password!=='string'||password.length>1000)throw new HttpError(400,'Enter your email and password.');
      const state=await store.read(),u=state.users.find(x=>x.email===email&&x.role===role);
      if(!u||!await bcrypt.compare(password,u.passwordHash))throw new HttpError(401,'Invalid email or password.');
      if(!u.verified)throw new HttpError(403,'Verify your email before signing in.');
      login(res,u);
    });
  }
  app.post('/api/auth/forgot',limit,async(req,res)=>{
    const email=normalizeEmail(req.body?.email),value=token();
    const found=await store.update(state=>{
      const u=state.users.find(x=>x.email===email&&x.role==='user'&&x.verified);
      if(!u)return false;
      u.resetHash=hashToken(value);u.resetExpires=Date.now()+30*60*1000;return true;
    });
    const url=link('reset',value);
    if(found)await deliver(email,'Reset your Oven & Crust password',url,'Reset your password within 30 minutes. Ignore this if you did not request it.');
    res.json({message:'If an eligible account exists, a reset link has been sent.',...(!config.connected&&found?{demoLink:url}:{})});
  });
  app.post('/api/auth/reset',limit,async(req,res)=>{
    const {token:value,password}=req.body||{};
    if(typeof value!=='string'||value.length!==64||!passwordValid(password))throw new HttpError(400,'Invalid reset token or password (8–72 bytes required).');
    const hash=await bcrypt.hash(password,12);
    await store.update(state=>{
      const u=state.users.find(x=>x.resetHash===hashToken(value)&&x.resetExpires>Date.now());
      if(!u)throw new HttpError(400,'Reset link is invalid or expired.');
      u.passwordHash=hash;u.version++;delete u.resetHash;delete u.resetExpires;
    });
    res.json({message:'Password changed. Sign in with your new password.'});
  });
  app.get('/api/auth/me',auth(),(req,res)=>res.json({user:sanitizeUser(req.user)}));
  app.post('/api/auth/logout',(_req,res)=>{res.clearCookie(cookieName,cookieOptions);res.json({ok:true});});
  app.get('/api/catalog',auth('user'),async(_req,res)=>{
    const state=await store.read();
    res.json({ingredients:state.inventory.map(({id,category,name,price})=>({id,category,name,price,available:available(state,id)>0})),
      pizzas:pizzas.map(p=>({...p,price:quote(state,p.selection).subtotal})),deliveryFee});
  });
  app.post('/api/orders/quote',auth('user'),async(req,res)=>{
    const state=await store.read(),q=quote(state,req.body?.selection,req.body?.quantity);
    checkStock(state,q.items);res.json(q);
  });
  app.post('/api/orders',auth('user'),async(req,res)=>{
    const {selection,quantity,address}=req.body||{};
    if(typeof address!=='string'||address.trim().length<10||address.trim().length>300)throw new HttpError(400,'Enter a complete delivery address (10–300 characters).');
    const id=randomUUID(),now=Date.now();
    const order=await store.update(state=>{
      const q=quote(state,selection,quantity);
      checkStock(state,q.items);
      // Limit pending orders so a single account cannot reserve all the stock.
      if(state.orders.filter(o=>o.userId===req.user.id&&o.paymentState==='pending'&&o.expiresAt>now).length>=3)
        throw new HttpError(429,'Finish or cancel one of your pending orders first.');
      const preset=pizzas.find(p=>p.selection.base===q.selection.base&&p.selection.sauce===q.selection.sauce&&p.selection.cheese===q.selection.cheese&&
        [...p.selection.vegetables].sort().join()=== [...q.selection.vegetables].sort().join());
      const o={id,userId:req.user.id,customer:sanitizeUser(req.user),name:preset?.name||'Custom Pizza',...q,address:address.trim(),
        paymentState:'pending',status:null,history:[],createdAt:new Date(now).toISOString(),updatedAt:new Date(now).toISOString(),expiresAt:now+15*60*1000};
      state.orders.unshift(o);return o;
    });
    try{
      const gateway=await payments.create(order);
      const updated=await store.update(state=>{
        const o=state.orders.find(x=>x.id===id);o.gatewayId=gateway.id;return o;
      });
      res.status(201).json({order:cleanOrder(updated),checkout:{id:gateway.id,amount:order.total,currency:'INR',key:config.razorpayKey}});
    }catch(error){
      await store.update(state=>{const o=state.orders.find(x=>x.id===id);if(o)o.paymentState='cancelled';});
      throw new HttpError(502,'Payment gateway could not create an order. Please try again.');
    }
  });
  async function ownOrder(req){
    const state=await store.read();
    const o=state.orders.find(x=>x.id===req.params.id&&x.userId===req.user.id);
    if(!o)throw new HttpError(404,'Order not found.');
    return o;
  }
  app.post('/api/orders/:id/cancel',auth('user'),async(req,res)=>{
    await ownOrder(req);
    await store.update(state=>{
      const o=state.orders.find(x=>x.id===req.params.id);
      if(o.paymentState!=='pending')throw new HttpError(409,'Only pending orders can be cancelled.');
      o.paymentState='cancelled';o.updatedAt=new Date().toISOString();
    });res.json({ok:true});
  });
  app.post('/api/orders/:id/confirm',auth('user'),async(req,res)=>{
    const order=await ownOrder(req);
    if(order.paymentState==='paid')return res.json({order:cleanOrder(order)});
    if(order.paymentState!=='pending'||!order.gatewayId)throw new HttpError(409,'This order is not payable.');
    if(payments.mode==='demo'&&req.body?.success!==true)throw new HttpError(400,'Demo payment was not successful.');
    if(payments.mode==='demo'&&order.expiresAt<=Date.now())throw new HttpError(409,'Checkout expired. Create a new order.');
    const paymentId=await payments.verify(order,req.body);
    const confirmed=await store.update(state=>{
      const o=state.orders.find(x=>x.id===order.id);
      if(o.paymentState==='paid')return o;
      if(o.paymentState!=='pending')throw new HttpError(409,'This order was cancelled. Contact support if payment was captured.');
      if(state.orders.some(x=>x.id!==o.id&&x.paymentId===paymentId))throw new HttpError(409,'Payment has already been used.');
      checkStock(state,o.items,o.id);
      for(const x of o.items)state.inventory.find(i=>i.id===x.id).stock-=x.quantity;
      o.paymentState='paid';o.paymentId=paymentId;o.status=statuses[0];o.updatedAt=new Date().toISOString();
      o.history.push({status:o.status,at:o.updatedAt});return o;
    });
    if(checkLowStock)void checkLowStock().catch(()=>console.error('Stock check failed.'));
    res.json({order:cleanOrder(confirmed)});
  });
  app.get('/api/orders',auth('user'),async(req,res)=>{
    const state=await store.read();
    res.json({orders:state.orders.filter(o=>o.userId===req.user.id).map(cleanOrder)});
  });
  app.get('/api/admin/dashboard',auth('admin'),async(_req,res)=>{
    const state=await store.read();
    res.json({inventory:state.inventory.map(i=>({...i,available:available(state,i.id)})),
      orders:state.orders.filter(o=>o.paymentState==='paid').map(cleanOrder),notifications:state.notifications});
  });
  app.patch('/api/admin/inventory/:id',auth('admin'),async(req,res)=>{
    const {stock,threshold}=req.body||{};
    if(!Number.isInteger(stock)||stock<0||stock>100000||!Number.isInteger(threshold)||threshold<0||threshold>100000)
      throw new HttpError(400,'Stock and threshold must be whole numbers from 0 to 100,000.');
    const updated=await store.update(state=>{
      const item=state.inventory.find(i=>i.id===req.params.id);
      if(!item)throw new HttpError(404,'Ingredient not found.');
      const reserved=item.stock-available(state,item.id);
      if(stock<reserved)throw new HttpError(409,`At least ${reserved} units are reserved for pending orders.`);
      item.stock=stock;item.threshold=threshold;if(stock>=threshold)item.alerted=false;return item;
    });
    if(checkLowStock)void checkLowStock().catch(()=>console.error('Stock check failed.'));
    res.json({item:updated});
  });
  app.patch('/api/admin/orders/:id/status',auth('admin'),async(req,res)=>{
    const updated=await store.update(state=>{
      const o=state.orders.find(x=>x.id===req.params.id&&x.paymentState==='paid');
      if(!o)throw new HttpError(404,'Paid order not found.');
      const status=req.body?.status;
      if(status!==statuses[statuses.indexOf(o.status)+1] || !statuses.includes(status))
        throw new HttpError(400,'Orders must progress through the three statuses in sequence.');
      o.status=status;o.updatedAt=new Date().toISOString();o.history.push({status,at:o.updatedAt});return o;
    });res.json({order:cleanOrder(updated)});
  });
  app.post('/api/admin/stock-check',auth('admin'),async(_req,res)=>{
    if(checkLowStock)await checkLowStock();res.json({ok:true});
  });
  app.use('/api',(_req,_res,next)=>next(new HttpError(404,'API route not found.')));
  const dist=resolve('client/dist');
  if(existsSync(dist)){
    app.use(express.static(dist));
    app.get(/.*/,(_req,res)=>res.sendFile(resolve(dist,'index.html')));
  }else app.get('/',(_req,res)=>res.send('Oven & Crust API is online. Run npm run dev for the website or npm run build to serve it here.'));
  app.use((error,_req,res,_next)=>{
    if(error.type==='entity.parse.failed')return res.status(400).json({error:'Malformed JSON.'});
    const status=Number.isInteger(error.status)&&error.status>=400&&error.status<600?error.status:500;
    if(status===500)console.error(error.message);
    res.status(status).json({error:status===500?'Unexpected server error. Please try again.':error.message});
  });
  return app;
}
