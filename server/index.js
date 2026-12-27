import cron from 'node-cron';
import {loadConfig} from './config.js';
import {FileStore,MongoStore} from './store.js';
import {seedAdmin,makeMailer,makePayments,createStockChecker} from './services.js';
import {createApp} from './app.js';
try {
  const config=loadConfig();
  if(!cron.validate(config.alertCron))throw new Error('Invalid STOCK_ALERT_CRON expression.');
  const store=config.connected?await MongoStore.open(config.mongoUri,config.mongoDb):await FileStore.open(config.demoPath);
  await seedAdmin(store,config);
  const mailer=makeMailer(config),payments=makePayments(config),checkLowStock=createStockChecker(store,mailer,config);
  const app=createApp({store,config,mailer,payments,checkLowStock});
  const server = app.listen(
    config.port,
    config.connected && process.env.RENDER === 'true'
        ? '0.0.0.0'
        : '127.0.0.1',
    () => console.log("Server started successfully")
);
  const job=cron.schedule(config.alertCron,()=>checkLowStock().catch(()=>console.error('Scheduled stock check failed.')));
  const stop=()=>{job.stop();server.close(async()=>{await store.close();process.exit(0);});};
  process.on('SIGINT',stop);process.on('SIGTERM',stop);
}catch(error){console.error('Startup failed:',error.message);process.exit(1);}
