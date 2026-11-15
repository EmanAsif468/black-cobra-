(function(){
  'use strict';
  let products = window.LUXORA_PRODUCTS || [];
  const categories = window.LUXORA_CATEGORIES || [];
  const CART_KEY = 'luxora-demo-cart-v1';
  const WISH_KEY = 'luxora-demo-wishlist-v1';
  const getJSON = (key, fallback) => { try { const value = JSON.parse(localStorage.getItem(key)); return value ?? fallback; } catch (_) { return fallback; } };
  let cart = getJSON(CART_KEY, {});
    let selectedSize = '';
      let selectedPower = '';
  let wishlist = getJSON(WISH_KEY, []);
  let orders = [];
    let isMemberNow = false;
  let toastTimer;

  const imageUrl = (image, width=900) => (/^https:\/\//i.test(String(image||'')) || String(image||'').startsWith('/assets/uploads/')) ? image : `https://images.unsplash.com/${image}?auto=format&fit=crop&w=${width}&q=86`;
  const formatPrice = value => `PKR ${Number(value).toLocaleString('en-PK')}`;
    const WHATSAPP_URL = 'https://wa.me/923296363295?text=' + encodeURIComponent('Hello BLACK COBRA, I have a question about your collection.');
    function renderWhatsAppButton(){
    if(document.querySelector('.whatsapp-float')) return;
    const link=document.createElement('a');
    link.className='whatsapp-float';
    link.href=WHATSAPP_URL;
    link.target='_blank';
    link.rel='noopener';
    link.setAttribute('aria-label','Chat with us on WhatsApp');
    link.innerHTML='<svg viewBox="0 0 24 24" width="30" height="30" fill="#fff" aria-hidden="true"><path d="M20.5 3.5A11.8 11.8 0 0 0 12 0C5.4 0 .1 5.3.1 11.9c0 2.1.5 4.1 1.6 5.9L0 24l6.3-1.6a11.9 11.9 0 0 0 5.7 1.5c6.6 0 11.9-5.3 11.9-11.9 0-3.2-1.2-6.2-3.4-8.5zM12 21.8c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4a9.9 9.9 0 0 1-1.5-5.3C2.2 6.4 6.5 2.1 12 2.1c2.6 0 5.1 1 7 2.9a9.8 9.8 0 0 1 2.9 7c0 5.5-4.4 9.8-9.9 9.8zm5.4-7.3c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.1-1.2-.4-2.3-1.4-.9-.8-1.4-1.7-1.6-2-.2-.3 0-.5.1-.6l.4-.5c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.2-.3-.3-.6-.4z"/></svg>';
    document.body.append(link);
  }
   const memberPrice = value => Math.round(Number(value) * .95 / 100) * 100; 
  const titleCase = value => String(value || '').replaceAll('-', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
  const productById = id => products.find(item => item.id === id);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const save = () => { localStorage.setItem(CART_KEY, JSON.stringify(cart)); localStorage.setItem(WISH_KEY, JSON.stringify(wishlist)); updateCounts(); };

  function showToast(message){
    let toast = document.querySelector('.toast');
    if(!toast){ toast=document.createElement('div'); toast.className='toast'; toast.setAttribute('role','status'); toast.setAttribute('aria-live','polite'); document.body.append(toast); }
    toast.textContent = message; toast.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>toast.classList.remove('show'),2400);
  }

  function renderHeader(){
    const host=document.getElementById('site-header'); if(!host) return;
    host.innerHTML=`<div class="announcement">A softer point of view · complimentary delivery over PKR 18,000</div>
      <header class="site-header"><a class="brand" href="index.html" aria-label="BLACK COBRA home"><img class="brand-logo" src="assets/logoBC.jpeg" alt="BLACK COBRA logo"><span><span class="brand-name">BLACK COBRA</span><span class="brand-sub">CONSIDERED LIVING</span></span></a>
      <nav class="main-nav" aria-label="Main navigation"><a href="index.html">Home</a><a href="shop.html">Shop all</a><a href="shop.html?gender=women">Women</a><a href="shop.html?gender=men">Men</a><a href="shop.html?sort=newest">New arrivals</a><a href="index.html#categories">Categories</a><a href="membership.html">The Circle</a><a href="contact.html">Contact us</a></nav>
      <div class="header-actions"><a class="icon-link" href="shop.html?focus=search" aria-label="Search collection">⌕</a><a class="icon-link" href="account.html" aria-label="Your account">♙</a><a class="icon-link" href="wishlist.html" aria-label="Wishlist">♡<span class="count-badge" id="wishlist-count">0</span></a><a class="icon-link" href="cart.html" aria-label="Shopping bag">▱<span class="count-badge" id="cart-count">0</span></a><button class="menu-toggle" aria-label="Open navigation" aria-expanded="false">☰</button></div>
      </header><nav class="mobile-menu" aria-label="Mobile navigation"><a href="index.html">Home</a><a href="shop.html?gender=women">Women</a><a href="shop.html?gender=men">Men</a><a href="shop.html?sort=newest">New arrivals</a><a href="index.html#categories">Categories</a><a href="membership.html">The BLACK COBRA Circle</a><a href="account.html">Your account</a><a href="wishlist.html">Wishlist</a><a href="cart.html">Shopping bag</a><a href="${WHATSAPP_URL}" target="_blank" rel="noopener">WhatsApp us</a></nav>`;
  }

    function renderFooter(){
    const host=document.getElementById('site-footer'); if(!host) return;
    host.innerHTML=`<footer class="site-footer"><div class="wrap"><div class="footer-main"><div class="footer-brand"><a class="brand" href="index.html"><img class="brand-logo" src="assets/logoBC.jpeg" alt="BLACK COBRA logo"><span><span class="brand-name">BLACK COBRA</span><span class="brand-sub">CONSIDERED LIVING</span></span></a><p>A quieter kind of statement. Thoughtful pieces for the life you already live.</p></div><div class="footer-col"><h3>Explore</h3><a href="shop.html?gender=women">Women</a><a href="shop.html?gender=men">Men</a><a href="shop.html">Shop all</a><a href="shop.html?sort=newest">New arrivals</a><a href="index.html#categories">Categories</a><a href="membership.html">The Circle</a></div><div class="footer-col"><h3>Your edit</h3><a href="account.html">Your account</a><a href="wishlist.html">Wishlist</a><a href="cart.html">Shopping bag</a><a href="membership.html#join">Membership preview</a></div><div class="footer-col"><h3>Follow the edit</h3><div class="social-icons" style="display:flex;gap:16px;align-items:center;margin-top:8px"><a href="${WHATSAPP_URL}" target="_blank" rel="noopener" aria-label="WhatsApp" title="WhatsApp"><svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#25D366"/><path d="M12 5a7 7 0 0 0-6.1 10.4L5 19l3.7-.9A7 7 0 1 0 12 5z" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg></a><a href="#" target="_blank" rel="noopener" aria-label="Instagram" title="Instagram"><svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><defs><linearGradient id="ig-grad" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#feda75"/><stop offset="0.5" stop-color="#d62976"/><stop offset="1" stop-color="#4f5bd5"/></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig-grad)"/><rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="16.2" cy="7.8" r="0.9" fill="#fff"/></svg></a><a href="#" target="_blank" rel="noopener" aria-label="TikTok" title="TikTok"><svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" fill="#000"/><path d="M13.5 6v8.2a2.6 2.6 0 1 1-2.6-2.6" fill="none" stroke="#25F4EE" stroke-width="1.8" stroke-linecap="round" transform="translate(-0.6,-0.6)"/><path d="M13.5 6v8.2a2.6 2.6 0 1 1-2.6-2.6" fill="none" stroke="#FE2C55" stroke-width="1.8" stroke-linecap="round" transform="translate(0.6,0.6)"/><path d="M13.5 6v8.2a2.6 2.6 0 1 1-2.6-2.6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg></a><a href="#" target="_blank" rel="noopener" aria-label="Pinterest" title="Pinterest"><svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#E60023"/><text x="12" y="16.5" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#fff">P</text></svg></a></div></div></div><div class="footer-bottom"><span>© 2026 BLACK COBRA STUDIO</span><a href="privacy.html">Privacy policy</a><span>Member pricing shown is illustrative. Checkout currently supports cash on delivery.</span></div></div></footer>`;
  }

  function updateCounts(){
    const cartCount=Object.values(cart).reduce((sum,qty)=>sum+Number(qty||0),0);
    const cartBadge=document.getElementById('cart-count'); const wishBadge=document.getElementById('wishlist-count');
    if(cartBadge) cartBadge.textContent=cartCount; if(wishBadge) wishBadge.textContent=wishlist.length;
  }

    function productCard(item){
    const loved=wishlist.includes(item.id);
    const stock=Number(item.stock ?? 0); const unavailable=stock<1;
    return `<article class="product-card ${unavailable?'is-out-of-stock':''}" data-product-id="${safe(item.id)}"><div class="product-visual"><a href="product.html?id=${encodeURIComponent(item.id)}" aria-label="View ${safe(item.name)}"><img src="${safe(imageUrl(item.image,760))}" alt="${safe(item.name)} in ${safe(item.tone)}" loading="lazy"><span class="product-label">${unavailable?'Sold out':safe(item.label)}</span></a><button class="heart-button ${loved?'is-active':''}" type="button" data-wishlist="${safe(item.id)}" aria-label="${loved?'Remove':'Add'} ${safe(item.name)} ${loved?'from':'to'} wishlist">${loved?'♥':'♡'}</button><button class="quick-add" type="button" data-add="${safe(item.id)}" ${unavailable?'disabled':''}>${unavailable?'Sold out':`Quick add · ${formatPrice(item.price)}`}</button></div><div class="product-info"><div class="product-meta"><h3 class="product-name"><a href="product.html?id=${encodeURIComponent(item.id)}">${safe(item.name)}</a></h3><span class="product-category">${safe(categoryName(item.category))} · ${unavailable?'Out of stock':`${stock} available`}</span></div><div class="product-prices"><span class="regular-price">${formatPrice(item.price)}</span>${isMemberNow?`<span class="member-price">${formatPrice(memberPrice(item.price))}</span>`:''}</div>${isMemberNow?'<span class="member-tag">Member price applied</span>':'<span class="member-tag">Join the Circle for member price</span>'}</div></article>`;
  }

  function categoryName(id){ const found=categories.find(item=>item.id===id); return found?found.name:titleCase(id); }
  function renderCategories(){
    const grid=document.getElementById('category-grid'); if(!grid) return;
    grid.innerHTML=categories.map((category,index)=>`<a class="category-card" href="shop.html?category=${encodeURIComponent(category.id)}"><img src="${safe(imageUrl(category.image,700))}" alt="Shop ${safe(category.name)}" loading="lazy"><span class="category-info"><strong>${safe(category.name)}</strong><span>${safe(category.count)} ↗</span></span></a>`).join('');
  }

  function renderHomeProducts(){
    const host=document.getElementById('home-products'); if(!host) return;
    host.innerHTML=products.slice(0,8).map(productCard).join('');
  }
    function renderPagination(current, pages){
    let box=document.getElementById('shop-pagination');
    if(!box){
      box=document.createElement('nav');
      box.id='shop-pagination';
      box.className='pagination';
      box.setAttribute('aria-label','Pages');
      document.getElementById('shop-products').after(box);
    }
    if(pages<=1){ box.innerHTML=''; return; }
    const pageUrl=page=>{ const url=new URL(location.href); url.searchParams.set('page',page); return url.pathname.split('/').pop()+url.search; };
    let html='';
    if(current>1) html+=`<a class="page-link" href="${pageUrl(current-1)}">Prev</a>`;
    for(let p=1;p<=pages;p++) html+=`<a class="page-link ${p===current?'active':''}" href="${pageUrl(p)}">${p}</a>`;
    if(current<pages) html+=`<a class="page-link" href="${pageUrl(current+1)}">Next</a>`;
    box.innerHTML=html;
  }

  function renderShop(){
    const host=document.getElementById('shop-products'); if(!host) return;
    const search=document.getElementById('shop-search'); const select=document.getElementById('category-filter'); const sortSelect=document.getElementById('sort-filter');
    const params=new URLSearchParams(location.search); const initialCategory=params.get('category') || 'all';
    const genderParam=params.get('gender');
const genderLabel=genderParam==='men'?'Men':genderParam==='women'?'Women':'';
    if(select){ select.innerHTML='<option value="all">All categories</option>'+categories.map(category=>`<option value="${safe(category.id)}">${safe(category.name)}</option>`).join(''); select.value=categories.some(category=>category.id===initialCategory)?initialCategory:'all'; }
    if(sortSelect && ['newest','price-low','price-high'].includes(params.get('sort'))) sortSelect.value=params.get('sort');
    const pills=document.getElementById('shop-category-pills');
    if(pills) pills.innerHTML=`<a class="category-pill ${select?.value==='all'?'active':''}" href="shop.html">All pieces</a>`+categories.map(category=>`<a class="category-pill ${select?.value===category.id?'active':''}" href="shop.html?category=${encodeURIComponent(category.id)}">${safe(category.name)}</a>`).join('');
        const apply=()=>{
      const term=(search?.value||'').trim().toLowerCase(); const category=select?.value||'all'; const sort=sortSelect?.value||'featured';
      let filtered=products.filter(item=>(genderParam?item.gender===genderParam:true)&&(category==='all'||item.category===category)&&(!term||`${item.name} ${item.category} ${item.tone} ${item.description}`.toLowerCase().includes(term)));
      const isDefaultView=category==='all'&&!term&&sort==='featured';
      if(sort==='newest') filtered=[...filtered].reverse(); else if(sort==='price-low') filtered.sort((a,b)=>a.price-b.price); else if(sort==='price-high') filtered.sort((a,b)=>b.price-a.price);
      if(isDefaultView) filtered=categories.flatMap(cat=>filtered.filter(item=>item.category===cat.id));
      const count=document.getElementById('results-count'); if(count) count.textContent=`Showing ${filtered.length} ${filtered.length===1?'piece':'pieces'}`;
      const empty=document.getElementById('shop-empty');
      if(!filtered.length){host.innerHTML=''; empty?.classList.remove('hidden'); renderPagination(1,1); return;}
      empty?.classList.add('hidden');
      const PER_PAGE = 7;
      const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
      const current = Math.min(Math.max(1, requestedPage), pages);
      const pageItems = filtered.slice((current - 1) * PER_PAGE, current * PER_PAGE);
      if(isDefaultView){
        host.innerHTML=categories.map(cat=>{
          const group=pageItems.filter(item=>item.category===cat.id);
          if(!group.length) return '';
          return `<section class="shop-category-section"><div class="shop-group-heading"><div><span class="eyebrow">${safe(cat.count)}</span><h2>${safe(cat.name)}</h2></div><a class="text-link" href="shop.html?category=${encodeURIComponent(cat.id)}">Shop ${safe(cat.name.toLowerCase())} <span>↗</span></a></div><div class="product-grid product-grid-wide">${group.map(productCard).join('')}</div></section>`;
        }).join('');
      } else {
        host.innerHTML = pageItems.map(productCard).join('');
      }
      renderPagination(current, pages);
    };
        let requestedPage=Number(params.get('page'))||1;
    const applyFresh=()=>{ requestedPage=1; apply(); };
    search?.addEventListener('input',applyFresh); select?.addEventListener('change',()=>{ if(pills) pills.querySelectorAll('.category-pill').forEach((el,i)=>el.classList.toggle('active',i===categories.findIndex(cat=>cat.id===select.value)+1 || (select.value==='all'&&i===0))); apply(); }); sortSelect?.addEventListener('change',apply);
    document.getElementById('clear-filters')?.addEventListener('click',()=>{if(search)search.value='';if(select)select.value='all';if(sortSelect)sortSelect.value='featured';apply();});
    if(params.get('focus')==='search') setTimeout(()=>search?.focus(),180);
    apply();
  }
        function powerListHtml(item){
    const power = (item.sizeGuide && item.sizeGuide.power) || {};
    const entries = Object.entries(power);
    const rowStyle = 'display:grid;grid-template-columns:1fr auto;align-items:center;gap:24px;padding:12px 0;border-bottom:1px solid #e6e5df;font-size:14px;color:#1f1f1d;';
    const labelStyle = 'font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#85867f;margin:20px 0 12px;';
    const emptyStyle = 'font-size:14px;color:#5f605a;margin:12px 0 0;';
    const rows = entries.map(([key, qty]) => {
      const available = Number(qty) > 0;
      return `<div style="${rowStyle}"><span>${safe(key)}</span>${available
        ? `<button type="button" class="power-option" data-power="${safe(key)}" data-max="${Number(qty)}" style="border:1px solid #1f1f1d;background:#fff;padding:6px 14px;font:inherit;font-size:12px;cursor:pointer;">Select · ${Number(qty)} available</button>`
        : '<span style="color:#9a9a92;text-align:right;">Not available</span>'}</div>`;
    }).join('');
    return `<div style="max-width:440px;margin:0 0 24px;"><p style="${labelStyle}">Power availability</p>${rows || `<p style="${emptyStyle}">No power details added yet.</p>`}<p id="power-chosen" style="font-size:13px;color:#5f605a;margin:12px 0 0;">No power selected</p></div>`;
  }
      function renderProduct(){
    const host=document.getElementById('product-detail'); if(!host) return;
    const params=new URLSearchParams(location.search);
    const item=productById(params.get('id'))||products[0];
    if(!item){host.innerHTML='<div class="cart-empty"><h2>That product is unavailable.</h2><a class="button button-dark" href="shop.html">Browse the collection <span>↗</span></a></div>';return;}
      
    const sizesData=item.sizes||{};
    const hasSizes=Object.keys(sizesData).length>0;
    const guideData=item.sizeGuide||{};
    const guideRows=['XS','S','M','L','XL'].filter(size=>guideData[size]&&(guideData[size].chest||guideData[size].length));
    const sizeGuideHtml=guideRows.length?`<details class="size-guide"><summary>Size guide</summary><table><thead><tr><th>Size</th><th>Chest (in)</th><th>Length (in)</th></tr></thead><tbody>${guideRows.map(size=>`<tr><td>${size}</td><td>${safe(guideData[size].chest||'–')}</td><td>${safe(guideData[size].length||'–')}</td></tr>`).join('')}</tbody></table><p>Measurements are approximate. Check the product details before ordering.</p></details>`:'';
    const sizesHtml=hasSizes?`<div class="size-availability"><div class="variant-label"><span>Size <strong id="size-chosen"></strong></span><span>${Number(item.stock||0)>0?'In stock':'Sold out'}</span></div><div class="size-options">${['XS','S','M','L','XL'].map(size=>{const qty=Number(sizesData[size]||0);return `<button type="button" class="size-option ${qty<1?'is-unavailable':''}" data-size="${size}" ${qty<1?'disabled':''} title="${qty<1?'Not available':qty+' available'}">${size}</button>`;}).join('')}</div><p class="discount-note">${['XS','S','M','L','XL'].filter(size=>Number(sizesData[size]||0)>0).map(size=>`${size}: ${Number(sizesData[size])} left`).join(' · ')||'Currently unavailable in all sizes'}</p></div>`:'';
    const breadcrumb=document.getElementById('product-breadcrumb'); if(breadcrumb) breadcrumb.textContent=item.name;
    document.title=`${item.name} — BLACK COBRA`;
    const secondary=products.find(other=>other.category===item.category&&other.id!==item.id);
    host.innerHTML=`<div class="product-gallery"><div class="product-main-image"><img src="${safe(imageUrl(item.image,1200))}" alt="${safe(item.name)} — ${safe(item.tone)}" fetchpriority="high"></div><div class="product-thumb"><img src="${safe(imageUrl(secondary?.image||item.image,650))}" alt="${safe(item.name)} detail view" loading="lazy"></div><div class="product-thumb"><img src="${safe(imageUrl('photo-1529139574466-a303027c1d8b',650))}" alt="BLACK COBRA styling inspiration" loading="lazy"></div></div>
    <div class="detail-info"><span class="eyebrow">${safe(item.label)} · BLACK COBRA STUDIO</span><h1>${safe(item.name)}</h1><span class="detail-category">${item.gender==='men'?'Men':'Women'} / ${safe(categoryName(item.category))} / ${safe(item.tone)} · ${Number(item.stock||0)} available</span>${item.category==='lens-glasses'?powerListHtml(item):sizesHtml+sizeGuideHtml}<div class="detail-price-row"><span class="regular-price">${formatPrice(item.price)}</span>${isMemberNow?`<span class="member-price">${formatPrice(memberPrice(item.price))}</span>`:''}</div><p class="discount-note">${isMemberNow?'Member price applied':'Join the Circle to get member price'}</p><hr class="detail-rule"><p class="detail-description">${safe(item.description)}</p><div class="detail-quantity"><button type="button" data-quantity="minus" aria-label="Decrease quantity">−</button><span id="detail-qty">1</span><button type="button" data-quantity="plus" aria-label="Increase quantity">+</button></div><div class="detail-actions"><button type="button" class="button button-dark" data-add-detail="${safe(item.id)}" ${Number(item.stock||0)<1?'disabled':''}>${Number(item.stock||0)<1?'Sold out':'Add to bag <span>↗</span>'}</button><button type="button" class="detail-heart ${wishlist.includes(item.id)?'is-active':''}" data-wishlist="${safe(item.id)}" aria-label="Toggle wishlist">${wishlist.includes(item.id)?'♥':'♡'}</button></div><p class="delivery-note"><span>◇</span><span>Cash on delivery · Free delivery on orders over PKR 18,000; PKR 300 below.</span></p><hr class="detail-rule"><p class="detail-description" id="size-info"><strong>Good to know</strong><br>Product materials, fit, availability, and specifications are supplied by the store owner. Please check product details before ordering.</p></div>`;
    const related=document.getElementById('related-products'); if(related) related.innerHTML=products.filter(p=>p.category===item.category&&p.id!==item.id).concat(products.filter(p=>p.category!==item.category)).slice(0,4).map(productCard).join('');
  }

  function renderWishlist(){
    const host=document.getElementById('wishlist-products'); if(!host) return;
    const saved=products.filter(item=>wishlist.includes(item.id)); host.innerHTML=saved.map(productCard).join('');
    document.getElementById('wishlist-empty')?.classList.toggle('hidden',saved.length>0);
  }

  function cartTotal(){return Object.entries(cart).reduce((sum,[key,qty])=>sum+(productById(parseCartKey(key).id)?.price||0)*Number(qty||0),0);}
     function renderCart(){
    const host=document.getElementById('cart-content'); if(!host) return;
    const items=Object.entries(cart)
      .map(([key,qty])=>{const {id,size}=parseCartKey(key);return {key,qty:Number(qty),id,size};})
      .filter(x=>productById(x.id)&&x.qty>0);
    if(!items.length){host.innerHTML=`<div class="cart-empty"><div class="empty-icon">▱</div><h2>Your bag is taking a quiet moment.</h2><p>Find a piece you love and it will be waiting here.</p><a class="button button-dark" href="shop.html">Explore the collection <span>↗</span></a></div>`;return;}
        const stockOf=x=>{const item=productById(x.id);if(x.size&&item.category==='lens-glasses')return Number((item.sizeGuide?.power||{})[x.size]||0);return x.size?Number(item.sizes?.[x.size]||0):Number(item.stock||0);};
    const total=cartTotal();
    const hasStockIssues=items.some(x=>x.qty>Math.min(stockOf(x),100));
    const delivery=total>=18000?0:300;
    host.innerHTML=`<div class="cart-items">${items.map(x=>{
      const item=productById(x.id);const stock=stockOf(x);const max=Math.min(stock,100);
      return `<article class="cart-row"><a class="cart-thumb" href="product.html?id=${encodeURIComponent(x.id)}"><img src="${safe(imageUrl(item.image,350))}" alt="${safe(item.name)}"></a><div><h2 class="cart-item-name"><a href="product.html?id=${encodeURIComponent(x.id)}">${safe(item.name)}</a></h2><div class="cart-item-category">${safe(categoryName(item.category))}${x.size?(item.category==='lens-glasses'?' · Power '+safe(x.size):' · Size '+safe(x.size)):''} · ${stock} available</div><div class="cart-item-price">${formatPrice(item.price)} <span class="regular-price">/ illustrative member example ${formatPrice(memberPrice(item.price))}</span></div><div class="quantity-control"><button data-cart-qty="minus" data-id="${safe(x.key)}" aria-label="Decrease ${safe(item.name)} quantity">−</button><span>${x.qty}${x.qty>max?' · only '+max+' orderable':''}</span><button data-cart-qty="plus" data-id="${safe(x.key)}" aria-label="Increase ${safe(item.name)} quantity" ${x.qty>=max?'disabled':''}>+</button></div><button class="remove-item" data-remove="${safe(x.key)}">Remove</button></div><div class="cart-row-total">${formatPrice(item.price*x.qty)}</div></article>`;
    }).join('')}</div><aside class="order-summary"><h2>Order summary</h2><div class="summary-line"><span>Subtotal</span><span>${formatPrice(total)}</span></div><div class="summary-line"><span>Delivery</span><span>${delivery?formatPrice(delivery):'Free'}</span></div><div class="summary-line summary-total"><span>Estimated total</span><span>${formatPrice(total+delivery)}</span></div><button class="button button-dark" data-checkout type="button" ${hasStockIssues?'disabled':''}>${hasStockIssues?'Update quantities to continue':'Continue to checkout <span>↗</span>'}</button><p class="checkout-note">Sign in or create an account before checkout. Pay cash when your order is delivered.</p></aside>`;
  }

  async function adminRequest(endpoint, options={}){
    const response=await fetch(endpoint,{credentials:'same-origin',cache:'no-store',...options,headers:{...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});
    let data={};try{data=await response.json();}catch(_){data={};}
    if(!response.ok){const error=new Error(data.error||'Could not complete that admin action.');error.status=response.status;throw error;}
    return data;
  }

  function adminMessage(message, isError=false){const node=document.getElementById('admin-message');if(node){node.textContent=message;node.classList.toggle('is-error',isError);}}
  let adminProductsAll = [];
  let adminProductsPage = 1;
  const ADMIN_PER_PAGE = 8;
  function renderAdminProducts(){
    const host = document.getElementById('admin-products'); if(!host) return;
    const term = (document.getElementById('admin-product-search')?.value || '').trim().toLowerCase();
    const filtered = adminProductsAll.filter(item => !term || `${item.name} ${categoryName(item.category)} ${item.tone} ${item.label} ${item.gender} ${item.description}`.toLowerCase().includes(term));
    const pages = Math.max(1, Math.ceil(filtered.length / ADMIN_PER_PAGE));
    if(adminProductsPage > pages) adminProductsPage = pages;
    const start = (adminProductsPage - 1) * ADMIN_PER_PAGE;
    const pageItems = filtered.slice(start, start + ADMIN_PER_PAGE);
    const results = document.getElementById('admin-product-results');
    if(results) results.textContent = `${filtered.length} of ${adminProductsAll.length} products`;
    if(!adminProductsAll.length){
      host.innerHTML = `<div class="admin-no-products"><h2>No products yet</h2><p>Add your first product to the store.</p></div>`;
    } else if(!filtered.length){
      host.innerHTML = `<div class="admin-no-products"><h2>No matching products</h2><p>Try a different search.</p></div>`;
    } else {
      host.innerHTML = `<div class="admin-products-table"><div class="admin-product-row admin-product-header"><span>PRODUCT</span><span>CATEGORY</span><span>PRICE</span><span>STOCK</span><span>ACTIONS</span></div>${pageItems.map(item=>`<div class="admin-product-row"><div class="admin-product-name"><img src="${safe(imageUrl(item.image,130))}" alt="" loading="lazy"><span>${safe(item.name)}<small>${safe(item.label)}</small></span></div><span class="admin-category-name">${safe(categoryName(item.category))}</span><span class="admin-price">${formatPrice(item.price)}</span><span class="admin-category-name">${Number(item.stock||0)}</span><div class="admin-row-actions"><button type="button" class="button button-outline admin-edit" data-edit-product="${safe(item.id)}">Edit</button><button type="button" class="button admin-delete" data-delete-product="${safe(item.id)}">Delete</button></div></div>`).join('')}</div>`;
    }
    const nav = document.getElementById('admin-product-pages');
    if(nav){
      if(pages <= 1){ nav.innerHTML = ''; }
      else {
        let html = `<button type="button" class="page-link" data-admin-page="${adminProductsPage-1}" ${adminProductsPage<=1?'disabled':''}>Prev</button>`;
        for(let p = 1; p <= pages; p++) html += `<button type="button" class="page-link ${p===adminProductsPage?'active':''}" data-admin-page="${p}">${p}</button>`;
        html += `<button type="button" class="page-link" data-admin-page="${adminProductsPage+1}" ${adminProductsPage>=pages?'disabled':''}>Next</button>`;
        nav.innerHTML = html;
      }
    }
  }
    function renderAdminSummary(){
    const cards=document.getElementById('admin-summary-cards'); if(!cards) return;
    const today=new Date().toDateString();
    const todayOrders=orders.filter(o=>new Date(o.createdAt).toDateString()===today).length;
    const sales=orders.filter(o=>o.status!=='Cancelled').reduce((s,o)=>s+Number(o.total||0),0);
    const pending=orders.filter(o=>o.paymentStatus==='Awaiting payment').length;
    const lowList=adminProductsAll.flatMap(item=>{
      const sizes=item.sizes||{};
        let selectedPower = '';
      const rows=[];
      if(Object.keys(sizes).length){
        Object.entries(sizes).forEach(([size,qty])=>{
          if(Number(qty)===0) rows.push(`${item.name} (${size}): sold out`);
          else if(Number(qty)<=2) rows.push(`${item.name} (${size}): ${qty} left`);
        });
      } else if(Number(item.stock||0)<=2) rows.push(`${item.name}: ${item.stock||0} left`);
      return rows;
    });
    cards.innerHTML=`
      <article><span>TODAY'S ORDERS</span><strong>${todayOrders}</strong><small>Placed today</small></article>
      <article><span>TOTAL SALES</span><strong>${formatPrice(sales)}</strong><small>Excluding cancelled</small></article>
      <article><span>PENDING PAYMENTS</span><strong>${pending}</strong><small>Awaiting payment</small></article>
      <article><span>LOW STOCK</span><strong>${lowList.length}</strong><small>2 or fewer left</small></article>`;
    const seenKey='luxora-admin-orders-seen';
    if(!localStorage.getItem(seenKey)) localStorage.setItem(seenKey,new Date().toISOString());
    const seenAt=new Date(localStorage.getItem(seenKey));
    const newOnes=orders.filter(o=>new Date(o.createdAt)>seenAt);
    const newBox=document.getElementById('admin-new-orders');
    if(newBox) newBox.innerHTML=newOnes.length
      ? `<strong>${newOnes.length} new order(s):</strong> ${newOnes.slice(0,5).map(o=>safe(o.id)).join(', ')} <button type="button" class="button button-outline" id="admin-mark-seen">Mark as seen</button>`
      : '';
    const lowBox=document.getElementById('admin-low-stock');
    if(lowBox) lowBox.innerHTML=lowList.length
      ? `<p class="admin-feedback is-error"><strong>Low stock:</strong> ${lowList.map(t=>safe(t)).join(' · ')}</p>`
      : '<p class="admin-feedback">Stock is fine for all products.</p>';
  }
  async function renderAdmin(){
    const login=document.getElementById('admin-login');const dashboard=document.getElementById('admin-dashboard');if(!login||!dashboard)return;
    const setup=document.getElementById('admin-setup');
    try{
      const setupStatus=await adminRequest('/api/admin/setup-status');
      if(!setupStatus.configured){login.classList.add('hidden');dashboard.classList.add('hidden');setup?.classList.remove('hidden');return;}
      setup?.classList.add('hidden');
      await adminRequest('/api/admin/session');
      login.classList.add('hidden');dashboard.classList.remove('hidden');
      const list=await adminRequest('/api/admin/products');products=list;window.LUXORA_PRODUCTS=list;
      const count=document.getElementById('admin-product-count');if(count)count.textContent=list.length;
            adminProductsAll = list;
      adminProductsPage = 1;
      renderAdminProducts();
      orders=await adminRequest('/api/admin/orders');
      const orderCount=document.getElementById('admin-order-count');if(orderCount)orderCount.textContent=orders.length;
      renderAdminOrders();
            renderAdminSummary();
            loadMessages();
    }catch(error){
      dashboard.classList.add('hidden');login.classList.remove('hidden');
      const feedback=document.getElementById('admin-login-feedback');if(feedback){feedback.textContent=error.status===401||error.message.startsWith('Please sign in')?'':error.message.includes('fetch')||error.message.includes('complete that admin action')?'Admin server is not running. Start it with npm run dev.':error.message;}
    }
  }
    function visibleAdminOrders(){
    const term=(document.getElementById('admin-order-search')?.value||'').trim().toLowerCase();
    const status=document.getElementById('admin-order-status-filter')?.value||'';
    const payment=document.getElementById('admin-order-payment-filter')?.value||'';
    return orders.filter(o=>
      (!status||o.status===status) &&
      (!payment||o.paymentStatus===payment) &&
      (!term||`${o.id} ${o.customerName} ${o.email} ${o.phone} ${o.city}`.toLowerCase().includes(term))
    );
  }
    function exportOrdersCsv(){
    const rows=[['Order ID','Date','Customer','Email','Phone','City','Address','Items','Subtotal','Delivery','Member discount','Total','Status','Payment method','Payment status','Transaction ID']];
    orders.forEach(o=>rows.push([
      o.id, new Date(o.createdAt).toLocaleString(), o.customerName, o.email, o.phone, o.city, o.address,
      o.items.map(i=>`${i.name}${i.size?' ('+i.size+')':''} x${i.quantity}`).join('; '),
      o.subtotal, o.deliveryFee, o.memberDiscount, o.total, o.status, o.paymentMethod, o.paymentStatus, o.transactionId||''
    ]));
    const csv=rows.map(r=>r.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')).join('\r\n');
    const blob=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download=`luxora-orders-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
    async function renderAdminMembership(){
    const host=document.getElementById('admin-membership-list'); if(!host) return;
    const list=await adminRequest('/api/admin/membership-requests');
    host.innerHTML=list.length
      ? list.map(r=>`<article class="admin-order"><div class="admin-order-main"><div><span class="admin-order-id">${safe(r.name)}</span><span class="admin-order-meta">${safe(r.email)} · Transaction ID: ${safe(r.transactionId)} · ${new Date(r.createdAt).toLocaleString()}</span></div><span class="status ${r.status==='Approved'?'status-done':r.status==='Rejected'?'status-cancelled':'status-progress'}">${safe(r.status)}</span></div>${r.status==='Pending'?`<button type="button" class="button button-dark" data-membership-decision="${r.id}" data-status="Approved" style="margin-right:8px">Approve</button><button type="button" class="button button-outline" data-membership-decision="${r.id}" data-status="Rejected">Reject</button>`:''}</article>`).join('')
      : '<div class="admin-empty-orders"><h2>No membership requests</h2><p>Requests from customers will appear here.</p></div>';
  }

    function renderAdminOrders(){
    const host=document.getElementById('admin-orders');if(!host)return;
    if(!orders.length){host.innerHTML='<div class="admin-empty-orders"><h2>No customer orders yet</h2><p>Orders will appear here after a customer signs in and checks out.</p></div>';return;}
    host.innerHTML=visibleAdminOrders().map(order=>`<article class="admin-order"><div class="admin-order-main"><div><span class="admin-order-id">${safe(order.id)}</span><span class="admin-order-meta">${safe(order.customerName)} · ${safe(order.email)} · ${new Date(order.createdAt).toLocaleString()}</span></div><span class="admin-order-total">${formatPrice(order.total)}</span><div class="admin-order-actions"><label class="visually-hidden" for="status-${safe(order.id)}">Status for ${safe(order.id)}</label><select id="status-${safe(order.id)}" data-order-status="${safe(order.id)}">${['Received','Processing','Shipped','Delivered','Cancelled'].map(status=>`<option ${order.status===status?'selected':''}>${status}</option>`).join('')}</select><button class="button button-outline" data-update-order="${safe(order.id)}" type="button">Save</button><button class="button admin-delete" data-delete-order="${safe(order.id)}" type="button">Delete</button></div></div><details class="admin-order-details"><summary>View delivery and items</summary><div><strong>Delivery · ${safe(order.paymentMethod)} · ${safe(order.paymentStatus)}</strong><br>${safe(order.phone)}<br>${safe(order.address)}<br>${safe(order.city)} ${safe(order.postalCode||'')}${order.transactionId?`<br>Transaction ID: <strong>${safe(order.transactionId)}</strong>`:''}<br><br><label class="visually-hidden" for="pay-${safe(order.id)}">Payment status</label><select id="pay-${safe(order.id)}" data-payment-status="${safe(order.id)}">${['Awaiting payment','Paid','Failed','Refunded','Pay on delivery'].map(s=>`<option ${order.paymentStatus===s?'selected':''}>${s}</option>`).join('')}</select> <button type="button" class="button button-outline" data-save-payment="${safe(order.id)}">Save payment</button></div><div><strong>Items · PKR ${Number(order.subtotal).toLocaleString('en-PK')}</strong><br>${order.items.map(item=>`${safe(item.name)}${item.size?' (Size '+safe(item.size)+')':''} × ${item.quantity} — ${formatPrice(item.price*item.quantity)}`).join('<br>')}<br><br>Delivery: ${order.deliveryFee?formatPrice(order.deliveryFee):'Free'} · Total: ${formatPrice(order.total)}${order.notes?`<br><br><strong>Note</strong><br>${safe(order.notes)}`:''}</div></details></article>`).join('');
  }
  function openProductDialog(item=null){
    const dialog=document.getElementById('product-dialog');const form=document.getElementById('product-form');if(!dialog||!form)return;
    form.reset();form.elements.productId.value=item?.id||'';
    form.elements.name.value=item?.name||'';form.elements.category.value=item?.category||'jackets';form.elements.price.value=item?.price||'';
   
    form.elements.gender.value=item?.gender||'women';
['XS','S','M','L','XL'].forEach(size=>{ form.elements['size-'+size].value=item?.sizes?.[size]??0; });
    ['XS','S','M','L','XL'].forEach(size=>{ ['chest','length'].forEach(k=>{ const el=form.elements['guide-'+size+'-'+k]; if(el) el.value=item?.sizeGuide?.[size]?.[k]||''; }); });
        form.elements.powerStock.value = Object.entries(item?.sizeGuide?.power || {}).map(([key, qty]) => `${key} = ${qty}`).join('\n');
const heading=document.getElementById('product-dialog-title');if(heading)heading.textContent=item?'Edit product':'Add a product';
    dialog.showModal();
        syncGuideKind();
  }
    function syncGuideKind(){
    const category = document.getElementById('product-category')?.value;
    const guide = document.querySelector('.size-guide-grid');
        const isLens = category === 'lens-glasses';
            document.querySelector('.size-stock-grid')?.classList.toggle('hidden', isLens);
    document.getElementById('power-guide-wrap')?.classList.toggle('hidden', !isLens);
    document.querySelector('.size-guide-grid')?.closest('div')?.classList.toggle('hidden', isLens);
    if(!guide) return;
    guide.dataset.kind = (category === 'trousers' || category === 'pants') ? 'bottom' : 'top';
  }

  function initAdmin(){
    const setupForm=document.getElementById('admin-setup-form');
    setupForm?.addEventListener('submit',async event=>{
      event.preventDefault();const feedback=document.getElementById('admin-setup-feedback');const password=setupForm.elements.password.value;
      if(password!==setupForm.elements.confirm.value){if(feedback)feedback.textContent='The passwords do not match.';return;}
      if(password.length<12){if(feedback)feedback.textContent='Use at least 12 characters.';return;}
      if(feedback)feedback.textContent='Saving your password…';
      try{await adminRequest('/api/admin/setup',{method:'POST',body:JSON.stringify({password})});setupForm.reset();await renderAdmin();}
      catch(error){if(feedback)feedback.textContent=error.message;}
    });
    const loginForm=document.getElementById('admin-login-form');
    loginForm?.addEventListener('submit',async event=>{
      event.preventDefault();const feedback=document.getElementById('admin-login-feedback');if(feedback)feedback.textContent='Signing in…';
      try{await adminRequest('/api/admin/login',{method:'POST',body:JSON.stringify({password:loginForm.elements.password.value})});loginForm.reset();if(feedback)feedback.textContent='';await renderAdmin();}
      catch(error){if(feedback)feedback.textContent=error.message;}
    });
    document.getElementById('admin-logout')?.addEventListener('click',async()=>{try{await adminRequest('/api/admin/logout',{method:'POST'});}catch(_){}document.getElementById('admin-dashboard')?.classList.add('hidden');document.getElementById('admin-login')?.classList.remove('hidden');adminMessage('');});
        document.getElementById('admin-change-form')?.addEventListener('submit',async event=>{
      event.preventDefault();
      const form=event.currentTarget;
      const feedback=document.getElementById('admin-change-feedback');
      const current=document.getElementById('admin-current-password').value;
      const next=document.getElementById('admin-new-password').value;
      const confirm=document.getElementById('admin-new-confirm').value;
      if(next!==confirm){feedback.textContent='The new passwords do not match.';return;}
      feedback.textContent='Saving…';
      try{
        await adminRequest('/api/admin/change-password',{method:'POST',body:JSON.stringify({currentPassword:current,newPassword:next})});
        form.reset();
        feedback.textContent='Password changed. Other sessions have been signed out.';
      }catch(error){feedback.textContent=error.message;}
    });
        document.getElementById('product-category')?.addEventListener('change', syncGuideKind);
    syncGuideKind();
    document.getElementById('admin-tab-products')?.addEventListener('click',()=>setAdminTab('products'));
    document.getElementById('admin-tab-orders')?.addEventListener('click',()=>setAdminTab('orders'));
    document.getElementById('admin-tab-messages')?.addEventListener('click',()=>setAdminTab('messages'));
          document.getElementById('admin-membership-list')?.addEventListener('click', async event => {
      const btn = event.target.closest('[data-membership-decision]');
      if(!btn) return;
      const feedback = document.getElementById('admin-membership-message');
      try{
        await adminRequest(`/api/admin/membership-requests/${btn.dataset.membershipDecision}`, { method:'PATCH', body: JSON.stringify({ status: btn.dataset.status }) });
        feedback.textContent = `Request ${btn.dataset.status.toLowerCase()}.`;
        renderAdminMembership();
      }catch(error){ feedback.textContent = error.message; }
    });    
    document.getElementById('admin-tab-membership')?.addEventListener('click',()=>setAdminTab('membership'));
   
    document.getElementById('admin-messages')?.addEventListener('toggle', async event=>{
      const details=event.target;
      if(!details.open||!details.dataset.readId) return;
      const card=details.closest('article');
      if(!card.classList.contains('is-unread')) return;
      try{
        await adminRequest(`/api/admin/messages/${encodeURIComponent(details.dataset.readId)}`,{method:'PATCH'});
        card.classList.remove('is-unread');
        card.querySelector('.status')?.remove();
        const badge=document.getElementById('admin-unread-count');
        if(badge){ const left=document.querySelectorAll('#admin-messages .is-unread').length; badge.textContent=left?`(${left} new)`:''; }
      }catch(_){}
    }, true);
        document.getElementById('admin-messages')?.addEventListener('click', async event=>{
      const btn=event.target.closest('[data-delete-message]');
      if(!btn||!window.confirm('Is message ko delete karna hai?')) return;
      try{
        await adminRequest(`/api/admin/messages/${encodeURIComponent(btn.dataset.deleteMessage)}`,{method:'DELETE'});
        await loadMessages();
      }catch(error){ alert(error.message); }
    });
        document.getElementById('admin-summary')?.addEventListener('click', event => {
      if(!event.target.closest('#admin-mark-seen')) return;
      localStorage.setItem('luxora-admin-orders-seen', new Date().toISOString());
      renderAdminSummary();
    });
        document.getElementById('admin-product-search')?.addEventListener('input', () => { adminProductsPage = 1; renderAdminProducts(); });
    document.getElementById('admin-product-pages')?.addEventListener('click', event => {
      const btn = event.target.closest('[data-admin-page]');
      if(!btn || btn.disabled) return;
      adminProductsPage = Number(btn.dataset.adminPage);
      renderAdminProducts();
    });
        ['admin-order-search','admin-order-status-filter','admin-order-payment-filter'].forEach(id=>{
      document.getElementById(id)?.addEventListener(id==='admin-order-search'?'input':'change',()=>renderAdminOrders());
    });
        document.getElementById('admin-toggle-password')?.addEventListener('click', () => {
      const panel = document.getElementById('admin-password-panel');
      if(!panel) return;
      panel.classList.toggle('hidden');
      if(!panel.classList.contains('hidden')) panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
        document.getElementById('admin-export-orders')?.addEventListener('click', exportOrdersCsv);
    document.getElementById('admin-new-product')?.addEventListener('click',()=>openProductDialog());
    document.getElementById('product-dialog-close')?.addEventListener('click',()=>document.getElementById('product-dialog')?.close());
    document.getElementById('product-dialog-cancel')?.addEventListener('click',()=>document.getElementById('product-dialog')?.close());
    document.getElementById('product-form')?.addEventListener('submit',async event=>{
      event.preventDefault();const form=event.currentTarget;const id=form.elements.productId.value;
      const imageFile=form.elements.imageFile.files?.[0];let image=form.elements.image.value.trim();
      const feedback=document.getElementById('product-form-feedback');if(feedback)feedback.textContent='';
      if(imageFile){
        if(imageFile.size>5*1024*1024){if(feedback)feedback.textContent='Choose an image smaller than 5 MB.';return;}
        if(!['image/jpeg','image/png','image/webp'].includes(imageFile.type)){if(feedback)feedback.textContent='Choose a JPG, PNG, or WebP image.';return;}
        try{const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Could not read that image.'));reader.readAsDataURL(imageFile);});const uploaded=await adminRequest('/api/admin/images',{method:'POST',body:JSON.stringify({data})});image=uploaded.image;}
        catch(error){if(feedback)feedback.textContent=error.message;return;}
      }
      if(!image){if(feedback)feedback.textContent='Choose an image file or enter an image URL / Unsplash photo ID.';return;}
      const sizes={}; ['XS','S','M','L','XL'].forEach(size=>{ sizes[size]=Number(form.elements['size-'+size].value||0); });
      const sizeGuide={}; ['XS','S','M','L','XL'].forEach(size=>{ ['chest','length'].forEach(k=>{ const el=form.elements['guide-'+size+'-'+k]; if(el) sizeGuide[size]=sizeGuide[size]||{}; sizeGuide[size][k]=el.value; }); });
            const body={name:form.elements.name.value,category:form.elements.category.value,price:Number(form.elements.price.value),sizes,sizeGuide,gender:form.elements.gender.value,label:form.elements.label.value,image,tone:form.elements.tone.value,description:form.elements.description.value,powerStock:form.elements.powerStock?.value||''};
      const saveButton=form.querySelector('[type="submit"]');if(saveButton)saveButton.disabled=true;
      try{await adminRequest(id?`/api/admin/products/${encodeURIComponent(id)}`:'/api/admin/products',{method:id?'PUT':'POST',body:JSON.stringify(body)});document.getElementById('product-dialog')?.close();await renderAdmin();adminMessage(id?'Product updated.':'Product added.');}
      catch(error){const feedback=document.getElementById('product-form-feedback');if(feedback)feedback.textContent=error.message;}
      finally{if(saveButton)saveButton.disabled=false;}
    });
    document.getElementById('admin-products')?.addEventListener('click',async event=>{
      const edit=event.target.closest('[data-edit-product]');if(edit){const item=products.find(product=>product.id===edit.dataset.editProduct);if(item)openProductDialog(item);return;}
      const remove=event.target.closest('[data-delete-product]');if(remove){const item=products.find(product=>product.id===remove.dataset.deleteProduct);if(!item||!window.confirm(`Delete “${item.name}” from the catalogue?`))return;try{await adminRequest(`/api/admin/products/${encodeURIComponent(item.id)}`,{method:'DELETE'});await renderAdmin();adminMessage('Product deleted.');}catch(error){adminMessage(error.message,true);}}
    });
    document.getElementById('admin-orders')?.addEventListener('click',async event=>{
            const savePay=event.target.closest('[data-save-payment]');
      if(savePay){
        const id=savePay.dataset.savePayment;
        const paymentStatus=document.getElementById('pay-'+id)?.value;
        try{
          await adminRequest(`/api/admin/orders/${encodeURIComponent(id)}/payment`,{method:'PATCH',body:JSON.stringify({paymentStatus})});
          orders=await adminRequest('/api/admin/orders');
          renderAdminOrders();
          const note=document.getElementById('admin-order-message');if(note)note.textContent='Payment status updated.';
        }catch(error){const note=document.getElementById('admin-order-message');if(note){note.textContent=error.message;note.classList.add('is-error');}}
        return;
      }
      const update=event.target.closest('[data-update-order]');
      if(update){const id=update.dataset.updateOrder;const status=document.querySelector(`[data-order-status="${CSS.escape(id)}"]`)?.value;try{await adminRequest(`/api/admin/orders/${encodeURIComponent(id)}`,{method:'PATCH',body:JSON.stringify({status})});orders=await adminRequest('/api/admin/orders');renderAdminOrders();const note=document.getElementById('admin-order-message');if(note)note.textContent='Order status updated.';}catch(error){const note=document.getElementById('admin-order-message');if(note){note.textContent=error.message;note.classList.add('is-error');}}return;}
      const remove=event.target.closest('[data-delete-order]');
      if(remove){const id=remove.dataset.deleteOrder;if(!window.confirm(`Delete order ${id}?`))return;try{await adminRequest(`/api/admin/orders/${encodeURIComponent(id)}`,{method:'DELETE'});orders=await adminRequest('/api/admin/orders');renderAdminOrders();const count=document.getElementById('admin-order-count');if(count)count.textContent=orders.length;const note=document.getElementById('admin-order-message');if(note)note.textContent='Order deleted.';}catch(error){const note=document.getElementById('admin-order-message');if(note){note.textContent=error.message;note.classList.add('is-error');}}}
    });
    renderAdmin();
  }
    function waPhone(phone){
    let digits = String(phone || '').replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.startsWith('0')) digits = '92' + digits.slice(1);
    return digits;
  }

    async function loadMessages(){
    const host=document.getElementById('admin-messages'); if(!host) return;
    try{
      const list=await adminRequest('/api/admin/messages');
      const unread=list.filter(m=>!m.isRead).length;
      const badge=document.getElementById('admin-unread-count'); if(badge) badge.textContent=unread?`(${unread} new)`:'';
          host.innerHTML=list.length?list.map(m=>`<article class="admin-order ${m.isRead?'':'is-unread'}"><div class="admin-order-main"><div><span class="admin-order-id">${safe(m.subject||'No subject')}</span><span class="admin-order-meta">${safe(m.name)} · ${safe(m.email)}${m.phone?' · '+safe(m.phone):''} · ${new Date(m.createdAt).toLocaleString()}</span></div>${m.isRead?'':'<span class="status status-progress">New</span>'}</div><details class="admin-order-details" data-read-id="${safe(m.id)}"><summary>Read message</summary><div>${safe(m.message).replace(/\n/g,'<br>')}</div></details><a class="button button-outline" href="mailto:${safe(m.email)}?subject=${encodeURIComponent('Re: '+(m.subject||'Your message to BLACK COBRA'))}&body=${encodeURIComponent('Hello '+m.name+',\n\n')}" style="margin-right:8px">Reply by email</a>${m.phone?`<a class="button button-outline" target="_blank" rel="noopener" href="https://wa.me/${safe(waPhone(m.phone))}?text=${encodeURIComponent('Hello '+m.name+', thank you for contacting BLACK COBRA. ')}" style="margin-right:8px">Reply on WhatsApp</a>`:''} <button type="button" class="button admin-delete" data-delete-message="${safe(m.id)}">Delete</button></article>`).join(''):'<div class="admin-empty-orders"><h2>No messages yet</h2><p>Messages from the Contact page will appear here.</p></div>';
    }catch(error){ host.innerHTML=`<p class="admin-feedback">${safe(error.message)}</p>`; }
  }

    function setAdminTab(tab){
    const tabs={products:'admin-tab-products',orders:'admin-tab-orders',messages:'admin-tab-messages',membership:'admin-tab-membership'};
    const panels={products:'admin-products-panel',orders:'admin-orders-panel',messages:'admin-messages-panel',membership:'admin-membership-panel'};
    Object.keys(tabs).forEach(key=>{
      document.getElementById(tabs[key])?.classList.toggle('active',key===tab);
      document.getElementById(panels[key])?.classList.toggle('hidden',key!==tab);
    });
    if(tab==='messages') loadMessages();
    if(tab==='membership') renderAdminMembership();
  }
  function setAccountMode(mode){
    const login=document.getElementById('customer-login-form');const signup=document.getElementById('customer-signup-form');
    login?.classList.toggle('hidden',mode!=='login');signup?.classList.toggle('hidden',mode!=='signup');
    document.querySelectorAll('[data-account-mode]').forEach(button=>button.classList.toggle('active',button.dataset.accountMode===mode));
  }

  async function loadAccountOrders(){
    const host=document.getElementById('customer-order-list');if(!host)return;
    try{const list=await adminRequest('/api/customer/orders');host.innerHTML=list.length?list.map(order=>`<article class="customer-order"><div><strong>${safe(order.id)}</strong><br><span>${new Date(order.createdAt).toLocaleDateString()} · ${safe(order.status)}</span></div><span class="customer-order-total">${formatPrice(order.total)}</span><small>${order.items.map(item=>`${safe(item.name)} × ${item.quantity}`).join(' · ')}</small></article>`).join(''):'<p class="account-note">No orders yet. Your orders will appear here after checkout.</p>';}
    catch(error){host.innerHTML=`<p class="account-feedback is-error">${safe(error.message)}</p>`;}
  }

  async function showAccount(){
    const auth=document.getElementById('account-auth');const signed=document.getElementById('account-signed-in');if(!auth||!signed)return;
    try{const session=await adminRequest('/api/customer/session');auth.classList.add('hidden');signed.classList.remove('hidden');const name=document.getElementById('account-customer-name');const email=document.getElementById('account-customer-email');if(name)name.textContent=session.user.name.split(' ')[0]+'.';if(email)email.textContent=session.user.email;await loadAccountOrders();}
    catch(error){signed.classList.add('hidden');auth.classList.remove('hidden');if(error.status!==401){const loginFeedback=document.getElementById('login-feedback');if(loginFeedback)loginFeedback.textContent=error.message.includes('fetch')?'Start the website with npm run dev, then try again.':error.message;}}
  }

  function accountNextPage(){return new URLSearchParams(location.search).get('next')==='checkout.html'?'checkout.html':'index.html';}

  function initAccount(){
    if(new URLSearchParams(location.search).get('mode')==='signup')setAccountMode('signup');
    document.querySelectorAll('[data-account-mode]').forEach(button=>button.addEventListener('click',()=>setAccountMode(button.dataset.accountMode)));
    document.getElementById('customer-login-form')?.addEventListener('submit',async event=>{
      event.preventDefault();const form=event.currentTarget;const feedback=document.getElementById('login-feedback');if(feedback)feedback.textContent='Signing in…';
      try{await adminRequest('/api/customer/login',{method:'POST',body:JSON.stringify({email:form.elements.email.value,password:form.elements.password.value})});location.href=accountNextPage();}
      catch(error){if(feedback)feedback.textContent=error.message;}
    });
    document.getElementById('customer-signup-form')?.addEventListener('submit',async event=>{
      event.preventDefault();const form=event.currentTarget;const feedback=document.getElementById('signup-feedback');if(feedback)feedback.textContent='Creating your account…';
      try{await adminRequest('/api/customer/signup',{method:'POST',body:JSON.stringify({name:form.elements.name.value,email:form.elements.email.value,password:form.elements.password.value})});location.href=accountNextPage();}
      catch(error){if(feedback)feedback.textContent=error.message;}
    });
    document.getElementById('customer-logout')?.addEventListener('click',async()=>{try{await adminRequest('/api/customer/logout',{method:'POST'});}catch(_){}document.getElementById('account-signed-in')?.classList.add('hidden');document.getElementById('account-auth')?.classList.remove('hidden');});
        document.getElementById('customer-reset-form')?.addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const feedback = document.getElementById('customer-reset-feedback');
      feedback.textContent = 'Saving…';
      try {
        await adminRequest('/api/customer/reset', { method: 'POST', body: JSON.stringify({ email: form.elements.email.value, code: form.elements.code.value, password: form.elements.password.value }) });
        form.reset();
        feedback.textContent = 'Password changed. Ab naye password se sign in karein.';
      } catch (error) { feedback.textContent = error.message; }
    });
    showAccount();
  }
       const PAYMENT_ACCOUNTS = {
    easypaisa: { title: 'Easypaisa account', details: 'Account number: 03296363295 · Title: Mr Azan Tahir' },
    jazzcash: { title: 'JazzCash account', details: 'Account number: 03296363295 · Title: Mr Azan Tahir' },
    aik: { title: 'Aik Digital account', details: 'Business name: Black Cobra · IBAN: PK49BKIP9999903238910242 · Islamic bank transfer' },
  };
  async function initCheckout(){
    const host=document.getElementById('checkout-content');if(!host)return;
    let session;
    try{session=await adminRequest('/api/customer/session');}
    catch(_){location.href='account.html?next=checkout.html';return;}
    const customer=document.getElementById('checkout-customer');if(customer)customer.textContent=`Signed in as ${session.user.email}`;
    const emailField = document.getElementById('checkout-email');
if (emailField) emailField.value = session.user.email;
    const items=Object.entries(cart).map(([key,quantity])=>{const {id,size}=parseCartKey(key);return {key,id,size,quantity:Number(quantity)};}).filter(x=>productById(x.id)&&x.quantity>0);
    if(!items.length){host.innerHTML='<div class="checkout-empty"><h2>Your bag is empty.</h2><p>Add a piece to your bag before checkout.</p><a class="button button-dark" href="shop.html">Browse the collection <span>↗</span></a></div>';return;}
    const total=items.reduce((sum,x)=>sum+productById(x.id).price*x.quantity,0);
      
        const memberDiscount=session.user.isMember?Math.round(total*0.05):0;
            const discountedTotal=total-memberDiscount;
    const delivery=discountedTotal>=18000?0:300;
        const summary=document.getElementById('checkout-summary');if(summary)summary.innerHTML=`<h2>Order summary</h2><div class="checkout-items">${items.map(x=>{const item=productById(x.id);return `<div class="checkout-item"><span>${safe(item.name)}${x.size?' ('+safe(x.size)+')':''} × ${x.quantity}</span><span>${formatPrice(item.price*x.quantity)}</span></div>`;}).join('')}</div><div class="summary-line"><span>Items subtotal</span><span>${formatPrice(total)}</span></div>${memberDiscount?`<div class="summary-line"><span>Member discount (5%)</span><span>− ${formatPrice(memberDiscount)}</span></div>`:''}<div class="summary-line"><span>Delivery</span><span>${delivery?formatPrice(delivery):'Free'}</span></div><div class="summary-line summary-total"><span>Order total</span><span>${formatPrice(discountedTotal+delivery)}</span></div><p class="checkout-note">Cash on delivery. Delivery is free over PKR 18,000; otherwise PKR 300.</p>`;if(summary)summary.innerHTML=`<h2>Order summary</h2><div class="checkout-items">${items.map(x=>{const item=productById(x.id);return `<div class="checkout-item"><span>${safe(item.name)}${x.size?' ('+safe(x.size)+')':''} × ${x.quantity}</span><span>${formatPrice(item.price*x.quantity)}</span></div>`;}).join('')}</div><div class="summary-line"><span>Items subtotal</span><span>${formatPrice(total)}</span></div> ${memberDiscount?`<div class="summary-line"><span>Member discount (5%)</span><span>${formatPrice(memberDiscount)}</span></div>`:''}<div class="summary-line"><span>Delivery</span><span>${delivery?formatPrice(delivery):'Free'}</span></div><div class="summary-line summary-total"><span>Order total</span><span>${formatPrice(discountedTotal+delivery)}</span></div><p class="checkout-note">Cash on delivery. Delivery is free over PKR 18,000; otherwise PKR 300.</p>`;
    
        const paymentInputs = document.querySelectorAll('input[name="paymentMethod"]');
    const mobileBox = document.getElementById('mobile-payment-box');
    const submitButton = document.getElementById('checkout-submit');
    const refreshPayment = () => {
      const method = document.querySelector('input[name="paymentMethod"]:checked')?.value || 'cod';
      const isMobile = method !== 'cod';
      mobileBox?.classList.toggle('hidden', !isMobile);
      if (isMobile) {
        document.getElementById('mobile-payment-title').textContent = PAYMENT_ACCOUNTS[method].title;
        document.getElementById('mobile-payment-details').textContent = PAYMENT_ACCOUNTS[method].details;
      }
      if (submitButton) submitButton.innerHTML = method === 'cod' ? 'Place order · Cash on delivery <span>↗</span>' : `Place order · ${PAYMENT_ACCOUNTS[method].title.replace(' account', '')} <span>↗</span>`;
    };
    paymentInputs.forEach(input => input.addEventListener('change', refreshPayment));
    refreshPayment();

    document.getElementById('checkout-form')?.addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const feedback = document.getElementById('checkout-feedback');
      const paymentMethod = document.querySelector('input[name="paymentMethod"]:checked')?.value || 'cod';
      const txn = form.elements.transactionId?.value.trim() || '';
      if (paymentMethod !== 'cod' && !txn) { feedback.textContent = 'Payment ke baad Transaction ID likhein.'; return; }
      if (feedback) feedback.textContent = 'Saving your order…';
      if (submitButton) submitButton.disabled = true;
      const body = {
        items: items.map(x => ({ id: x.id, size: x.size, quantity: x.quantity })),
        phone: form.elements.phone.value,
        address: form.elements.address.value,
        city: form.elements.city.value,
        postalCode: form.elements.postalCode.value,
        notes: [form.elements.notes.value, paymentMethod !== 'cod' ? `Transaction ID: ${txn}` : ''].filter(Boolean).join(' | '),
        paymentMethod
      };
      try {
        const result = await adminRequest('/api/customer/orders', { method: 'POST', body: JSON.stringify(body) });
        cart = {};
        save();
        location.href = `order-confirmation.html?id=${encodeURIComponent(result.id)}&total=${encodeURIComponent(result.total)}`;
      } catch (error) {
        if (feedback) feedback.textContent = error.message;
        if (submitButton) submitButton.disabled = false;
      }
    });
  }
    function initContact(){
    const form=document.getElementById('contact-form'); if(!form) return;
    form.addEventListener('submit', async event=>{
      event.preventDefault();
      const feedback=document.getElementById('contact-feedback');
      const button=form.querySelector('[type="submit"]');
      feedback.textContent='Sending your message…';
      button.disabled=true;
      const body=Object.fromEntries(new FormData(form).entries());
      try{
        await adminRequest('/api/contact',{method:'POST',body:JSON.stringify(body)});
        form.reset();
        feedback.textContent='Thank you. We have received your message.';
      }catch(error){ feedback.textContent=error.message; }
      finally{ button.disabled=false; }
    });
  }
    function initPasswordToggles(){
    document.querySelectorAll('input[type="password"]').forEach(input=>{
      if(input.dataset.toggleReady) return;
      input.dataset.toggleReady='1';
      const wrap=document.createElement('div');
      wrap.className='pw-wrap';
      input.parentNode.insertBefore(wrap,input);
      wrap.appendChild(input);
      const btn=document.createElement('button');
      btn.type='button';
      btn.className='pw-toggle';
      btn.setAttribute('aria-label','Show password');
      btn.innerHTML='<svg class="eye-on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg><svg class="eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/><line x1="3" y1="3" x2="21" y2="21"/></svg>';
      wrap.appendChild(btn);
      btn.addEventListener('click',()=>{
        const showing=input.type==='password';
        input.type=showing?'text':'password';
        btn.classList.toggle('is-visible',showing);
        btn.setAttribute('aria-label',showing?'Hide password':'Show password');
      });
    });
  }
      function initTilt(){
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tiltTo=(el,clientX,clientY)=>{
      const r=el.getBoundingClientRect();
      const x=(clientX-r.left)/r.width-.5;
      const y=(clientY-r.top)/r.height-.5;
      el.style.transform=`perspective(900px) rotateY(${x*12}deg) rotateX(${-y*12}deg) scale(1.02)`;
    };
    const reset=el=>{ el.style.transform=''; };
    document.querySelectorAll('.hero-visual, .category-card, .editorial-image, .journal-image').forEach(el=>{
      el.classList.add('tilt-3d');
      el.addEventListener('mousemove',e=>tiltTo(el,e.clientX,e.clientY));
      el.addEventListener('mouseleave',()=>reset(el));
      el.addEventListener('touchmove',e=>{ const t=e.touches[0]; if(t) tiltTo(el,t.clientX,t.clientY); },{passive:true});
      el.addEventListener('touchend',()=>reset(el));
    });
  }
    function initSplash(){
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const splash=document.createElement('div');
    splash.id='intro-splash';
    splash.setAttribute('aria-hidden','true');
    splash.innerHTML='<img src="assets/logoBC.jpeg" alt="">';
    document.body.prepend(splash);
    setTimeout(()=>splash.classList.add('is-done'),1900);
    setTimeout(()=>splash.remove(),2600);
  }

  function initConfirmation(){const params=new URLSearchParams(location.search);const id=params.get('id');const node=document.getElementById('confirmation-order-id');if(node)node.textContent=id?`Order ${id}`:'Your order has been recorded.';const total=document.getElementById('confirmation-order-total');if(total&&params.has('total'))total.textContent=`Total due on delivery: ${formatPrice(Number(params.get('total')))}.`;}
  const cartKey=(id,size='')=>size?`${id}::${size}`:id;
  const parseCartKey=key=>{const [id,size='']=String(key).split('::');return {id,size};};
    function addToCart(id,qty=1,size=''){
    const item=productById(id); if(!item) return;
    if((item.sizes&&Object.keys(item.sizes).length)&&!size){ showToast('Please select a size first.'); return; }
    const key=cartKey(id,size);
        const isLens=item.category==='lens-glasses';
    const stock=isLens?Math.min(Number((item.sizeGuide?.power||{})[size]||0),100):size?Math.min(Number(item.sizes[size]||0),100):Math.min(Number(item.stock||0),100);
    const next=Number(cart[key]||0)+Number(qty||1);
    if(next>stock){ showToast(stock?`Only ${stock} can be ordered for ${item.name}${size?' in size '+size:''}.`:`${item.name} is sold out${size?' in size '+size:''}.`); return; }
    cart[key]=next; save();
    showToast(`${item.name}${size?' ('+size+')':''} added to your bag.`);
  }
  function toggleWishlist(id){
    if(!productById(id))return;
    const index=wishlist.indexOf(id); if(index>=0) wishlist.splice(index,1); else wishlist.push(id); save();
    document.querySelectorAll(`[data-wishlist="${CSS.escape(id)}"]`).forEach(button=>{const isActive=wishlist.includes(id);button.classList.toggle('is-active',isActive);button.textContent=isActive?'♥':'♡';button.setAttribute('aria-label',`${isActive?'Remove':'Add'} ${productById(id).name} ${isActive?'from':'to'} wishlist`);});
    const page=document.body.dataset.page; if(page==='wishlist')renderWishlist(); showToast(index>=0?'Removed from your wishlist.':'Saved to your wishlist.');
  }

  function bindGlobal(){
    document.addEventListener('click',async event=>{
      const menu=event.target.closest('.menu-toggle'); if(menu){const nav=document.querySelector('.mobile-menu');const open=nav?.classList.toggle('is-open');menu.setAttribute('aria-expanded',String(Boolean(open)));menu.textContent=open?'×':'☰';return;}
      const checkout=event.target.closest('[data-checkout]');if(checkout){event.preventDefault();try{await adminRequest('/api/customer/session');location.href='checkout.html';}catch(error){if(error.status===401)location.href='account.html?next=checkout.html';else showToast('Start the website with npm run dev to continue.');}return;}
      const wish=event.target.closest('[data-wishlist]');if(wish){event.preventDefault();toggleWishlist(wish.dataset.wishlist);return;}
      const quick=event.target.closest('[data-add]');if(quick){addToCart(quick.dataset.add);return;}
            const addDetail=event.target.closest('[data-add-detail]');if(addDetail){const item=productById(addDetail.dataset.addDetail);if(item&&item.category==='lens-glasses'&&!selectedPower){showToast('Please select a power first.');return;}addToCart(addDetail.dataset.addDetail,Number(document.getElementById('detail-qty')?.textContent||1),item&&item.category==='lens-glasses'?selectedPower:selectedSize);return;}
      const demo=event.target.closest('[data-demo]');if(demo){event.preventDefault();showToast(demo.dataset.demo);return;}
                     const powerBtn=event.target.closest('.power-option');if(powerBtn){const value=powerBtn.dataset.power;selectedPower=value;const note=document.getElementById('power-chosen');if(note)note.textContent='Selected power: '+value;document.querySelectorAll('.power-option').forEach(el=>{el.style.background='#fff';el.style.color='inherit';});powerBtn.style.background='#1f1f1d';powerBtn.style.color='#fff';return;} 
      const size=event.target.closest('[data-size]');if(size){document.querySelectorAll('.size-option').forEach(el=>el.classList.remove('selected'));size.classList.add('selected');selectedSize=size.dataset.size;document.getElementById('size-chosen')?.replaceChildren(document.createTextNode(selectedSize));return;}
      const qtyButton=event.target.closest('[data-quantity]');if(qtyButton){const item=productById(document.querySelector('[data-add-detail]')?.dataset.addDetail);const node=document.getElementById('detail-qty');let amount=Number(node?.textContent||1);amount=qtyButton.dataset.quantity==='plus'?Math.min(100,Number(item?.stock||0),amount+1):Math.max(1,amount-1);if(node)node.textContent=amount;return;}
      const cartQty=event.target.closest('[data-cart-qty]');if(cartQty){const id=cartQty.dataset.id;const next=Number(cart[id]||0)+(cartQty.dataset.cartQty==='plus'?1:-1);if(next>Math.min(Number(productById(id)?.stock||0),100)){showToast('That is all the stock currently available.');return;}cart[id]=Math.max(0,next);if(!cart[id])delete cart[id];save();renderCart();return;}
      const remove=event.target.closest('[data-remove]');if(remove){delete cart[remove.dataset.remove];save();renderCart();showToast('Piece removed from your bag.');}
    });
    document.addEventListener('error',event=>{if(event.target instanceof HTMLImageElement){const frame=event.target.closest('.product-visual,.category-card,.hero-visual,.editorial-image,.journal-image,.product-main-image,.product-thumb,.member-hero-image,.cart-thumb,.inventory-item');if(frame)frame.classList.add('image-failed');}},true);
  }

  async function init(){
        initSplash();
    if(window.LUXORA_PRODUCTS_READY)await window.LUXORA_PRODUCTS_READY;
    products=window.LUXORA_PRODUCTS||[];
        try{ const s=await adminRequest('/api/customer/session'); isMemberNow=!!(s.user&&s.user.isMember); }catch(_){ isMemberNow=false; }
      
    renderHeader();renderFooter();updateCounts();bindGlobal();
        renderWhatsAppButton();
    const page=document.body.dataset.page;
    if(page==='home'){renderCategories();renderHomeProducts();}
    if(page==='shop')renderShop();
    if(page==='product')renderProduct();
    if(page==='wishlist')renderWishlist();
    if(page==='cart')renderCart();
    if(page==='admin')initAdmin();
    if(page==='account')initAccount();
    if(page==='checkout')initCheckout();
    if(page==='order-confirmation')initConfirmation();
        if(page==='contact')initContact();
            initPasswordToggles();
                initTilt();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
