import {createPaddleRallyState,movePaddleRally,pausePaddleRally,tickPaddleRally} from "./paddle-rally-logic.mjs";
export function createPaddleRallyController(root){
 if(!root)throw new TypeError("Paddle Rally root is required.");
 const arena=root.querySelector("#paddleRallyArena"),ball=root.querySelector("#paddleRallyBall"),left=root.querySelector("#paddleRallyLeft"),right=root.querySelector("#paddleRallyRight"),leftScore=root.querySelector("#paddleRallyLeftScore"),rightScore=root.querySelector("#paddleRallyRightScore"),status=root.querySelector("#paddleRallyStatus"),pause=root.querySelector("#paddleRallyPause");
 if(![arena,ball,left,right,leftScore,rightScore,status,pause].every(Boolean))throw new Error("Paddle Rally screen is incomplete.");
 let state=createPaddleRallyState(),timer=null,destroyed=false;
 function stop(){if(timer!==null)clearInterval(timer);timer=null;}
 function startTimer(){stop();if(!destroyed&&state.status==="playing")timer=setInterval(()=>{state=tickPaddleRally(state);render();},16);}
 function render(){if(destroyed)return;ball.style.left=(state.ball.x*100)+"%";ball.style.top=(state.ball.y*100)+"%";left.style.top=(state.paddles.left*100)+"%";right.style.top=(state.paddles.right*100)+"%";leftScore.textContent=state.score.left;rightScore.textContent=state.score.right;pause.textContent=state.status==="paused"?"Resume":"Pause";pause.disabled=state.status==="over";status.textContent=state.status==="over"?(state.winner==="left"?"Left player":"Right player")+" wins! Start a new match.":state.status==="paused"?"Paused.":"First to 7 points wins. Left: W/S · Right: ↑/↓.";if(state.status!=="playing")stop();else if(timer===null)startTimer();}
 function move(side,dir){state=movePaddleRally(state,side,dir);render();}
 function onClick(e){const b=e.target.closest("[data-paddle-move]");if(b&&root.contains(b)){const [side,dir]=b.dataset.paddleMove.split(":");move(side,Number(dir));}if(e.target.closest("#paddleRallyPause")){state=pausePaddleRally(state);render();}if(e.target.closest("#paddleRallyRestart")){state=createPaddleRallyState();render();}}
 function onKey(e){if(e.target?.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName||""))return;const map={w:["left",-1],W:["left",-1],s:["left",1],S:["left",1],ArrowUp:["right",-1],ArrowDown:["right",1]};const m=map[e.key];if(m){e.preventDefault();move(...m);}if(e.key==="p"||e.key==="P"){state=pausePaddleRally(state);render();}}
 function onVisibility(){if(document.hidden&&state.status==="playing"){state=pausePaddleRally(state);render();}}
 root.addEventListener("click",onClick);document.addEventListener("keydown",onKey);document.addEventListener("visibilitychange",onVisibility);render();
 return {start(){render();},restart(){state=createPaddleRallyState();render();},getState(){return state;},destroy(){if(destroyed)return;destroyed=true;stop();root.removeEventListener("click",onClick);document.removeEventListener("keydown",onKey);document.removeEventListener("visibilitychange",onVisibility);}};
}
