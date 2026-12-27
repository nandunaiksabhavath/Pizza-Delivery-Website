import {mkdir, readFile, writeFile, rename} from 'node:fs/promises';
import {dirname} from 'node:path';
import {MongoClient} from 'mongodb';
import {initialState} from './catalog.js';

// One versioned aggregate provides an atomic commit for order + inventory.
// Suitable for a small single-shop internship demo; split into collections and
// transactions for a larger deployment.
export class MemoryStore {
  constructor(state=initialState()){this.state=structuredClone(state);this.queue=Promise.resolve();}
  async read(){await this.queue;return structuredClone(this.state);}
  async save(_next){}
  async update(fn){
    const work=this.queue.then(async()=>{
      const next=structuredClone(this.state);
      const result=fn(next);
      await this.save(next);
      this.state=next;
      return structuredClone(result);
    });
    this.queue=work.catch(()=>{});
    return work;
  }
  async close(){}
}
export class FileStore extends MemoryStore {
  constructor(path,state){super(state);this.path=path;}
  static async open(path){
    await mkdir(dirname(path),{recursive:true});
    try{return new FileStore(path,JSON.parse(await readFile(path,'utf8')));}
    catch(error){
      if(error.code!=='ENOENT') throw error;
      const store=new FileStore(path,initialState());
      await store.save(store.state);return store;
    }
  }
  async save(next){
    await writeFile(this.path+'.tmp',JSON.stringify(next,null,2),{mode:0o600});
    await rename(this.path+'.tmp',this.path);
  }
}
export class MongoStore {
  constructor(client,collection){this.client=client;this.collection=collection;}
  static async open(uri,dbName='oven_and_crust'){
    const client=new MongoClient(uri,{serverSelectionTimeoutMS:10000});
    try {
      await client.connect();
      const collection=client.db(dbName).collection('shop_state');
      await collection.updateOne({_id:'shop'},{$setOnInsert:{version:0,state:initialState()}},{upsert:true});
      return new MongoStore(client,collection);
    } catch(error){await client.close();throw error;}
  }
  async read(){return (await this.collection.findOne({_id:'shop'})).state;}
  async update(fn){
    for(let attempt=0;attempt<30;attempt++){
      const current=await this.collection.findOne({_id:'shop'});
      const next=current.state;
      const result=fn(next);
      const write=await this.collection.updateOne({_id:'shop',version:current.version},{$set:{state:next},$inc:{version:1}});
      if(write.modifiedCount===1)return result;
    }
    throw Object.assign(new Error('The shop is busy. Please retry.'),{status:503});
  }
  async close(){await this.client.close();}
}
