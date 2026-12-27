import {randomBytes, createHash, createHmac, timingSafeEqual} from 'node:crypto';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import Razorpay from 'razorpay';
import {HttpError} from './catalog.js';
export const token=()=>randomBytes(32).toString('hex');
export const hashToken=value=>createHash('sha256').update(value).digest('hex');
export const emailValid=email=>typeof email==='string' && email.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
export const passwordValid=p=>typeof p==='string' && p.length>=8 && Buffer.byteLength(p)<=72;
export const normalizeEmail=e=>typeof e==='string'?e.trim().toLowerCase():'';
export async function seedAdmin(store,config){
  if(!emailValid(config.adminEmail)||!passwordValid(config.adminPassword))throw new Error('Invalid admin email or password (8–72 bytes; connected mode requires 12+ characters).');
  const hash=await bcrypt.hash(config.adminPassword,12);
  return store.update(state=>{
    const email=normalizeEmail(config.adminEmail);
    const existing=state.users.find(u=>u.email===email);
    if(existing){
      if(existing.role!=='admin')throw new Error('Admin email is already used by a customer.');
      return;
    }
    state.users.push({id:token(),name:'Store Manager',email,passwordHash:hash,role:'admin',verified:true,version:0});
  });
}
export function makeMailer(config){
  if(!config.connected) return {send:async()=>{},mode:'demo'};
  const transport=nodemailer.createTransport({
    host:config.smtpHost,port:config.smtpPort,secure:config.smtpSecure,
    ...(config.smtpUser?{auth:{user:config.smtpUser,pass:config.smtpPass}}:{})
  });
  return {mode:'smtp',send:(to,subject,text)=>transport.sendMail({from:config.mailFrom,to,subject,text})};
}
export function makePayments(config){
  if(!config.connected)return {
    mode:'demo',
    async create(order){return {id:'demo_'+order.id,amount:order.total,currency:'INR'};},
    async verify(order){return 'demo_paid_'+order.id;}
  };
  const gateway=new Razorpay({key_id:config.razorpayKey,key_secret:config.razorpaySecret});
  return {
    mode:'razorpay',
    async create(order){
      return gateway.orders.create({amount:order.total,currency:'INR',receipt:order.id.slice(0,40)});
    },
    async verify(order,data){
      const {razorpay_order_id,razorpay_payment_id,razorpay_signature}=data||{};
      if(razorpay_order_id!==order.gatewayId || typeof razorpay_payment_id!=='string' ||
         typeof razorpay_signature!=='string' || !/^[a-f0-9]{64}$/i.test(razorpay_signature))
        throw new HttpError(400,'Invalid payment confirmation.');
      const expected=createHmac('sha256',config.razorpaySecret).update(order.gatewayId+'|'+razorpay_payment_id).digest();
      if(!timingSafeEqual(expected,Buffer.from(razorpay_signature,'hex')))throw new HttpError(400,'Payment signature could not be verified.');
      let payment=await gateway.payments.fetch(razorpay_payment_id);
      if(payment.order_id!==order.gatewayId || Number(payment.amount)!==order.total || payment.currency!=='INR')
        throw new HttpError(400,'Payment details do not match the order.');
      if(payment.status==='authorized'){
        try{payment=await gateway.payments.capture(razorpay_payment_id,order.total,'INR');}
        catch{payment=await gateway.payments.fetch(razorpay_payment_id);}
      }
      if(payment.status!=='captured')throw new HttpError(409,'Payment is not captured yet. Please retry confirmation.');
      return razorpay_payment_id;
    }
  };
}
export function createStockChecker(store,mailer,config){
  let checking=false;
  return async()=>{
    if(checking)return;
    checking=true;
    try {
      // Claim each notice atomically, and clear the latch after restock.
      const notices=await store.update(state=>{
        const found=[];
        for(const item of state.inventory){
          if(item.stock>=item.threshold){item.alerted=false;continue;}
          if(!item.alerted){item.alerted=true;found.push({...item});}
        }
        return found;
      });
      for(const item of notices){
        try {
          const subject='Low stock: '+item.name;
          const message=`${item.name} has ${item.stock} units remaining (threshold: ${item.threshold}). Please restock.`;
          await mailer.send(config.adminEmail,subject,message);
          await store.update(state=>{
            state.notifications.unshift({id:token(),subject,message,createdAt:new Date().toISOString(),mode:mailer.mode});
            state.notifications=state.notifications.slice(0,100);
          });
        } catch(error){
          await store.update(state=>{const found=state.inventory.find(i=>i.id===item.id);if(found)found.alerted=false;});
          console.error('Stock notification failed; retrying on next scheduled check.');
        }
      }
    } finally{checking=false;}
  };
}
