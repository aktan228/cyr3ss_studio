import { projects } from '../config/projects';
export function renderProduct(index:number) {
  if(index===0)return `<div class="mock-top"><span class="mock-symbol">✳</span> SIGNAL <span class="mock-pill">Concept UI</span></div><div class="mock-body"><p class="mock-muted">YOUR THINKING SPACE</p><h3>Connect the dots.</h3><div class="prompt">What would you like to understand?<span>↗</span></div><div class="mini-grid"><div><i></i>Research</div><div><i></i>Synthesize</div><div><i></i>Discover</div></div><div class="mock-lines"><b></b><b></b><b></b></div></div>`;
  if(index===1)return `<div class="mock-top"><span class="mock-symbol">◈</span> FORM <span class="mock-pill">Concept UI</span></div><div class="mock-body"><p class="mock-muted">A PLACE FOR YOUR NEXT IDEA</p><h3>Make room<br>for possibility.</h3><div class="form-art"><span></span><span></span><span></span></div><div class="mock-bottom">Designed to feel natural <span>↗</span></div></div>`;
  return `<div class="mock-top"><span class="mock-symbol">⌘</span> FLOW <span class="mock-pill">Concept UI</span></div><div class="mock-body"><p class="mock-muted">CONNECTED WORKFLOWS</p><h3>Let the work flow.</h3><div class="workflow"><div><i></i>New event <span>01</span></div><b>↓</b><div><i></i>Process & connect <span>02</span></div><b>↓</b><div><i></i>Deliver result <span>03</span></div></div></div>`;
}
export function renderProjects() {
  return projects.map((p,i)=>`<section class="chapter" id="${p.id}" aria-label="${p.title} concept">
    <div class="chapter-content"><div class="project-copy">
      <p class="eyebrow"><span>${p.number} /</span> ${p.category}</p>
      <h2>${p.title}<span class="period">.</span></h2>
      <p class="description">${p.description}</p>
      <p class="prototype-tag"><span></span> EXPLORATION — NOT A CLIENT PROJECT</p>
      <button class="text-link" data-case="${i}">Explore the concept <span>↗</span></button>
    </div><div class="product-window" aria-label="${p.title} illustrative interface">${renderProduct(i)}</div>
    <div class="chapter-foot"><span>MOVE ACROSS THE PLANET TO MAKE WAVES</span><button data-chapter="${i+2}">Next destination ↓</button></div></div>
  </section>`).join('');
}
export function setupProjectDialog() {
  const dialog=document.querySelector<HTMLDialogElement>('#case-dialog')!;
  const close=document.querySelector<HTMLButtonElement>('#close-dialog')!;
  let opener:HTMLElement|null=null;
  const handlers=[...document.querySelectorAll<HTMLButtonElement>('[data-case]')].map(button=>{
    const fn=()=>{
      const i=Number(button.dataset.case), p=projects[i];opener=button;
      document.querySelector('#dialog-title')!.textContent=p.title+' / Concept study';
      document.querySelector('#dialog-description')!.textContent=p.description+' This is a fictional design exploration for the CYR3S prototype. A real case study, product media and launch link will be added when available.';
      document.querySelector('#dialog-preview')!.innerHTML=renderProduct(i);
      dialog.showModal();document.body.classList.add('dialog-open');
    };button.addEventListener('click',fn);return ()=>button.removeEventListener('click',fn);
  });
  const closeDialog=()=>dialog.close();
  const afterClose=()=>{document.body.classList.remove('dialog-open');opener?.focus();};
  const backdrop=(e:MouseEvent)=>{if(e.target===dialog)dialog.close();};
  close.addEventListener('click',closeDialog);dialog.addEventListener('close',afterClose);dialog.addEventListener('click',backdrop);
  return ()=>{handlers.forEach(fn=>fn());close.removeEventListener('click',closeDialog);dialog.removeEventListener('close',afterClose);dialog.removeEventListener('click',backdrop);};
}

