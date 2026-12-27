import React,{useState,useEffect,useCallback} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';

const rupees=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n/100);
const shortId=id=>id.slice(0,8).toUpperCase();
const when=t=>new Date(t).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
const statuses=['Order Received','In Kitchen','Sent to Delivery'];
const categories={base:'Pizza bases',sauce:'Sauces',cheese:'Cheeses',vegetable:'Toppings'};
async function api(path,options={}){
  const response=await fetch('/api'+path,{credentials:'same-origin',...options,
    headers:{'Content-Type':'application/json',...options.headers}});
  const data=await response.json().catch(()=>({error:'The server returned an invalid response.'}));
  if(!response.ok)throw new Error(data.error||'Something went wrong. Please try again.');
  return data;
}
const post=(path,data={})=>api(path,{method:'POST',body:JSON.stringify(data)});
const patch=(path,data)=>api(path,{method:'PATCH',body:JSON.stringify(data)});
const empty={base:'',sauce:'',cheese:'',vegetables:[]};
function Logo(){return <span className="logo"><span className="logo-mark">◒</span><span>oven<span className="logo-amp">&</span>crust<small>PIZZA KITCHEN</small></span></span>}
function Notice({error,message}){return error?<div className="notice error" role="alert">{error}</div>:message?<div className="notice good" role="status">{message}</div>:null;}
function PizzaPhoto({image='margherita',className=''}){return <div role="img" aria-label={image+' pizza'} className={'pizza-photo '+image+' '+className}/>;}
function Button({children,className='',...props}){return <button className={'btn '+className} {...props}>{children}</button>;}
function usePolling(path,interval=4000){
  const [data,setData]=useState(null),[error,setError]=useState('');
  const refresh=useCallback(async()=>{try{const result=await api(path);setData(result);setError('');return result;}catch(e){setError(e.message);return null;}},[path]);
  useEffect(()=>{let live=true;let busy=false;async function tick(){if(busy)return;busy=true;try{const result=await api(path);if(live){setData(result);setError('');}}catch(e){if(live)setError(e.message);}finally{busy=false;}}tick();const id=setInterval(tick,interval);return()=>{live=false;clearInterval(id);};},[path,interval]);
  return {data,error,refresh};
}
function Auth({onLogin,config,initial}){
  const params=new URLSearchParams(window.location.search);
  const [mode,setMode]=useState(initial|| (params.has('verify')?'verify':params.has('reset')?'reset':'login'));
  const [name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState('');
  const [error,setError]=useState(''),[message,setMessage]=useState(''),[demoLink,setDemoLink]=useState(''),[busy,setBusy]=useState(false);
  function change(next){setMode(next);setError('');setMessage('');setDemoLink('');setPassword('');if(!['verify','reset'].includes(next))history.replaceState({},'',location.pathname);}
  async function submit(e){
    e.preventDefault();setBusy(true);setError('');setMessage('');setDemoLink('');
    try{
      if(mode==='verify'){
        const r=await post('/auth/verify',{token:params.get('verify')});change('login');setMessage(r.message);
      }else if(mode==='reset'){
        const r=await post('/auth/reset',{token:params.get('reset'),password});change('login');setMessage(r.message);
      }else{
        const r=await post('/auth/'+mode,{name,email,password});
        if(r.user)onLogin(r.user);else{setMessage(r.message);setDemoLink(r.demoLink||'');}
      }
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  const title={login:'Welcome back.',register:'Make it a pizza night.',forgot:'Reset your password.',resend:'Resend verification.',verify:'Verify your email.',reset:'Choose a new password.','admin-login':'Store manager login.'}[mode];
  const label={login:'Sign in',register:'Create account',forgot:'Send reset link',resend:'Send verification link',verify:'Verify email',reset:'Set new password','admin-login':'Admin sign in'}[mode];
  return <div className="auth-shell">
    <div className="auth-visual"><Logo/><div className="auth-pitch"><span className="eyebrow light">FRESH FROM THE OVEN</span><h1>Good food.<br/>Great company.</h1><p>Handcrafted pizza, made to order and delivered to your door.</p></div><PizzaPhoto image="margherita" className="auth-pizza"/><span className="auth-foot">Made fresh. Made yours.</span></div>
    <div className="auth-panel"><div className="mobile-logo"><Logo/></div><div className="auth-card">
      {config?.mode==='demo'&&<span className="mode-tag">Local demo · no real payments</span>}
      <h1>{title}</h1><p className="muted">{mode==='admin-login'?'Manage orders, ingredients and low-stock alerts.':mode==='verify'?'Confirm this email to activate your account.':'Your next favourite pizza is waiting.'}</p>
      <Notice error={error} message={message}/>
      {demoLink&&<div className="demo-link"><strong>Demo email inbox</strong><p>SMTP is disabled in local demo mode. Open the simulated email link below.</p><a href={demoLink}>Open email link →</a></div>}
      <form onSubmit={submit} className="form">
        {mode==='register'&&<label>Full name<input required value={name} onChange={e=>setName(e.target.value)} placeholder="Your name" minLength={2} maxLength={80}/></label>}
        {!['verify','reset'].includes(mode)&&<label>Email address<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email"/></label>}
        {['login','register','reset','admin-login'].includes(mode)&&<label>Password<input type="password" required value={password} onChange={e=>setPassword(e.target.value)} minLength={['register','reset'].includes(mode)?8:1} placeholder={['register','reset'].includes(mode)?'At least 8 characters':'Enter password'} autoComplete={['register','reset'].includes(mode)?'new-password':'current-password'}/></label>}
        {mode==='login'&&<button type="button" className="text-button align-end" onClick={()=>change('forgot')}>Forgot password?</button>}
        <Button disabled={busy}>{busy?'Please wait…':label}</Button>
      </form>
      {mode==='admin-login'&&config?.mode==='demo'&&<div className="demo-link"><strong>Demo admin</strong><p>admin@oven.test<br/>DemoAdmin!2026</p><button className="text-button" onClick={()=>{setEmail('admin@oven.test');setPassword('DemoAdmin!2026');}}>Fill demo credentials</button></div>}
      <div className="auth-links">
        {mode==='login'?<><p>New here? <button className="text-button" onClick={()=>change('register')}>Create an account</button></p><button className="text-button muted" onClick={()=>change('resend')}>Resend verification</button></>:<button className="text-button" onClick={()=>change('login')}>← Back to customer sign in</button>}
      </div>
      {mode!=='admin-login'&&<button className="admin-entry" onClick={()=>change('admin-login')}>Store administration →</button>}
    </div></div>
  </div>;
}
function Header({user,tab,setTab,logout,config}){
  const nav=user.role==='admin'?[['overview','Overview'],['inventory','Inventory'],['admin-orders','Orders'],['alerts','Stock alerts']]:[['menu','Menu'],['builder','Build a pizza'],['orders','My orders']];
  return <header className="site-header"><div className="header-inner"><button className="brand-button" onClick={()=>setTab(user.role==='admin'?'overview':'menu')}><Logo/></button><nav aria-label="Main navigation">{nav.map(([id,label])=><button key={id} className={tab===id?'nav active':'nav'} onClick={()=>setTab(id)}>{label}</button>)}</nav><div className="account"><span className="avatar">{user.name.charAt(0).toUpperCase()}</span><span className="account-name">{user.name.split(' ')[0]}{config?.mode==='demo'&&<small>Demo mode</small>}</span><button className="text-button" onClick={logout}>Sign out</button></div></div></header>;
}
function Menu({user,catalog,onBuild,onPreset}){
  return <main className="page">
    <section className="hero"><div><span className="eyebrow light">FRESHLY BAKED · ALWAYS</span><h1>Pizza your way.<br/>Every single slice.</h1><p>Pick a kitchen favourite or create something completely your own. The good stuff starts here.</p><Button onClick={onBuild} className="cream">Build your pizza <span>→</span></Button></div><PizzaPhoto image="garden" className="hero-photo"/></section>
    <div className="section-heading"><div><span className="eyebrow">OUR MENU</span><h2>Kitchen favourites</h2><p className="muted">Fresh ingredients, real flavour, baked just for you.</p></div><button className="text-button" onClick={onBuild}>Make your own →</button></div>
    <div className="menu-grid">{catalog.pizzas.map(p=><article className="pizza-card" key={p.id}><PizzaPhoto image={p.image}/><div className="pizza-body"><h3>{p.name}</h3><p>{p.description}</p><div className="price-row"><strong>{rupees(p.price)}</strong><Button className="small" onClick={()=>onPreset(p.selection)}>Choose</Button></div></div></article>)}</div>
    <section className="bottom-banner"><div><h3>Something different in mind?</h3><p>Choose your crust, sauce, cheese and favourite toppings.</p></div><Button className="outline" onClick={onBuild}>Create a custom pizza</Button></section>
  </main>;
}
function SelectionSummary({catalog,selection,quantity=1}){
  const ids=[selection.base,selection.sauce,selection.cheese,...selection.vegetables].filter(Boolean);
  const selected=ids.map(id=>catalog.ingredients.find(x=>x.id===id)).filter(Boolean);
  const subtotal=selected.reduce((s,i)=>s+i.price,0)*quantity;
  return <><div className="summary-list">{selected.length?selected.map(i=><div key={i.id}><span>{i.name}{quantity>1&&' × '+quantity}</span><span>{rupees(i.price*quantity)}</span></div>):<p className="muted">Your ingredients will appear here.</p>}</div><div className="summary-total"><span>Pizza subtotal</span><strong>{rupees(subtotal)}</strong></div><small className="muted">Delivery {rupees(catalog.deliveryFee)} added at checkout.</small></>;
}
function Builder({catalog,selection,setSelection,onReview,onBack}){
  const [step,setStep]=useState(0),[quantity,setQuantity]=useState(1),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const steps=[['base','Choose your base','Start with the crust that suits your taste.'],['sauce','Choose your sauce','Add a layer of your favourite flavour.'],['cheese','Choose your cheese','Make it wonderfully melty.'],['vegetable','Choose your toppings','Mix and match as many as you like.']];
  const [category,title,desc]=steps[step];
  const chosen=category==='vegetable'?selection.vegetables:selection[category];
  function select(id){setError('');setSelection(s=>category==='vegetable'?{...s,vegetables:s.vegetables.includes(id)?s.vegetables.filter(x=>x!==id):[...s.vegetables,id]}:{...s,[category]:id});}
  async function next(){
    if(step<3){if(!chosen){setError('Please select an available ingredient.');return;}setStep(step+1);return;}
    setBusy(true);setError('');try{const q=await post('/orders/quote',{selection,quantity});onReview(q);}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <main className="page"><button className="text-button" onClick={onBack}>← Back to menu</button><div className="section-heading"><div><span className="eyebrow">MAKE IT YOURS</span><h1>Build your pizza</h1></div></div><div className="builder-grid">
    <section className="panel"><div className="steps">{steps.map(([id],i)=><button key={id} disabled={i>step} onClick={()=>{setStep(i);setError('');}} className={'step '+(i===step?'current':i<step?'done':'')}><span>{i<step?'✓':i+1}</span><small>{['Base','Sauce','Cheese','Toppings'][i]}</small></button>)}</div>
      <h2>{title}</h2><p className="muted">{desc}</p><Notice error={error}/><div className="choice-grid">{catalog.ingredients.filter(i=>i.category===category).map(i=>{
        const selected=category==='vegetable'?chosen.includes(i.id):chosen===i.id;
        return <button key={i.id} disabled={!i.available&&!selected} aria-pressed={selected} className={'choice '+(selected?'selected':'')} onClick={()=>select(i.id)}><span className="choice-check">{selected?'✓':category==='vegetable'?'＋':'○'}</span><span><strong>{i.name}</strong><small>{i.available?rupees(i.price):'Out of stock'}</small></span></button>;
      })}</div>{step===3&&<label className="quantity-label">Quantity <input type="number" min="1" max="10" value={quantity} onChange={e=>setQuantity(Number(e.target.value))}/></label>}
      <div className="row-between"><Button className="outline" onClick={()=>step?setStep(step-1):onBack()}>Back</Button><Button disabled={busy} onClick={next}>{busy?'Checking…':step===3?'Review order →':'Continue →'}</Button></div>
    </section><aside className="panel summary"><PizzaPhoto image="margherita"/><h3>Your creation</h3><SelectionSummary catalog={catalog} selection={selection} quantity={quantity||1}/></aside>
  </div></main>;
}
function loadRazorpay(){
  if(window.Razorpay)return Promise.resolve();
  return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://checkout.razorpay.com/v1/checkout.js';script.onload=resolve;script.onerror=()=>{script.remove();reject(new Error('Could not load Razorpay checkout. Check your internet connection.'));};document.head.appendChild(script);});
}
function Checkout({quote,config,user,onBack,onPaid,pendingOrder,onPending}){
  const [address,setAddress]=useState(pendingOrder?.address||''),[order,setOrder]=useState(pendingOrder||null);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[paymentData,setPaymentData]=useState(null);
  const details=order||quote;
  async function create(e){e.preventDefault();setBusy(true);setError('');try{const r=await post('/orders',{selection:quote.selection,quantity:quote.quantity,address});setOrder(r.order);onPending?.(r.order);}catch(e){setError(e.message);}finally{setBusy(false);}}
  async function confirm(data){
    setBusy(true);setError('');setPaymentData(data);
    try{const r=await post('/orders/'+order.id+'/confirm',data);onPaid(r.order);}catch(e){setError(e.message+' You can retry confirmation without charging again.');}finally{setBusy(false);}
  }
  async function pay(){
    if(config.paymentMode==='demo'){await confirm({success:true});return;}
    setBusy(true);setError('');
    try{
      await loadRazorpay();
      const checkout=new window.Razorpay({key:config.razorpayKey,amount:order.total,currency:'INR',name:'Oven & Crust',description:'Pizza order',order_id:order.gatewayId,
        prefill:{name:user.name,email:user.email},theme:{color:'#b64a32'},handler:data=>confirm(data),modal:{ondismiss:()=>setBusy(false)}});
      checkout.on('payment.failed',r=>{setError(r.error?.description||'Payment failed. Try again.');setBusy(false);});checkout.open();
    }catch(e){setError(e.message);setBusy(false);}
  }
  async function cancel(){setBusy(true);try{await post('/orders/'+order.id+'/cancel');onBack();}catch(e){setError(e.message);}finally{setBusy(false);}}
  return <main className="page"><button className="text-button" disabled={busy} onClick={onBack}>← {order?'My orders':'Builder'}</button><div className="section-heading"><div><span className="eyebrow">ALMOST THERE</span><h1>{order?'Complete payment':'Review your order'}</h1></div></div>
    <div className="builder-grid"><section className="panel"><h2>{order?'Checkout':'Delivery details'}</h2><Notice error={error}/>{order?<><div className="payment-notice"><strong>{config.paymentMode==='demo'?'Simulated test checkout':'Razorpay test checkout'}</strong><p>{config.paymentMode==='demo'?'This is local demo payment. No payment provider is contacted and no money is charged.':'Use only Razorpay test-mode payment methods. No real money is charged.'}</p><p>Order #{shortId(order.id)} · {rupees(order.total)}</p></div><div className="form"><Button disabled={busy} onClick={paymentData?()=>confirm(paymentData):pay}>{busy?'Processing…':paymentData?'Retry confirmation':config.paymentMode==='demo'?'Success — simulate payment':'Pay with Razorpay'}</Button>{!paymentData&&<Button className="outline" disabled={busy} onClick={cancel}>Cancel order</Button>}</div></>:<form onSubmit={create} className="form"><label>Delivery address<textarea required minLength={10} maxLength={300} value={address} onChange={e=>setAddress(e.target.value)} placeholder="House number, street, area, city and PIN code" rows={4}/></label><Button disabled={busy}>{busy?'Preparing checkout…':'Continue to payment →'}</Button></form>}</section>
    <aside className="panel summary"><h3>Order summary</h3><strong>{details.name||'Your pizza'} × {details.quantity}</strong><div className="summary-list">{details.items.map(i=><div key={i.id}><span>{i.name} × {i.quantity}</span><span>{rupees(i.price*i.quantity)}</span></div>)}<div><span>Delivery</span><span>{rupees(details.deliveryFee)}</span></div></div><div className="summary-total"><span>Total</span><strong>{rupees(details.total)}</strong></div></aside></div>
  </main>;
}
function Timeline({status}){
  const index=statuses.indexOf(status);
  return <div className="timeline">{statuses.map((s,i)=><div key={s} className={'timeline-step '+(i<=index?'complete':'')}><span>{i<index?'✓':i+1}</span><small>{s}</small></div>)}</div>;
}
function MyOrders({onResume}){
  const {data,error,refresh}=usePolling('/orders');
  const [message,setMessage]=useState(''),[actionError,setActionError]=useState('');
  async function cancel(id){try{await post('/orders/'+id+'/cancel');setMessage('Order cancelled.');await refresh();}catch(e){setActionError(e.message);}}
  return <main className="page"><div className="section-heading"><div><span className="eyebrow">TRACK YOUR PIZZA</span><h1>My orders</h1><p className="muted">Updates automatically every 4 seconds.</p></div><span className="live"><span/> Live updates</span></div><Notice error={actionError||error} message={message}/>
    {!data?<div className="panel">Loading your orders…</div>:!data.orders.length?<div className="panel empty-state"><h2>No orders yet.</h2><p>Your freshly baked pizzas will appear here once you order.</p></div>:<div className="order-list">{data.orders.map(o=><article className="panel order" key={o.id}><div className="row-between"><div><small className="muted">#{shortId(o.id)} · {when(o.createdAt)}</small><h3>{o.name} × {o.quantity}</h3></div><strong>{rupees(o.total)}</strong></div><p className="muted">{o.address}</p>{o.paymentState==='paid'?<Timeline status={o.status}/>:<div className="row-between"><span className="pill">{o.paymentState==='pending'&&o.expiresAt<=Date.now()?'Checkout expired':o.paymentState==='pending'?'Awaiting payment':'Cancelled'}</span>{o.paymentState==='pending'&&<div className="button-row">{o.expiresAt>Date.now()&&o.gatewayId&&<Button className="small" onClick={()=>onResume(o)}>Pay now</Button>}<Button className="outline small" onClick={()=>cancel(o.id)}>Cancel</Button></div>}</div>}</article>)}</div>}
  </main>;
}
function InventoryRow({item,onSave}){
  const [stock,setStock]=useState(item.stock),[threshold,setThreshold]=useState(item.threshold),[dirty,setDirty]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{if(!dirty){setStock(item.stock);setThreshold(item.threshold);}},[item.stock,item.threshold,dirty]);
  async function save(e){e.preventDefault();setBusy(true);setError('');try{await onSave(item.id,{stock:Number(stock),threshold:Number(threshold)});setDirty(false);}catch(e){setError(e.message);}finally{setBusy(false);}}
  return <form className="inventory-row" onSubmit={save}><div><strong>{item.name}</strong><small className="muted">{categories[item.category]} · {rupees(item.price)}</small>{error&&<small className="field-error">{error}</small>}</div>
    <span className={'pill '+(item.stock<item.threshold?'warning':'okay')}>{item.stock<item.threshold?'Low stock':'In stock'} · {item.available} free</span>
    <label>Stock<input aria-label={item.name+' stock'} required type="number" min="0" max="100000" value={stock} onChange={e=>{setStock(e.target.value);setDirty(true);}}/></label>
    <label>Threshold<input aria-label={item.name+' threshold'} required type="number" min="0" max="100000" value={threshold} onChange={e=>{setThreshold(e.target.value);setDirty(true);}}/></label>
    <Button className="small outline" disabled={!dirty||busy}>{busy?'Saving…':'Save'}</Button></form>;
}
function Admin({tab,setTab}){
  const {data,error,refresh}=usePolling('/admin/dashboard');
  const [actionError,setActionError]=useState(''),[message,setMessage]=useState(''),[filter,setFilter]=useState('all');
  const update=async(id,body)=>{await patch('/admin/inventory/'+id,body);setMessage('Inventory updated.');await refresh();};
  async function status(id,next){try{setActionError('');await patch('/admin/orders/'+id+'/status',{status:next});setMessage('Order status updated.');await refresh();}catch(e){setActionError(e.message);}}
  async function check(){try{await post('/admin/stock-check');await refresh();setMessage('Stock check completed.');}catch(e){setActionError(e.message);}}
  if(!data)return <main className="page"><Notice error={error}/><div className="panel">Loading store dashboard…</div></main>;
  const low=data.inventory.filter(i=>i.stock<i.threshold);
  const sales=data.orders.reduce((s,o)=>s+o.total,0);
  const labels={overview:'Store overview',inventory:'Ingredient inventory','admin-orders':'Manage orders',alerts:'Stock notifications'};
  return <main className="page admin-page"><div className="section-heading"><div><span className="eyebrow">STORE MANAGEMENT</span><h1>{labels[tab]}</h1><p className="muted">Oven & Crust kitchen operations</p></div><span className="live"><span/> Live updates</span></div><Notice error={actionError||error} message={message}/>
    {tab==='overview'&&<><div className="stats-grid">{[['Paid orders',data.orders.length],['Orders in kitchen',data.orders.filter(o=>o.status==='In Kitchen').length],['Low-stock items',low.length],['Total test sales',rupees(sales)]].map(([l,v])=><div className="panel stat" key={l}><small>{l}</small><strong>{v}</strong></div>)}</div><div className="admin-columns"><section className="panel"><div className="row-between"><h2>Recent orders</h2><button className="text-button" onClick={()=>setTab('admin-orders')}>View all →</button></div>{data.orders.length?data.orders.slice(0,5).map(o=><div className="simple-row" key={o.id}><div><strong>{o.customer.name}</strong><small>{o.name} · #{shortId(o.id)}</small></div><span className="pill">{o.status}</span></div>):<p className="muted">Paid orders will appear here.</p>}</section><section className="panel"><div className="row-between"><h2>Low stock</h2><button className="text-button" onClick={()=>setTab('inventory')}>Manage →</button></div>{low.length?low.map(i=><div className="simple-row" key={i.id}><strong>{i.name}</strong><span className="pill warning">{i.stock} units</span></div>):<p className="muted">All ingredients are above their thresholds.</p>}</section></div></>}
    {tab==='inventory'&&<section className="panel"><div className="row-between wrap"><h2>Ingredients ({data.inventory.length})</h2><select value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filter ingredients"><option value="all">All categories</option>{Object.entries(categories).map(([v,l])=><option value={v} key={v}>{l}</option>)}<option value="low">Low stock</option></select></div><p className="muted">Stock decreases after verified payment. Free stock excludes pending checkout reservations.</p>{data.inventory.filter(i=>filter==='all'||filter===i.category||filter==='low'&&i.stock<i.threshold).map(i=><InventoryRow key={i.id} item={i} onSave={update}/>)}</section>}
    {tab==='admin-orders'&&<div className="order-list">{data.orders.length?data.orders.map(o=><article className="panel order" key={o.id}><div className="row-between"><div><small className="muted">#{shortId(o.id)} · {when(o.createdAt)}</small><h3>{o.customer.name} · {o.name} × {o.quantity}</h3></div><strong>{rupees(o.total)}</strong></div><p className="muted">{o.customer.email} · {o.address}</p><p>{o.items.map(i=>i.name).join(' · ')}</p><Timeline status={o.status}/>{statuses.indexOf(o.status)<2&&<Button className="small" onClick={()=>status(o.id,statuses[statuses.indexOf(o.status)+1])}>Move to {statuses[statuses.indexOf(o.status)+1]}</Button>}</article>):<div className="panel empty-state"><h2>No paid orders yet.</h2><p>Orders appear after a successful checkout.</p></div>}</div>}
    {tab==='alerts'&&<section className="panel"><div className="row-between"><h2>Low-stock alerts</h2><Button className="small outline" onClick={check}>Check now</Button></div><p className="muted">The scheduled job checks stock every minute by default. Each low-stock episode triggers one alert; restocking resets it.</p>{data.notifications.length?data.notifications.map(n=><div className="simple-row" key={n.id}><div><strong>{n.subject}</strong><p>{n.message}</p><small>{when(n.createdAt)} · {n.mode==='demo'?'Demo email log':'SMTP sent'}</small></div><span className="pill warning">Low stock</span></div>):<p className="muted">No stock notifications yet.</p>}</section>}
  </main>;
}
function App(){
  const [user,setUser]=useState(null),[config,setConfig]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[tab,setTab]=useState('menu');
  const [catalog,setCatalog]=useState(null),[selection,setSelection]=useState(empty),[review,setReview]=useState(null),[pending,setPending]=useState(null),[builderKey,setBuilderKey]=useState(0);
  useEffect(()=>{Promise.all([api('/config'),api('/auth/me').catch(()=>null)]).then(([c,me])=>{setConfig(c);if(me?.user){setUser(me.user);setTab(me.user.role==='admin'?'overview':'menu');}}).catch(e=>setError(e.message)).finally(()=>setLoading(false));},[]);
  useEffect(()=>{if(user?.role==='user')api('/catalog').then(setCatalog).catch(e=>setError(e.message));},[user,tab]);
  function login(u){setUser(u);setTab(u.role==='admin'?'overview':'menu');setError('');}
  async function logout(){try{await post('/auth/logout');setUser(null);setCatalog(null);setReview(null);setPending(null);setSelection(empty);setError('');}catch(e){setError(e.message);}}
  function build(s=empty){setSelection(structuredClone(s));setReview(null);setPending(null);setBuilderKey(k=>k+1);setTab('builder');}
  if(loading)return <div className="loading"><Logo/><p>Opening the kitchen…</p></div>;
  if(!config)return <div className="loading"><Logo/><Notice error={error||'Could not connect to the API.'}/><Button onClick={()=>location.reload()}>Retry</Button></div>;
  if(!user)return <Auth config={config} onLogin={login}/>;
  return <><Header user={user} tab={tab} setTab={setTab} logout={logout} config={config}/>{error&&<div className="page"><Notice error={error}/></div>}
    {user.role==='admin'?<Admin tab={tab} setTab={setTab}/>:!catalog?<div className="loading">Loading the menu…</div>:tab==='menu'?<Menu user={user} catalog={catalog} onBuild={()=>build()} onPreset={build}/>:tab==='builder'?<Builder key={builderKey} catalog={catalog} selection={selection} setSelection={setSelection} onBack={()=>setTab('menu')} onReview={q=>{setReview(q);setPending(null);setTab('checkout');}}/>:tab==='checkout'&&(review||pending)?<Checkout key={pending?.id||'new'} quote={review} pendingOrder={pending} config={config} user={user} onPending={setPending} onBack={()=>{setTab(pending?'orders':'builder');}} onPaid={()=>{setPending(null);setReview(null);setTab('orders');}}/>:<MyOrders onResume={o=>{setPending(o);setReview(null);setTab('checkout');}}/>}
    <footer className="footer"><span>© Oven & Crust · Internship project</span><span>{config.mode==='demo'?'Local demo · No real orders or payments':'Test-mode ordering · No real payments'}</span></footer></>;
}
createRoot(document.getElementById('root')).render(<App/>);
