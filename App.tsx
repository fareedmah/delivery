import React, { useEffect, useMemo, useState } from "react";
import { MapPin, Navigation, Plus, Trash2, Pencil, Package, Users, Truck, Receipt, Wallet, ClipboardList, Settings, Download, Search, X, Check, LogOut, Menu, LayoutDashboard, Store } from "lucide-react";

type Rec = { id: string; value: any; created_at?: string; updated_at?: string };
type Role = "Admin" | "Manager" | "Driver 1" | "Driver 2" | "Driver 3";
const COLLECTIONS = ["products","suppliers","customers","drivers","vans","orders","expenses","receipts","users","returns","damages","purchase_orders","stock_adjusts","fuel_logs","maintenances","salaries","attendances","leaves","dayends","settings"] as const;
const fmt = (n:number)=>`$${(Number(n)||0).toFixed(2)}`;
const pw: Record<string,string> = { Admin:"admin123", Manager:"manager123", "Driver 1":"driver123", "Driver 2":"driver123", "Driver 3":"driver123" };

async function api(action:string, args:any){
  const r = await fetch("actions", {method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({action, args})});
  const j = await r.json().catch(()=>({}));
  if(!r.ok || j.error) throw new Error(j.error || `Request failed (${r.status})`);
  return j.data;
}
function downloadCSV(name:string, rows:any[], cols:string[]){
  const esc=(v:any)=>`"${String(v??"").replace(/"/g,'""')}"`;
  const csv=[cols.join(","), ...rows.map(r=>cols.map(c=>esc(r[c])).join(","))].join("\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
  const a=document.createElement("a"); a.href=url; a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function Field({label,children}:{label:string;children:React.ReactNode}){ return <label style={{display:"block"}}><span className="label">{label}</span>{children}</label> }

export default function App(){
  const [role,setRole]=useState<Role>("Admin");
  const [password,setPassword]=useState("");
  const [authed,setAuthed]=useState(false);
  const [loginError,setLoginError]=useState("");
  const [module,setModule]=useState("Dashboard");
  const [mobileNav,setMobileNav]=useState(false);
  const [data,setData]=useState<Record<string,Rec[]>>({});
  const [loading,setLoading]=useState(true);
  const [apiError,setApiError]=useState("");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [query,setQuery]=useState("");
  const [location,setLocation]=useState<{lat:number;lng:number;accuracy:number}|null>(null);
  const [locError,setLocError]=useState("");
  const [locBusy,setLocBusy]=useState(false);
  const [locStatus,setLocStatus]=useState("");
  const [selectedPlace,setSelectedPlace]=useState<{name:string;lat:number;lng:number}>({name:"Singapore",lat:1.3521,lng:103.8198});
  const [manualLat,setManualLat]=useState("1.3521");
  const [manualLng,setManualLng]=useState("103.8198");

  // Products
  const [updateId,setUpdateId]=useState("");
  const [updateStock,setUpdateStock]=useState("");
  const [updateSell,setUpdateSell]=useState("");
  const [updateCost,setUpdateCost]=useState("");
  const [updateSupplier,setUpdateSupplier]=useState("");
  const [confirmDeleteId,setConfirmDeleteId]=useState("");
  const [newProduct,setNewProduct]=useState({sku:"",name:"",category:"General",cost:"",sell:"",stock:"",supplier:"",expiry:""});
  const [editProductId,setEditProductId]=useState("");
  const [editProduct,setEditProduct]=useState<any>(null);

  // Bill
  const [billCustomer,setBillCustomer]=useState("");
  const [billProduct,setBillProduct]=useState("");
  const [billQty,setBillQty]=useState("1");
  const [cart,setCart]=useState<{productId:string;name:string;price:number;qty:number}[]>([]);
  const [discount,setDiscount]=useState("0");
  const [payment,setPayment]=useState("Cash");

  // Settings
  const [settingsForm,setSettingsForm]=useState({name:"SuperMart SG",uen:"202612345H",address:"123 Bedok North, Singapore",phone:"+65 6000 1234",email:"hello@supermart.sg",gstMode:"Inclusive",gstRate:"9"});

  // Generic forms
  const [forms,setForms]=useState<Record<string,any>>({});
  const setForm=(key:string, patch:any)=>setForms(f=>({...f,[key]:{...(f[key]||{}),...patch}}));
  const [editId,setEditId]=useState<Record<string,string>>({});

  const isDriver = role.startsWith("Driver");
  const adminModules = ["Dashboard","Products/Inventory","Suppliers","Customers","Drivers","Vans","Orders","Routes","Expenses","Receipts","Issue Bill","Day End","Company Settings","Users","Returns","Damages","Purchase Orders","Stock Adjust","Fuel Log","Maintenance","Salary","Attendance","Leave","Reports","Map Live","Backup Excel","GST Settings","Printer"];
  const driverModules = ["Map Live","Deliveries","Issue Bill","Expenses","My Stock","Day End","Receipts","Profile"];
  const modules = isDriver ? driverModules : adminModules;

  const reloadRecords = async()=>{
    const out:Record<string,Rec[]>={};
    for(const c of COLLECTIONS){
      try{ const r:any=await api("records.list",{collection:c}); out[c]=r.records||[]; }catch{ out[c]=data[c]||[]; }
    }
    setData(out);
    const s=out.settings?.[0]?.value; if(s) setSettingsForm({...settingsForm,...s});
    setLoading(false);
  };
  useEffect(()=>{ reloadRecords().catch((e)=>{ setApiError(e.message); setLoading(false); }); },[]);

  const get=(c:string)=>data[c]||[];
  const products=get("products"); const receipts=get("receipts"); const expenses=get("expenses");
  const gstRate=Number(settingsForm.gstRate||9)/100; const gstInclusive=settingsForm.gstMode==="Inclusive";
  const todaySales=receipts.reduce((a,r)=>a+(Number(r.value.total)||0),0);
  const expenseTotal=expenses.reduce((a,r)=>a+(Number(r.value.amount)||0),0);
  const lowStock=products.filter(p=>Number(p.value.stock)<=20);

  async function createRow(collection:string, value:any){
    const r=await api("records.create",{collection, value, idempotency_key:`${collection}-${Date.now()}-${Math.random().toString(36).slice(2)}`});
    await reloadRecords(); return r;
  }
  async function replaceRow(collection:string, id:string, value:any){
    await api("records.replace",{collection,id,value}); await reloadRecords();
  }
  async function deleteRow(collection:string, id:string){
    await api("records.delete",{collection,id}); await reloadRecords(); setNotice("Record deleted.");
  }
  async function saveSettings(e:React.FormEvent){
    e.preventDefault(); setBusy(true); setNotice("");
    try{
      const existing=get("settings")[0];
      if(existing) await replaceRow("settings", existing.id, settingsForm); else await createRow("settings", settingsForm);
      setNotice("Company settings saved. Header and receipts now use the new details.");
    }catch(err:any){ setNotice(`Could not save: ${err.message}`);} setBusy(false);
  }

  function login(e:React.FormEvent){ e.preventDefault(); if(password===pw[role]){ setAuthed(true); setLoginError(""); setModule(isDriverRole(role)?"Map Live":"Dashboard"); } else setLoginError("That password does not match this account. Use your assigned account."); }
  function isDriverRole(r:string){ return r.startsWith("Driver"); }

  // Bill maths
  const subtotal=cart.reduce((a,i)=>a+i.price*i.qty,0);
  const disc=Number(discount||0);
  const afterDisc=Math.max(0, subtotal-disc);
  const gst = gstInclusive ? afterDisc - afterDisc/(1+gstRate) : afterDisc*gstRate;
  const total = gstInclusive ? afterDisc : afterDisc+gst;
  const addToBill=()=>{
    const p=products.find(x=>x.id===billProduct); if(!p){ setNotice("Choose a product first."); return; }
    const qty=Math.max(1, Number(billQty||1));
    setCart(c=>{ const ex=c.find(i=>i.productId===p.id); if(ex) return c.map(i=>i.productId===p.id?{...i,qty:i.qty+qty}:i); return [...c,{productId:p.id,name:p.value.name,price:Number(p.value.sell||0),qty}]; });
    setBillQty("1");
    setNotice(`Added: ${p.value.name} x ${qty}`);
  };
  async function issueBill(){
    if(!billCustomer.trim()){ setNotice("Enter a customer name before issuing the bill."); return; }
    if(cart.length===0){ setNotice("Add at least 1 item"); return; }
    setBusy(true); let saved=0; let error:string|null=null;
    try{
      const itemsText=cart.map(i=>`${i.name} x${i.qty}`).join(", ");
      const receipt={customer:billCustomer, items:cart, itemsText, subtotal, discount:disc, gst, total, payment, driver:role, van:isDriver?role.replace("Driver","Van"):"Admin counter", date:new Date().toISOString(), company:settingsForm.name, uen:settingsForm.uen, gstMode:settingsForm.gstMode};
      await createRow("receipts", receipt); saved+=1;
      for(const item of cart){
        const p=products.find(x=>x.id===item.productId); if(p) await replaceRow("products", p.id, {...p.value, stock: Math.max(0, Number(p.value.stock)-item.qty)});
      }
    }catch(e:any){ error=e.message; }
    try{ await reloadRecords(); }catch(e:any){ error=(error?error+" ":"")+e.message; }
    if(!error){ setNotice(`Bill Issued! ${cart.map(i=>`${i.name} x${i.qty}`).join(", ")} Total ${fmt(total)}`); setCart([]); setBillCustomer(""); setDiscount("0"); setModule("Receipts"); }
    else setNotice(`Issue stopped: ${error}. ${saved} receipt record was saved; check stock before re-issuing.`);
    setBusy(false);
  }
  async function updateInventory(){
    const p=products.find(x=>x.id===updateId); if(!p){ setNotice("Select a product to update."); return; }
    const next={...p.value, stock: updateStock.trim()===""?Number(p.value.stock):Number(updateStock), sell: updateSell.trim()===""?Number(p.value.sell):Number(updateSell), cost: updateCost.trim()===""?Number(p.value.cost):Number(updateCost), supplier: updateSupplier.trim()===""?(p.value.supplier||""):updateSupplier.trim()};
    if([next.stock,next.sell,next.cost].some((n:number)=>Number.isNaN(n))){ setNotice("Stock and prices must be numbers."); return; }
    setBusy(true);
    try{
      await replaceRow("products", p.id, next);
      setNotice(`Updated: ${p.value.name} Stock ${next.stock} Price ${fmt(next.sell)}`);
    }catch(e:any){ setNotice(`Update failed: ${e.message}`);} setBusy(false);
  }
  async function quickAddStock(p:Rec){
    setBusy(true);
    try{ await replaceRow("products", p.id, {...p.value, stock:Number(p.value.stock||0)+10}); setNotice(`Updated: ${p.value.name} Stock ${Number(p.value.stock||0)+10} Price ${fmt(Number(p.value.sell||0))}`); }
    catch(e:any){ setNotice(`Update failed: ${e.message}`);} setBusy(false);
  }
  async function addProduct(e:React.FormEvent){
    e.preventDefault(); if(!newProduct.name||!newProduct.sku){ setNotice("SKU and product name are required."); return; }
    setBusy(true); try{ await createRow("products", {sku:newProduct.sku,name:newProduct.name,category:newProduct.category,cost:Number(newProduct.cost||0),sell:Number(newProduct.sell||0),stock:Number(newProduct.stock||0),supplier:newProduct.supplier,expiry:newProduct.expiry}); setNewProduct({sku:"",name:"",category:"General",cost:"",sell:"",stock:"",supplier:"",expiry:""}); setNotice("Product added."); }catch(err:any){ setNotice(err.message);} setBusy(false);
  }
  function getLiveLocation(){
    setLocBusy(true); setLocError(""); setLocStatus("Requesting location... please press Allow");
    if(!("geolocation" in navigator)){ setLocStatus(""); setLocError("Geolocation is not available in this browser. Use Chrome on HTTPS, Allow Location in site settings, do not open as file, use the shared link."); setLocBusy(false); return; }
    navigator.geolocation.getCurrentPosition((pos)=>{ const loc={lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy}; setLocation(loc); setSelectedPlace({name:"Your location",lat:loc.lat,lng:loc.lng}); setManualLat(String(loc.lat)); setManualLng(String(loc.lng)); setLocStatus(`Your location: Lat ${loc.lat.toFixed(6)}, Lng ${loc.lng.toFixed(6)}, Accuracy ${Math.round(loc.accuracy)}m`); setLocBusy(false); },(err)=>{ setLocStatus(""); setLocError(`${err.message||"Location was blocked or unavailable."} Use Chrome on HTTPS, Allow Location in site settings, do not open as file, use the shared link.`); setLocBusy(false); },{enableHighAccuracy:true,timeout:10000});
  }
  function showManualLocation(){
    const lat=Number(manualLat), lng=Number(manualLng);
    if(Number.isNaN(lat)||Number.isNaN(lng)||lat<-90||lat>90||lng<-180||lng>180){ setLocError("Enter a valid latitude (-90 to 90) and longitude (-180 to 180)."); return; }
    setLocError(""); setSelectedPlace({name:"Manual location",lat,lng}); setLocStatus(`Showing: Lat ${lat}, Lng ${lng}`);
  }
  const filteredProducts=products.filter(p=>JSON.stringify(p.value).toLowerCase().includes(query.toLowerCase()));

  if(!authed){
    return <div style={{boxSizing:"border-box",minHeight:"100vh",background:"var(--bg)"}}>
      <div style={{minHeight:"calc(100vh - var(--safe-area-inset-top))",display:"grid",placeItems:"center",padding:20}}>
        <div className="card" style={{maxWidth:440,width:"100%"}}>
          <div style={{display:"flex",gap:12,alignItems:"center"}}><div style={{width:52,height:52,borderRadius:14,background:"#16a34a",display:"grid",placeItems:"center",color:"#fff"}}><Store/></div><div><div className="display" style={{fontSize:24,fontWeight:800}}>SuperMart SG</div><div style={{color:"var(--muted)"}}>Van Delivery OS</div></div></div>
          <h1 style={{fontSize:22,margin:"20px 0 4px"}}>Login</h1><p style={{color:"var(--muted)",marginTop:0}}>Please login with your assigned account</p>
          <form onSubmit={login} style={{display:"grid",gap:14}}>
            <Field label="Role"><select value={role} onChange={e=>setRole(e.target.value as Role)}><option>Admin</option><option>Manager</option><option>Driver 1</option><option>Driver 2</option><option>Driver 3</option></select></Field>
            <Field label="Password"><input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your assigned password" autoComplete="current-password"/></Field>
            {loginError && <div style={{background:"#fee2e2",padding:10,borderRadius:10,color:"#991b1b"}}>{loginError}</div>}
            <button className="btn" type="submit">Login as {role}</button>
          </form>
          <p style={{fontSize:13,color:"var(--muted)"}}>UEN {settingsForm.uen} · 123 Bedok North, Singapore · SGD · GST {settingsForm.gstRate}% {settingsForm.gstMode}</p>
        </div>
      </div>
    </div>;
  }

  const vans = [
    {name:"Van 1 — Bedok", driver:"Driver 1", speed:"42 km/h", status:"On delivery", place:"Bedok", lat:1.3236, lng:103.9307},
    {name:"Van 2 — Tampines", driver:"Driver 2", speed:"35 km/h", status:"Loading", place:"Tampines", lat:1.3531, lng:103.9451},
    {name:"Van 3 — Jurong", driver:"Driver 3", speed:"0 km/h", status:"Parked", place:"Jurong", lat:1.3331, lng:103.7425},
  ];

  return <div data-safe-area-inset-root style={{boxSizing:"border-box",paddingTop:"var(--safe-area-inset-top)",minHeight:"100vh",background:"var(--bg)",overflowX:"clip"}}>
    <header data-safe-area-sticky-top style={{position:"sticky",top:"var(--safe-area-inset-top)",zIndex:20,background:"#16a34a",color:"#fff"}}>
      <div style={{maxWidth:1280,margin:"auto",padding:"12px 16px",display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}>
        <button className="btn btn-ghost" style={{display:"none"}} onClick={()=>setMobileNav(v=>!v)}><Menu/></button>
        <div style={{display:"flex",gap:10,alignItems:"center"}}><div style={{background:"#fff",color:"#16a34a",borderRadius:10,padding:7}}><Store size={22}/></div><div><div className="display" style={{fontWeight:800,fontSize:18,lineHeight:1.1}}>SuperMart SG</div><div style={{fontSize:12,opacity:.9}}>UEN {settingsForm.uen} · GST {settingsForm.gstRate}% {settingsForm.gstMode} · SGD</div></div></div>
        <div style={{marginLeft:"auto",display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
          <span className="chip" style={{background:"rgba(255,255,255,.22)",color:"#fff"}}>{role}</span>
          <button className="btn" style={{background:"#fff",color:"#166534",padding:"8px 12px",display:"flex",gap:6,alignItems:"center"}} onClick={()=>{setAuthed(false);setPassword("");}}><LogOut size={16}/> Logout</button>
        </div>
      </div>
      <nav style={{maxWidth:1280,margin:"auto",padding:"0 16px 10px",display:"flex",gap:6,flexWrap:"wrap"}}>
        {modules.map(m=><button key={m} onClick={()=>setModule(m)} className="btn" style={{background:module===m?"#fff":"rgba(255,255,255,.18)",color:module===m?"#166534":"#fff",padding:"7px 11px",fontSize:13}}>{m}</button>)}
      </nav>
    </header>

    <main style={{maxWidth:1280,margin:"auto",padding:"18px 16px 100px"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"end",gap:12,flexWrap:"wrap"}}><div><h1 style={{fontSize:"clamp(24px,4vw,34px)",margin:"4px 0"}}>{module}</h1><p style={{color:"var(--muted)",margin:0}}>{settingsForm.address} · {settingsForm.name}</p></div><div style={{display:"flex",gap:8}}><button className="btn btn-ghost" onClick={()=>reloadRecords()}>Refresh data</button><button className="btn btn-ghost" onClick={()=>downloadCSV("supermart-products.csv", products.map(p=>p.value), ["sku","name","category","cost","sell","stock","supplier"])}>Export products</button></div></div>
      {apiError && <div className="card" style={{marginTop:14,background:"#fef3c7"}}>Records are temporarily unavailable: {apiError}. You can still view the page, but changes will not save until the connection returns.</div>}
      {notice && <div className="card" style={{marginTop:14,background:"#dcfce7",display:"flex",justifyContent:"space-between",gap:10}}><span>{notice}</span><button className="btn btn-ghost" onClick={()=>setNotice("")}><X size={16}/></button></div>}
      {loading && <p style={{color:"var(--muted)"}}>Loading saved records…</p>}

      {module==="Dashboard" && <section style={{display:"grid",gap:14,marginTop:16}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12}}>
          {[["Today Sales",fmt(todaySales)],["Expenses",fmt(expenseTotal)],["Profit",fmt(todaySales-expenseTotal)],["Receipts",String(receipts.length)],["Products",String(products.length)],["Low stock",String(lowStock.length)]].map(([l,v])=><div key={l} className="card"><div style={{color:"var(--muted)",fontSize:13}}>{l}</div><div className="display" style={{fontSize:28,fontWeight:800}}>{v}</div></div>)}
        </div>
        <div className="card"><h2 style={{marginTop:0}}>Low stock</h2>{lowStock.length===0?<p>All products are above the low-stock level.</p>:lowStock.map(p=><div key={p.id} style={{display:"flex",justifyContent:"space-between",gap:10,padding:"10px 0",borderTop:"1px solid var(--line)"}}><span><strong>{p.value.name}</strong> · {p.value.stock} left</span><button className="btn" onClick={()=>{setModule("Products/Inventory");setUpdateId(p.id);}}>Add Stock</button></div>)}</div>
        <div className="card"><h2 style={{marginTop:0}}>Latest receipts</h2>{receipts.slice(0,5).map(r=><div key={r.id} style={{display:"flex",justifyContent:"space-between",padding:"8px 0",borderTop:"1px solid var(--line)"}}><span>{r.value.customer} · {(r.value.items||[]).length} items</span><strong>{fmt(r.value.total)}</strong></div>)}{receipts.length===0&&<p>No receipts yet. Use Issue Bill to create one.</p>}</div>
      </section>}

      {module==="Products/Inventory" && <section style={{display:"grid",gap:16,marginTop:16}}>
        <div className="card" style={{background:"var(--yellow)",borderColor:"var(--yellow-line)"}}>
          <h2 style={{marginTop:0}}>UPDATE Inventory</h2><p style={{marginTop:0}}>Choose a product, then set its new stock and prices. The product list updates instantly.</p>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:12}}>
            <Field label="Select product"><select value={updateId} onChange={e=>{setUpdateId(e.target.value); const p=products.find(x=>x.id===e.target.value); if(p){setUpdateStock(String(p.value.stock)); setUpdateSell(String(p.value.sell)); setUpdateCost(String(p.value.cost)); setUpdateSupplier(p.value.supplier||"");}}}><option value="">Select product…</option>{products.map(p=><option key={p.id} value={p.id}>{p.value.name} — stock {p.value.stock} · {fmt(p.value.sell)}</option>)}</select></Field>
            <Field label="New stock qty"><input type="number" value={updateStock} onChange={e=>setUpdateStock(e.target.value)}/></Field>
            <Field label="New sell price (SGD)"><input type="number" step="0.01" value={updateSell} onChange={e=>setUpdateSell(e.target.value)}/></Field>
            <Field label="New cost price (SGD)"><input type="number" step="0.01" value={updateCost} onChange={e=>setUpdateCost(e.target.value)}/></Field>
            <Field label="New Supplier (optional)"><input value={updateSupplier} onChange={e=>setUpdateSupplier(e.target.value)} placeholder="Leave blank to keep current"/></Field>
          </div>
          <button className="btn btn-yellow" style={{marginTop:12}} disabled={busy} onClick={updateInventory}>Update Inventory Now</button>
        </div>
        <div className="card"><h2 style={{marginTop:0}}>Add New Product</h2><form onSubmit={addProduct} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))",gap:12}}>
          <Field label="SKU"><input value={newProduct.sku} onChange={e=>setNewProduct({...newProduct,sku:e.target.value})}/></Field>
          <Field label="Name"><input value={newProduct.name} onChange={e=>setNewProduct({...newProduct,name:e.target.value})}/></Field>
          <Field label="Category"><input value={newProduct.category} onChange={e=>setNewProduct({...newProduct,category:e.target.value})}/></Field>
          <Field label="Cost"><input type="number" step="0.01" value={newProduct.cost} onChange={e=>setNewProduct({...newProduct,cost:e.target.value})}/></Field>
          <Field label="Sell"><input type="number" step="0.01" value={newProduct.sell} onChange={e=>setNewProduct({...newProduct,sell:e.target.value})}/></Field>
          <Field label="Stock"><input type="number" value={newProduct.stock} onChange={e=>setNewProduct({...newProduct,stock:e.target.value})}/></Field>
          <Field label="Supplier"><input value={newProduct.supplier} onChange={e=>setNewProduct({...newProduct,supplier:e.target.value})}/></Field>
          <Field label="Expiry"><input type="date" value={newProduct.expiry} onChange={e=>setNewProduct({...newProduct,expiry:e.target.value})}/></Field>
          <button className="btn" type="submit" disabled={busy} style={{alignSelf:"end"}}><Plus size={16}/> Add Product</button>
        </form></div>
        <div className="card"><div style={{display:"flex",gap:10,flexWrap:"wrap"}}><div style={{position:"relative",flex:"1 1 220px"}}><Search size={18} style={{position:"absolute",left:10,top:12}}/><input style={{paddingLeft:34}} placeholder="Search products…" value={query} onChange={e=>setQuery(e.target.value)}/></div></div>
          <div style={{overflowX:"auto",marginTop:12}}><table className="table"><thead><tr><th>SKU</th><th>Name</th><th>Category</th><th>Cost</th><th>Sell</th><th>Stock</th><th>Supplier</th><th>Actions</th></tr></thead><tbody>{filteredProducts.map(p=><tr key={p.id}><td>{p.value.sku}</td><td><strong>{p.value.name}</strong></td><td>{p.value.category}</td><td>{fmt(p.value.cost)}</td><td>{fmt(p.value.sell)}</td><td>{p.value.stock}</td><td>{p.value.supplier}</td><td><div style={{display:"flex",gap:6,flexWrap:"wrap"}}><button className="btn" disabled={busy} onClick={()=>quickAddStock(p)}>Quick +10 Stock</button><button className="btn btn-ghost" onClick={()=>{setEditProductId(p.id);setEditProduct({...p.value});}}>Edit</button>{confirmDeleteId===p.id?<><button className="btn btn-danger" onClick={()=>{setConfirmDeleteId("");deleteRow("products",p.id);}}>Confirm delete</button><button className="btn btn-ghost" onClick={()=>setConfirmDeleteId("")}>Cancel</button></>:<button className="btn btn-danger" onClick={()=>setConfirmDeleteId(p.id)}>Delete</button>}</div></td></tr>)}</tbody></table></div>
          {filteredProducts.length===0 && <p>No products found. Add your first product above.</p>}
          {editProduct && <form onSubmit={async(e)=>{e.preventDefault(); await replaceRow("products",editProductId,editProduct); setEditProduct(null); setNotice("Product edited.");}} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:10,marginTop:16,paddingTop:16,borderTop:"2px solid var(--line)"}}><h3 style={{gridColumn:"1/-1",margin:0}}>Edit product</h3><Field label="Name"><input value={editProduct.name} onChange={e=>setEditProduct({...editProduct,name:e.target.value})}/></Field><Field label="Sell price"><input type="number" step="0.01" value={editProduct.sell} onChange={e=>setEditProduct({...editProduct,sell:Number(e.target.value)})}/></Field><Field label="Stock"><input type="number" value={editProduct.stock} onChange={e=>setEditProduct({...editProduct,stock:Number(e.target.value)})}/></Field><Field label="Supplier"><input value={editProduct.supplier} onChange={e=>setEditProduct({...editProduct,supplier:e.target.value})}/></Field><div style={{display:"flex",gap:8,alignItems:"end"}}><button className="btn" type="submit">Save edit</button><button className="btn btn-ghost" type="button" onClick={()=>setEditProduct(null)}>Cancel</button></div></form>}
        </div>
      </section>}

      {module==="Issue Bill" && <section style={{display:"grid",gap:16,marginTop:16}}>
        <div className="card"><h2 style={{marginTop:0}}>Issue Bill — add all items before issuing</h2>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12}}>
            <Field label="Customer Name"><input value={billCustomer} onChange={e=>setBillCustomer(e.target.value)} placeholder="Customer name"/></Field>
            <Field label="Product"><select value={billProduct} onChange={e=>setBillProduct(e.target.value)}><option value="">Select product…</option>{products.map(p=><option key={p.id} value={p.id}>{p.value.name} — {fmt(p.value.sell)} · stock {p.value.stock}</option>)}</select></Field>
            <Field label="Qty"><input type="number" min="1" value={billQty} onChange={e=>setBillQty(e.target.value)}/></Field>
            <button className="btn" type="button" onClick={addToBill} style={{alignSelf:"end"}}><Plus/> + Add to Bill</button>
          </div>
          <div style={{marginTop:18}}><h3>Items in this Bill ({cart.length})</h3>{cart.length===0?<p>Your bill is empty. Add items one by one — the cart stays here until you press Issue.</p>:cart.map((it,i)=><div key={it.productId} style={{display:"flex",justifyContent:"space-between",gap:10,padding:"10px 0",borderTop:"1px solid var(--line)"}}><span><strong>{it.name}</strong> × {it.qty} @ {fmt(it.price)}</span><span style={{display:"flex",gap:10,alignItems:"center"}}><strong>{fmt(it.price*it.qty)}</strong><button className="btn btn-danger" onClick={()=>setCart(c=>c.filter(x=>x.productId!==it.productId))} aria-label={`Remove ${it.name}`}>×</button></span></div>)}</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))",gap:12,marginTop:14}}>
            <Field label="Discount ($)"><input type="number" step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)}/></Field>
            <Field label="Payment"><select value={payment} onChange={e=>setPayment(e.target.value)}><option>Cash</option><option>PayNow</option><option>Card</option><option>Credit</option></select></Field>
          </div>
          <div style={{background:"#f1f7f2",borderRadius:12,padding:14,marginTop:14,display:"grid",gap:6}}><div style={{display:"flex",justifyContent:"space-between"}}><span>Subtotal</span><strong>{fmt(subtotal)}</strong></div><div style={{display:"flex",justifyContent:"space-between"}}><span>GST {settingsForm.gstRate}% ({settingsForm.gstMode})</span><strong>{fmt(gst)}</strong></div><div style={{display:"flex",justifyContent:"space-between"}}><span>Discount</span><strong>− {fmt(disc)}</strong></div><div style={{display:"flex",justifyContent:"space-between",fontSize:20}}><span>Total</span><strong>{fmt(total)}</strong></div></div>
          <div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:14}}><button className="btn" disabled={busy} onClick={issueBill}><Receipt size={17}/> Issue Receipt - {cart.length} Items - Sync to Admin</button><button className="btn btn-ghost" onClick={()=>{setCart([]);setDiscount("0");setNotice("Bill cleared.");}}>Clear All</button></div>
        </div>
        <div className="card"><h3 style={{marginTop:0}}>How this fix works</h3><p style={{marginBottom:0}}>Each “Add to Bill” keeps the item in this bill. Nothing is issued or deducted until you press Issue Receipt. Then one receipt is created and stock drops for <em>every</em> item in the bill.</p></div>
      </section>}

      {module==="Map Live" && <section style={{display:"grid",gap:16,marginTop:16}}>
        <div className="card" style={{minHeight:400,display:"grid",alignContent:"start",gap:12}}>
          <h2 style={{margin:0}}>Map Live — {selectedPlace.name}</h2>
          <p style={{margin:0}}>A map is not available in this view. The selected place is shown here with its coordinates, and opens in Google Maps.</p>
          <div style={{background:"var(--blue)",borderRadius:14,padding:18,display:"grid",gap:6}}>
            <div style={{display:"flex",gap:8,alignItems:"center"}}><MapPin color="#16a34a"/><strong style={{fontSize:20}}>{selectedPlace.name}</strong></div>
            <div>Latitude: {selectedPlace.lat}</div><div>Longitude: {selectedPlace.lng}</div>
            {locStatus && <div role="status"><strong>{locStatus}</strong></div>}
          </div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            <button className="btn" onClick={getLiveLocation} disabled={locBusy}><Navigation size={17}/> {locBusy?"Requesting location...":"Get My Live Location"}</button>
            <a className="btn btn-ghost" style={{textDecoration:"none"}} href={`https://www.google.com/maps/search/?api=1&query=${selectedPlace.lat},${selectedPlace.lng}`} target="_blank" rel="noopener">{location&&selectedPlace.name==="Your location"?"Open My Location in Google Maps":"Open in Google Maps"}</a>
            <a className="btn btn-ghost" style={{textDecoration:"none"}} href="https://www.google.com/maps/search/?api=1&query=Singapore" target="_blank" rel="noopener">Open Singapore in Google Maps</a>
          </div>
          {locError && <div style={{background:"#fef3c7",borderRadius:12,padding:14}}><strong>Location could not be read.</strong><p style={{margin:"6px 0 0"}}>{locError}</p></div>}
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))",gap:12}}>
            <Field label="Latitude"><input type="number" step="any" value={manualLat} onChange={e=>setManualLat(e.target.value)}/></Field>
            <Field label="Longitude"><input type="number" step="any" value={manualLng} onChange={e=>setManualLng(e.target.value)}/></Field>
            <button className="btn" style={{alignSelf:"end"}} onClick={showManualLocation}>Show This Location on Map</button>
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:12}}>{vans.map(v=><div key={v.name} className="card" style={selectedPlace.name===v.name?{outline:"3px solid #16a34a"}:{}}><div style={{display:"flex",gap:8}}><MapPin color="#16a34a"/><strong>{v.name}</strong></div><p style={{color:"var(--muted)",margin:"8px 0"}}>{v.driver} · {v.speed} · {v.status}<br/>{v.lat}, {v.lng}</p><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button className="btn" onClick={()=>{setSelectedPlace({name:v.name,lat:v.lat,lng:v.lng});setManualLat(String(v.lat));setManualLng(String(v.lng));setLocStatus(`Showing ${v.name}: Lat ${v.lat}, Lng ${v.lng}`);setLocError("");}}>Show Van on Map</button><a className="btn btn-ghost" style={{textDecoration:"none"}} href={`https://www.google.com/maps/search/?api=1&query=${v.lat},${v.lng}`} target="_blank" rel="noopener">Open in Google Maps</a></div></div>)}</div>
      </section>}

      {module==="Receipts" && <section className="card" style={{marginTop:16}}><h2 style={{marginTop:0}}>Receipts</h2>{receipts.length===0?<p>No receipts yet.</p>:receipts.map(r=><div key={r.id} style={{borderTop:"1px solid var(--line)",padding:"14px 0"}}><div style={{display:"flex",justifyContent:"space-between",flexWrap:"wrap",gap:8}}><strong>{r.value.customer}</strong><span>{fmt(r.value.total)} · {r.value.payment} · GST {r.value.gstMode}{r.value.driver?` · ${r.value.driver} · ${r.value.van}`:""}</span></div>{r.value.itemsText&&<div>{r.value.itemsText}</div>}{(r.value.items||[]).map((it:any,idx:number)=><div key={idx} style={{color:"var(--muted)"}}>{it.name} × {it.qty} @ {fmt(it.price)} = {fmt(it.price*it.qty)}</div>)}<button className="btn btn-danger" style={{marginTop:8}} onClick={()=>deleteRow("receipts",r.id)}>Delete</button></div>)}</section>}

      {module==="My Stock" && <section className="card" style={{marginTop:16}}><h2 style={{marginTop:0}}>My Stock</h2><p>Van stock follows the shared product inventory.</p>{products.map(p=><div key={p.id} style={{display:"flex",justifyContent:"space-between",padding:"10px 0",borderTop:"1px solid var(--line)"}}><span>{p.value.name}</span><strong>{p.value.stock} in stock</strong></div>)}</section>}

      {module==="Deliveries" && <section className="card" style={{marginTop:16}}><h2 style={{marginTop:0}}>Deliveries</h2>{get("orders").length===0?<p>No deliveries assigned yet.</p>:get("orders").map((o:any)=><div key={o.id} style={{display:"flex",justifyContent:"space-between",padding:"10px 0",borderTop:"1px solid var(--line)"}}><span>{o.value.customer} — {o.value.address||o.value.item||""}</span><span className="chip">{o.value.status||"Pending"}</span></div>)}</section>}

      {module==="Profile" && <section className="card" style={{marginTop:16}}><h2 style={{marginTop:0}}>Profile</h2><p><strong>Role:</strong> {role}</p><p><strong>Company:</strong> {settingsForm.name} · UEN {settingsForm.uen}</p><p><strong>Base:</strong> {settingsForm.address}</p><p>Password changes are handled by an admin in Users.</p></section>}

      {module==="Company Settings" && <section className="card" style={{marginTop:16}}><h2 style={{marginTop:0}}>Company Settings</h2><form onSubmit={saveSettings} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:12}}>{Object.entries(settingsForm).map(([k,v])=>k==="gstMode"?<Field key={k} label="GST Mode"><select value={v} onChange={e=>setSettingsForm({...settingsForm,gstMode:e.target.value})}><option>Inclusive</option><option>Exclusive</option></select></Field>:<Field key={k} label={k.toUpperCase()}><input value={v} onChange={e=>setSettingsForm({...settingsForm,[k]:e.target.value})}/></Field>)}<button className="btn" type="submit" disabled={busy} style={{alignSelf:"end"}}>Save Company Settings</button></form></section>}

      {module==="GST Settings" && <section className="card" style={{marginTop:16}}><h2 style={{marginTop:0}}>GST Settings</h2><form onSubmit={saveSettings} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:12}}><Field label="GST Mode"><select value={settingsForm.gstMode} onChange={e=>setSettingsForm({...settingsForm,gstMode:e.target.value})}><option>Inclusive</option><option>Exclusive</option></select></Field><Field label="GST Rate %"><input type="number" value={settingsForm.gstRate} onChange={e=>setSettingsForm({...settingsForm,gstRate:e.target.value})}/></Field><button className="btn" type="submit" style={{alignSelf:"end"}}>Save GST Settings</button></form><p>GST {settingsForm.gstRate}% {settingsForm.gstMode} is used live on Issue Bill.</p></section>}

      {module==="Printer" && <section className="card" style={{marginTop:16}}><h2 style={{marginTop:0}}>Printer</h2><p>Receipts are formatted for a 58mm thermal printer. Header: {settingsForm.name}, UEN {settingsForm.uen}, {settingsForm.address}.</p><p>Use your browser/device printer for a receipt from the Receipts list.</p></section>}

      {module==="Reports" && <section style={{display:"grid",gap:14,marginTop:16}}><div className="card"><h2 style={{marginTop:0}}>Reports</h2><p>Total sales: <strong>{fmt(todaySales)}</strong> · Expenses: <strong>{fmt(expenseTotal)}</strong> · Net: <strong>{fmt(todaySales-expenseTotal)}</strong> · Receipts: {receipts.length}</p><button className="btn" onClick={()=>downloadCSV("supermart-report.csv", receipts.map(r=>({customer:r.value.customer,total:r.value.total,payment:r.value.payment,date:r.value.date})), ["customer","total","payment","date"])}><Download size={16}/> Export Report CSV</button></div></section>}

      {module==="Backup Excel" && <section className="card" style={{marginTop:16}}><h2 style={{marginTop:0}}>Backup Excel</h2><p>Export the saved data as CSV files. Each file opens in Excel or Google Sheets.</p><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button className="btn" onClick={()=>downloadCSV("products.csv", products.map(p=>p.value), ["sku","name","category","cost","sell","stock","supplier"])}>Products</button><button className="btn btn-ghost" onClick={()=>downloadCSV("receipts.csv", receipts.map(r=>({customer:r.value.customer,total:r.value.total,payment:r.value.payment})), ["customer","total","payment"])}>Receipts</button><button className="btn btn-ghost" onClick={()=>downloadCSV("expenses.csv", expenses.map(r=>r.value), ["date","category","desc","amount","van","by"])}>Expenses</button><button className="btn btn-ghost" onClick={()=>downloadCSV("orders.csv", get("orders").map(r=>r.value), ["customer","item","amount","status"])}>Orders</button></div></section>}

      {module==="Routes" && <section className="card" style={{marginTop:16}}><h2 style={{marginTop:0}}>Routes</h2><p>Van routes are listed by area. A map is not available in this view.</p>{vans.map(v=><div key={v.name} style={{padding:"10px 0",borderTop:"1px solid var(--line)"}}><strong>{v.name}</strong> — {v.driver} · {v.status}</div>)}</section>}

      {["Suppliers","Customers","Drivers","Vans","Orders","Expenses","Users","Returns","Damages","Purchase Orders","Stock Adjust","Fuel Log","Maintenance","Salary","Attendance","Leave","Day End"].includes(module) && <GenericModule module={module} data={data} forms={forms} setForm={setForm} editId={editId} setEditId={setEditId} createRow={createRow} replaceRow={replaceRow} deleteRow={deleteRow} products={products} busy={busy} setBusy={setBusy} setNotice={setNotice} />}
    </main>
    <nav style={{position:"fixed",left:0,right:0,bottom:0,background:"#fff",borderTop:"1px solid var(--line)",display:"flex",overflowX:"auto",padding:"8px",gap:6,zIndex:30}}>{modules.map(m=><button key={m} onClick={()=>{setModule(m);window.scrollTo({top:0});}} className="btn" style={{background:module===m?"#16a34a":"#eef4ef",color:module===m?"#fff":"#17211a",whiteSpace:"nowrap",padding:"8px 12px",fontSize:13}}>{m}</button>)}</nav>
  </div>;
}

