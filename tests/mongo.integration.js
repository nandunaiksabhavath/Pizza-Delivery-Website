import test from 'node:test';
import assert from 'node:assert/strict';
import {MongoMemoryServer} from 'mongodb-memory-server-core';
import {MongoStore} from '../server/store.js';
import {initialState} from '../server/catalog.js';
test('real MongoDB adapter: atomic concurrent commits and persistence', {timeout:180000}, async()=>{
  const memory=process.env.TEST_MONGODB_URI?null:await MongoMemoryServer.create({instance:{args:['--nounixsocket','--setParameter','diagnosticDataCollectionEnabled=false']}});
  let store;
  const db='oven_test_'+Date.now();
  try{
    const uri=process.env.TEST_MONGODB_URI||memory.getUri();
    store=await MongoStore.open(uri,db);
    await Promise.all(Array.from({length:8},()=>store.update(s=>{s.inventory[0].stock--;return true;})));
    assert.equal((await store.read()).inventory[0].stock,initialState().inventory[0].stock-8);
    await store.close();store=await MongoStore.open(uri,db);
    assert.equal((await store.read()).inventory[0].stock,52);
  }finally{if(store){await store.client.db(db).dropDatabase();await store.close();}if(memory)await memory.stop();}
});
