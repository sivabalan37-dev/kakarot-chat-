import {BREAKOUT_COLUMNS,BREAKOUT_ROWS,BREAKOUT_PADDLE_WIDTH,createBreakoutState,moveBreakoutPaddle,pauseBreakout,resetBreakout,setBreakoutPaddle,tickBreakout} from "./breakout-logic.mjs";
export function createBreakoutController(root) {
  if(!root)throw new TypeError("Brick Breaker root is required.");
  const arena=root.querySelector("#breakoutArena"),layer=root.querySelector("#breakoutBrickLayer"),ball=root.querySelector("#breakoutBall"),paddle=root.querySelector("#breakoutPaddle");
  const score=root.querySelector("#breakoutScore"),lives=root.querySelector("#breakoutLives"),level=root.querySelector("#breakoutLevel"),status=root.querySelector("#breakoutStatus"),pause=root.querySelector("#breakoutPause");
  if(![arena,layer,ball,paddle,score,lives,level,status,pause].every(Boolean))throw new Error("Brick Breaker screen is incomplete.");
  let state=createBreakoutState(),timer=null,destroyed=false,brickNodes=[];
  function buildBricks(){layer.replaceChildren();brickNodes=[];for(let row=0;row<BREAKOUT_ROWS;row++)for(let col=0;col<BREAKOUT_COLUMNS;col++){const brick=document.createElement("div");brick.className="breakout-brick breakout-row-"+row;brick.style.left=(4.5+col*9.2)+"%";brick.style.top=(13+row*5.8)+"%";brickNodes.push(brick);layer.append(brick);}}
  function stop(){if(timer!==null)clearInterval(timer);timer=null;}
  function startTimer(){stop();if(!destroyed&&state.status==="playing")timer=setInterval(()=>{state=tickBreakout(state);render();},16);}
  function render(){
    if(destroyed)return;
    brickNodes.forEach((node,index)=>{node.hidden=!state.bricks[index];});
    ball.style.left=state.ball.x+"%";ball.style.top=state.ball.y+"%";
    paddle.style.left=(state.paddle.x-BREAKOUT_PADDLE_WIDTH/2)+"%";
    score.textContent=String(state.score);lives.textContent=String(state.lives);level.textContent=String(state.level);
    pause.textContent=state.status==="paused"?"Resume":"Pause";pause.disabled=state.status==="over";
    status.textContent=state.status==="over"?"Game over. Start a new game to try again.":state.status==="paused"?"Paused.":"Move the paddle to keep the ball in play. Clear every brick to advance.";
    if(state.status!=="playing")stop();else if(timer===null)startTimer();
  }
  function action(name){
    if(destroyed)return;
    if(name==="left")state=moveBreakoutPaddle(state,-1);
    else if(name==="right")state=moveBreakoutPaddle(state,1);
    else if(name==="pause")state=pauseBreakout(state);
    else if(name==="restart"){state=resetBreakout();stop();}
    render();
  }
  function onClick(event){const control=event.target.closest("[data-breakout-action]");if(control&&root.contains(control))action(control.dataset.breakoutAction);}
  function onKey(event){
    const target=event.target;if(target&&(target.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(target.tagName)))return;
    const map={ArrowLeft:"left",a:"left",A:"left",ArrowRight:"right",d:"right",D:"right",p:"pause",P:"pause"};
    const name=map[event.key];if(name){event.preventDefault();action(name);}
  }
  function onPointer(event){
    if(event.type==="pointermove"&&event.buttons===0)return;
    if(event.target.closest("button"))return;
    const rect=arena.getBoundingClientRect();if(!rect.width)return;
    const position=((event.clientX-rect.left)/rect.width)*100;
    state=setBreakoutPaddle(state,position);render();
  }
  function onVisibility(){if(document.hidden&&state.status==="playing"){state=pauseBreakout(state);render();}}
  root.addEventListener("click",onClick);arena.addEventListener("pointerdown",onPointer);arena.addEventListener("pointermove",onPointer);document.addEventListener("keydown",onKey);document.addEventListener("visibilitychange",onVisibility);
  buildBricks();render();
  return {
    start(){render();},
    restart(){state=resetBreakout();render();},
    getState(){return state;},
    destroy(){if(destroyed)return;destroyed=true;stop();root.removeEventListener("click",onClick);arena.removeEventListener("pointerdown",onPointer);arena.removeEventListener("pointermove",onPointer);document.removeEventListener("keydown",onKey);document.removeEventListener("visibilitychange",onVisibility);layer.replaceChildren();}
  };
}
