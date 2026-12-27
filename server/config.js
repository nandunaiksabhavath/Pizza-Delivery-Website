import 'dotenv/config';
import {randomBytes} from 'node:crypto';
import {resolve} from 'node:path';
export function loadConfig(env=process.env){
  const connected=env.APP_MODE==='connected';
  if(env.APP_MODE && !['demo','connected'].includes(env.APP_MODE)) throw new Error('APP_MODE must be demo or connected.');
  const config={
    connected, port:Number(env.PORT||4000), frontendUrl: env.FRONTEND_URL ||
             env.RENDER_EXTERNAL_URL ||
             'http://localhost:5173',
    demoPath:resolve(env.DEMO_DATA_PATH||'data/demo.json'), mongoUri:env.MONGODB_URI||'mongodb://127.0.0.1:27017',
    mongoDb:env.MONGODB_DB||'oven_and_crust', jwtSecret:env.JWT_SECRET||randomBytes(48).toString('hex'),
    cookieSecure:env.COOKIE_SECURE==='true', adminEmail:env.ADMIN_EMAIL||(connected?'':'admin@oven.test'),
    adminPassword:env.ADMIN_PASSWORD||(connected?'':'DemoAdmin!2026'),
    razorpayKey:env.RAZORPAY_KEY_ID||'', razorpaySecret:env.RAZORPAY_KEY_SECRET||'',
    smtpHost:env.SMTP_HOST||'', smtpPort:Number(env.SMTP_PORT||587), smtpSecure:env.SMTP_SECURE==='true',
    smtpUser:env.SMTP_USER||'', smtpPass:env.SMTP_PASS||'', mailFrom:env.MAIL_FROM||'',
    alertCron:env.STOCK_ALERT_CRON||'*/1 * * * *'
  };
  if(!Number.isInteger(config.port)||config.port<1||config.port>65535)throw new Error('Invalid PORT.');
  if(connected){
    if(!env.JWT_SECRET || config.jwtSecret.length<32)throw new Error('Set JWT_SECRET (at least 32 characters).');
    if(!config.adminEmail || config.adminPassword.length<12)throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters).');
    if(!config.razorpayKey.startsWith('rzp_test_') || !config.razorpaySecret)throw new Error('Set Razorpay TEST keys, not live keys.');
    if(!config.smtpHost || !config.mailFrom)throw new Error('Set SMTP_HOST and MAIL_FROM.');
  }
  return config;
}
