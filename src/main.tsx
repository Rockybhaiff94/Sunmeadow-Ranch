import {createRoot} from 'react-dom/client';
import {connectActivity} from './activity';
import './index.css';

const root=document.getElementById('root')!;
async function start(){
  root.textContent='Opening Sunmeadow Ranch…';
  await connectActivity();
  const {default:App}=await import('./App');
  createRoot(root).render(<App />);
}
start().catch(()=>{
  root.textContent='Could not open the ranch. Check the Discord Activity configuration and reconnect. ';
  const retry=document.createElement('button');
  retry.textContent='Retry';
  retry.onclick=()=>location.reload();
  root.appendChild(retry);
});
