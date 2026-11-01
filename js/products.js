/* The catalogue is only loaded through the running server API. */
window.LUXORA_PRODUCTS_READY = fetch('/api/products', { cache:'no-store' })
  .then(response => { if (!response.ok) throw new Error('Store server is unavailable.'); return response.json(); })
  .then(data => { window.LUXORA_PRODUCTS = Array.isArray(data) ? data : []; return window.LUXORA_PRODUCTS; })
  .catch(error => { console.error(error); window.LUXORA_PRODUCTS = []; return window.LUXORA_PRODUCTS; });

window.LUXORA_CATEGORIES = [
  {id:'jackets',name:'Jackets',count:'Outerwear',image:'photo-1591047139829-d91aecb6caea'},
  {id:'pants',name:'Pants',count:'Easy fits',image:'photo-1473966968600-fa801b869a1a'},
  {id:'shirts',name:'Shirts',count:'Everyday',image:'photo-1598033129183-c4f50c736f10'},
  {id:'trousers',name:'Trousers',count:'Modern tailoring',image:'photo-1515886657613-9f3515b0c78f'},
  {id:'artificial-glasses',name:'Artificial glasses',count:'Sun frames',image:'photo-1511499767150-a48a237f0083'},
  {id:'lens-glasses',name:'Lens glasses',count:'Optical style',image:'photo-1508296695146-257a814070b4'},
  {id:'watches',name:'Watches',count:'Quiet details',image:'photo-1523275335684-37898b6baf30'},
  {id:'more',name:'More to love',count:'Accessories',image:'photo-1553062407-98eeb64c6a62'}
];