const CONFIG:Record<string,{collection:string;fields:{key:string;label:string;type?:string;options?:string[]}[];show:(v:any)=>string}> = {
  Suppliers:{collection:"suppliers",fields:[{key:"name",label:"Name"},{key:"phone",label:"Phone"},{key:"email",label:"Email"},{key:"address",label:"Address"}],show:v=>`${v.name} · ${v.phone||""} · ${v.email||""}`},
  Customers:{collection:"customers",fields:[{key:"name",label:"Name"},{key:"phone",label:"Phone"},{key:"address",label:"Address"},{key:"area",label:"Area"}],show:v=>`${v.name} · ${v.phone||""} · ${v.address||""}`},
  Drivers:{collection:"drivers",fields:[{key:"name",label:"Name"},{key:"phone",label:"Phone"},{key:"licence",label:"Licence"},{key:"van",label:"Van"}],show:v=>`${v.name} · ${v.phone||""} · Van ${v.van||""}`},
  Vans:{collection:"vans",fields:[{key:"plate",label:"Plate"},{key:"model",label:"Model"},{key:"area",label:"Area"},{key:"status",label:"Status",options:["Active","Maintenance","Parked"]}],show:v=>`${v.plate} · ${v.model||""} · ${v.area||""}`},
  Orders:{collection:"orders",fields:[{key:"customer",label:"Customer"},{key:"item",label:"Item / Details"},{key:"amount",label:"Amount",type:"number"},{key:"status",label:"Status",options:["Pending","On delivery","Delivered","Cancelled"]}],show:v=>`${v.customer} · ${v.item||""} · ${fmt(Number(v.amount||0))} · ${v.status||""}`},
  Expenses:{collection:"expenses",fields:[{key:"date",label:"Date",type:"date"},{key:"category",label:"Category",options:["Fuel","Parking","ERP","Repair","Food","Salary","Rent","Other"]},{key:"desc",label:"Description"},{key:"amount",label:"Amount",type:"number"},{key:"van",label:"Van"},{key:"by",label:"By"}],show:v=>`${v.date||""} · ${v.category} · ${v.desc||""} · ${fmt(Number(v.amount||0))} · ${v.van||""} · ${v.by||""}`},
  Users:{collection:"users",fields:[{key:"name",label:"Name"},{key:"email",label:"Email"},{key:"password",label:"Password",type:"password"},{key:"role",label:"Role",options:["Admin","Manager","Driver 1","Driver 2","Driver 3"]}],show:v=>`${v.name} · ${v.email||""} · ${v.role||""}`},
  Returns:{collection:"returns",fields:[{key:"customer",label:"Customer"},{key:"item",label:"Item"},{key:"qty",label:"Qty",type:"number"},{key:"reason",label:"Reason"}],show:v=>`${v.customer} · ${v.item} × ${v.qty||""} · ${v.reason||""}`},
  Damages:{collection:"damages",fields:[{key:"item",label:"Item"},{key:"qty",label:"Qty",type:"number"},{key:"reason",label:"Reason"},{key:"amount",label:"Amount",type:"number"}],show:v=>`${v.item} × ${v.qty||""} · ${v.reason||""} · ${fmt(Number(v.amount||0))}`},
  "Purchase Orders":{collection:"purchase_orders",fields:[{key:"supplier",label:"Supplier"},{key:"item",label:"Item"},{key:"qty",label:"Qty",type:"number"},{key:"amount",label:"Amount",type:"number"},{key:"status",label:"Status",options:["Ordered","Received","Cancelled"]}],show:v=>`${v.supplier} · ${v.item} × ${v.qty||""} · ${fmt(Number(v.amount||0))} · ${v.status||""}`},
  "Fuel Log":{collection:"fuel_logs",fields:[{key:"date",label:"Date",type:"date"},{key:"van",label:"Van"},{key:"litres",label:"Litres",type:"number"},{key:"amount",label:"Amount",type:"number"},{key:"km",label:"KM"}],show:v=>`${v.date||""} · ${v.van} · ${v.litres||""}L · ${fmt(Number(v.amount||0))}`},
  Maintenance:{collection:"maintenances",fields:[{key:"date",label:"Date",type:"date"},{key:"van",label:"Van"},{key:"desc",label:"Work"},{key:"amount",label:"Amount",type:"number"}],show:v=>`${v.date||""} · ${v.van} · ${v.desc||""} · ${fmt(Number(v.amount||0))}`},
  Salary:{collection:"salaries",fields:[{key:"name",label:"Name"},{key:"month",label:"Month",type:"month"},{key:"salary",label:"Salary",type:"number"},{key:"bonus",label:"Bonus",type:"number"}],show:v=>`${v.name} · ${v.month||""} · Salary ${fmt(Number(v.salary||0))} + Bonus ${fmt(Number(v.bonus||0))} = ${fmt(Number(v.salary||0)+Number(v.bonus||0))}`},
  Attendance:{collection:"attendances",fields:[{key:"name",label:"Name"},{key:"date",label:"Date",type:"date"},{key:"status",label:"Status",options:["Present","Absent","Late","Half day"]}],show:v=>`${v.name} · ${v.date||""} · ${v.status||""}`},
  Leave:{collection:"leaves",fields:[{key:"name",label:"Name"},{key:"from",label:"From",type:"date"},{key:"to",label:"To",type:"date"},{key:"reason",label:"Reason"},{key:"status",label:"Status",options:["Pending","Approved","Rejected"]}],show:v=>`${v.name} · ${v.from||""} to ${v.to||""} · ${v.reason||""} · ${v.status||""}`},
  "Day End":{collection:"dayends",fields:[{key:"date",label:"Date",type:"date"},{key:"sales",label:"Sales",type:"number"},{key:"expenses",label:"Expenses",type:"number"},{key:"startKm",label:"Start KM",type:"number"},{key:"endKm",label:"End KM",type:"number"},{key:"cash",label:"Cash Handover",type:"number"}],show:v=>`${v.date||""} · Sales ${fmt(Number(v.sales||0))} · Expenses ${fmt(Number(v.expenses||0))} · Net ${fmt(Number(v.sales||0)-Number(v.expenses||0))} · Cash ${fmt(Number(v.cash||0))}`},
};

