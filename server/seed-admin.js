import {loadConfig} from './config.js';
import {FileStore,MongoStore} from './store.js';
import {seedAdmin} from './services.js';
const config=loadConfig();
const store=config.connected?await MongoStore.open(config.mongoUri,config.mongoDb):await FileStore.open(config.demoPath);
try{await seedAdmin(store,config);console.log('Admin account exists:',config.adminEmail);}
finally{await store.close();}
