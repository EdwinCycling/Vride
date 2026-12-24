/** Stable sorting for analysis tables. Missing values always follow measured ones. */
export function sortRecordRows(rows,key,direction='descending',locale='nl'){
 if(!['ascending','descending'].includes(direction))throw RangeError('Invalid sort direction');
 const collator=new Intl.Collator(locale,{numeric:true,sensitivity:'base'}),sign=direction==='ascending'?1:-1;
 const known=v=>typeof v==='number'?Number.isFinite(v):typeof v==='string'&&v.trim()!=='';
 return rows.map((row,index)=>({row,index})).sort((a,b)=>{
  const x=typeof key==='function'?key(a.row):a.row[key],y=typeof key==='function'?key(b.row):b.row[key];
  if(known(x)!==known(y))return known(x)?-1:1;
  if(!known(x))return a.index-b.index;
  const order=typeof x==='number'&&typeof y==='number'?x-y:collator.compare(String(x),String(y));
  return sign*order||a.index-b.index;
 }).map(x=>x.row);
}

export function nextRecordSort(current,key,defaultDirection='descending'){
 return {key,direction:current?.key===key?(current.direction==='ascending'?'descending':'ascending'):defaultDirection};
}

/** Shared keyboard-accessible column heading. Callers sort before pagination. */
export function sortableHeading({label,key,sort,onSort,sortLabel='Sort by'}){
 const th=document.createElement('th');th.scope='col';
 const active=sort?.key===key;th.setAttribute('aria-sort',active?sort.direction:'none');
 const button=document.createElement('button');button.type='button';button.className='aw-table-sort';
 button.textContent=label+' '+(active?(sort.direction==='ascending'?'↑':'↓'):'↕');
 button.setAttribute('aria-label',`${sortLabel} ${label}`);button.dataset.sortKey=key;button.onclick=()=>onSort(key);th.append(button);return th;
}

/** Card layouts hide table headings on small screens. Keep the same sorting
 * actions available through a compact selector and direction button. */
export function mobileSortControls({columns,sort,onSort,sortLabel='Sort by',ascendingLabel='Ascending',descendingLabel='Descending'}){
 const box=document.createElement('div');box.className='aw-mobile-sort';
 const label=document.createElement('label'),caption=document.createElement('span'),select=document.createElement('select');
 caption.textContent=sortLabel;select.className='aw-mobile-sort-select';
 for(const [key,name] of columns){const option=document.createElement('option');option.value=key;option.textContent=name;select.append(option);}
 select.value=sort?.key??columns[0]?.[0]??'';select.onchange=()=>onSort(select.value,true);
 label.append(caption,select);
 const direction=document.createElement('button');direction.type='button';direction.className='aw-mobile-sort-direction';
 direction.textContent=sort?.direction==='ascending'?'↑ '+ascendingLabel:'↓ '+descendingLabel;
 direction.onclick=()=>onSort(select.value,true);box.append(label,direction);return box;
}

/** Enhance a small, already rendered table using its unformatted values. */
export function sortableDataTable(table,{columns,values,locale='nl',sortLabel='Sort by',ascendingLabel='Ascending',descendingLabel='Descending',ascendingKeys=[]}){
 const head=table.tHead,body=table.tBodies[0],entries=[...body.rows].map((node,i)=>({node,values:values[i]}));
 let sort=null;const controls=document.createElement('div');
 function draw(){
  const row=document.createElement('tr');
  const change=(key,mobile=false)=>{sort=nextRecordSort(sort,key,ascendingKeys.includes(key)?'ascending':'descending');draw();
   (mobile?controls:head).querySelector(mobile?'.aw-mobile-sort-select':'[data-sort-key="'+key+'"]')?.focus();};
  for(const [key,label] of columns)row.append(sortableHeading({key,label,sort,onSort:change,sortLabel}));
  head.replaceChildren(row);
  const ordered=sort?sortRecordRows(entries,e=>e.values[sort.key],sort.direction,locale):entries;
  body.replaceChildren(...ordered.map(e=>e.node));
  controls.replaceChildren(mobileSortControls({columns,sort,onSort:change,sortLabel,ascendingLabel,descendingLabel}));
 }
 draw();return controls;
}
