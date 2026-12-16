import {createRoot} from 'react-dom/client';
import {initWebAnalytics} from './analytics';
import {connectActivity} from './activity';
import './index.css';

initWebAnalytics();

const root=document.getElementById('root')!;
async function start(){
  root.textContent='Opening Sunmeadow Ranch…';
  await connectActivity();
  const {default:App}=await import('./App');
  const ui=createRoot(root);
  let generation=0;
  ui.render(<App key={generation}/>);
  window.addEventListener('ranch-account-ready',()=>ui.render(<App key={++generation}/>));
}
start().catch(()=>{
  root.textContent='Could not load the ranch or its save. Check the connection and try again. ';
  const retry=document.createElement('button');
  retry.textContent='Retry';
  retry.onclick=()=>location.reload();
  root.appendChild(retry);
});
