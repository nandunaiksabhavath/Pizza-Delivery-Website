// Prices are integer paise. The server is the only pricing authority.
const item = (id, category, name, rupees, stock = 60) =>
  ({ id, category, name, price: rupees * 100, stock, threshold: 20, alerted: false });
export const ingredients = [
  item('thin','base','Thin & crispy',159), item('classic','base','Classic hand-tossed',179),
  item('pan','base','Deep pan',199), item('wheat','base','Whole wheat',189), item('stuffed','base','Cheese-stuffed crust',239),
  item('tomato','sauce','Classic tomato',25), item('garlic','sauce','Roasted garlic',30),
  item('pesto','sauce','Basil pesto',35), item('bbq','sauce','Smoky barbecue',30), item('spicy','sauce','Fiery arrabbiata',35),
  item('mozzarella','cheese','Mozzarella',65), item('cheddar','cheese','Cheddar',70), item('vegan','cheese','Plant-based cheese',90),
  item('basil','vegetable','Fresh basil',15), item('pepper','vegetable','Bell pepper',25),
  item('onion','vegetable','Red onion',20), item('mushroom','vegetable','Mushrooms',30),
  item('olive','vegetable','Black olives',30), item('corn','vegetable','Sweet corn',25),
  item('paneer','vegetable','Paneer topping',55), item('chilli','vegetable','Red chilli',15)
];
export const pizzas = [
  {id:'margherita', name:'Classic Margherita', description:'Fresh basil, creamy mozzarella and tangy tomato.', image:'margherita', selection:{base:'thin', sauce:'tomato', cheese:'mozzarella', vegetables:['basil']}},
  {id:'garden', name:'Garden Party', description:'A colourful mix of bell pepper, olives, mushrooms and onion.', image:'garden', selection:{base:'classic', sauce:'tomato', cheese:'mozzarella', vegetables:['pepper','olive','mushroom','onion']}},
  {id:'paneer', name:'Fiery Paneer', description:'Golden paneer, red chilli and spicy arrabbiata.', image:'paneer', selection:{base:'pan', sauce:'spicy', cheese:'mozzarella', vegetables:['paneer','chilli','onion']}},
  {id:'cheese', name:'Cheese Lover', description:'Cheese-stuffed crust, roasted garlic and cheddar.', image:'cheese', selection:{base:'stuffed', sauce:'garlic', cheese:'cheddar', vegetables:[]}}
];
export const statuses = ['Order Received','In Kitchen','Sent to Delivery'];
export const deliveryFee = 2900;
export function initialState() {
  return {users:[], inventory:structuredClone(ingredients), orders:[], notifications:[]};
}
export class HttpError extends Error {
  constructor(status,message){super(message);this.status=status;}
}
export function quote(state, selection, quantity=1) {
  if(!selection || typeof selection !== 'object' || !Number.isInteger(quantity) || quantity<1 || quantity>10)
    throw new HttpError(400,'Choose pizza ingredients and a quantity from 1 to 10.');
  const {base,sauce,cheese,vegetables}=selection;
  if(!Array.isArray(vegetables) || vegetables.length>8 || new Set(vegetables).size!==vegetables.length)
    throw new HttpError(400,'Choose up to eight different toppings.');
  const pairs=[[base,'base'],[sauce,'sauce'],[cheese,'cheese'],...vegetables.map(v=>[v,'vegetable'])];
  const items=pairs.map(([id,category])=>{
    const found=state.inventory.find(x=>x.id===id && x.category===category);
    if(!found) throw new HttpError(400,'An ingredient selection is invalid.');
    return {id:found.id,name:found.name,category,price:found.price,quantity};
  });
  const subtotal=items.reduce((sum,x)=>sum+x.price*x.quantity,0);
  return {selection:{base,sauce,cheese,vegetables:[...vegetables]}, quantity,items,subtotal,deliveryFee,total:subtotal+deliveryFee};
}
export const isReserved = (o,now=Date.now()) => o.paymentState==='pending' && o.expiresAt>now;
export function available(state,id,exceptId=null) {
  const stock=state.inventory.find(x=>x.id===id)?.stock ?? 0;
  return stock-state.orders.filter(o=>o.id!==exceptId && isReserved(o))
    .reduce((sum,o)=>sum+(o.items.find(x=>x.id===id)?.quantity ?? 0),0);
}
export function checkStock(state,items,exceptId=null) {
  for(const x of items) if(available(state,x.id,exceptId)<x.quantity)
    throw new HttpError(409,`${x.name} is currently out of stock for this quantity.`);
}