function GenericModule({module,data,forms,setForm,editId,setEditId,createRow,replaceRow,deleteRow,products,busy,setBusy,setNotice}:any){
  if(module==="Stock Adjust"){
    const [pid,setPid]=useState(""); const [qty,setQty]=useState(""); const [reason,setReason]=useState("");
    const p=products.find((x:any)=>x.id===pid);
    return <section style={{display:"grid",gap:14,marginTop:16}}><div className="card"><h2 style={{marginTop:0}}>Stock Adjust</h2><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12}}><Field label="Product"><select value={pid} onChange={e=>setPid(e.target.value)}><option value="">Select product…</option>{products.map((x:any)=><option key={x.id} value={x.id}>{x.value.name} — stock {x.value.stock}</option>)}</select></Field><Field label="+/- Qty (use - for decrease)"><input type="number" value={qty} onChange={e=>setQty(e.target.value)}/></Field><Field label="Reason"><input value={reason} onChange={e=>setReason(e.target.value)}/></Field><button className="btn" style={{alignSelf:"end"}} onClick={async()=>{ if(!p){setNotice("Select a product.");return;} setBusy(true); try{ await replaceRow("products",p.id,{...p.value,stock:Number(p.value.stock)+Number(qty||0)}); await createRow("stock_adjusts",{product:p.value.name,qty:Number(qty||0),reason}); setNotice("Stock adjusted."); setQty(""); setReason(""); }catch(e:any){setNotice(e.message);} setBusy(false);}}>Update Stock</button></div></div><div className="card"><h3 style={{marginTop:0}}>Adjustments</h3>{(data.stock_adjusts||[]).map((r:any)=><div key={r.id} style={{padding:"8px 0",borderTop:"1px solid var(--line)",display:"flex",justifyContent:"space-between"}}><span>{r.value.product} · {r.value.qty>0?"+":""}{r.value.qty} · {r.value.reason}</span><button className="btn btn-danger" onClick={()=>deleteRow("stock_adjusts",r.id)}><Trash2 size={15}/></button></div>)}</div></section>;
  }
  const cfg=CONFIG[module]; if(!cfg) return null;
  const list=data[cfg.collection]||[]; const form=forms[module]||{}; const editing=editId[module];
  return <section style={{display:"grid",gap:14,marginTop:16}}><div className="card"><h2 style={{marginTop:0}}>Add {module}</h2><form onSubmit={async(e)=>{e.preventDefault(); setBusy(true); try{ if(editing){ const old=list.find((x:any)=>x.id===editing); await replaceRow(cfg.collection,editing,{...old.value,...form}); setEditId({...editId,[module]:""}); setNotice(`${module} updated.`);} else { await createRow(cfg.collection,form); setNotice(`${module} added.`);} setForm(module,{});}catch(err:any){setNotice(err.message);} setBusy(false);}} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:12}}>{cfg.fields.map(f=><Field key={f.key} label={f.label}>{f.options?<select value={form[f.key]||""} onChange={e=>setForm(module,{[f.key]:e.target.value})}><option value="">Select…</option>{f.options.map(o=><option key={o}>{o}</option>)}</select>:<input type={f.type||"text"} value={form[f.key]||""} onChange={e=>setForm(module,{[f.key]:e.target.value})}/>}</Field>)}<button className="btn" type="submit" disabled={busy} style={{alignSelf:"end"}}>{editing?"Save changes":`Add ${module}`}</button>{editing&&<button className="btn btn-ghost" type="button" onClick={()=>{setEditId({...editId,[module]:""});setForm(module,{});}}>Cancel edit</button>}</form></div>
  <div className="card"><h3 style={{marginTop:0}}>{module} list ({list.length})</h3>{list.length===0?<p>No records yet. Add the first one above.</p>:list.map((r:any)=><div key={r.id} style={{display:"flex",justifyContent:"space-between",gap:10,padding:"10px 0",borderTop:"1px solid var(--line)"}}><span style={{overflowWrap:"anywhere"}}>{cfg.show(r.value)}</span><span style={{display:"flex",gap:6,flexShrink:0}}><button className="btn btn-ghost" onClick={()=>{setEditId({...editId,[module]:r.id});setForm(module,r.value);}}><Pencil size={15}/></button><button className="btn btn-danger" onClick={()=>deleteRow(cfg.collection,r.id)}><Trash2 size={15}/></button></span></div>)}</div></section>;
}
