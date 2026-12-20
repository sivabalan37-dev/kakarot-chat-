import {createBlockDropState,dropBlockDrop,getBlockDropCells,moveBlockDrop,pauseBlockDrop,resetBlockDrop,rotateBlockDrop,tickBlockDrop} from "./block-drop-logic.mjs";
export function createBlockDropController(root) {
  if (!root) throw new TypeError("Block Drop root is required.");
  const board=root.querySelector("#blockDropBoard"),status=root.querySelector("#blockDropStatus");
  const score=root.querySelector("#blockDropScore"),lines=root.querySelector("#blockDropLines"),level=root.querySelector("#blockDropLevel");
  const pauseButton=root.querySelector("#blockDropPause"),restartButton=root.querySelector("#blockDropRestart");
  if (![board,status,score,lines,level,pauseButton,restartButton].every(Boolean)) throw new Error("Block Drop screen is incomplete.");
  let state=createBlockDropState(),timer=null,destroyed=false;
  function stopTimer(){if(timer!==null)clearInterval(timer);timer=null;}
  function startTimer(){stopTimer();if(destroyed||state.status!=="playing")return;timer=setInterval(()=>{state=tickBlockDrop(state);render();},Math.max(100,850-(state.level-1)*65));}
  function render(){
    if(destroyed)return;
    board.replaceChildren();
    const cells=getBlockDropCells(state);
    for(let y=0;y<20;y++)for(let x=0;x<10;x++){
      const cell=document.createElement("div"),type=cells[y][x];
      cell.className="block-drop-cell";
      if(type)cell.classList.add("filled","piece-"+type.toLowerCase());
      else cell.setAttribute("aria-hidden","true");
      board.append(cell);
    }
    score.textContent=String(state.score);lines.textContent=String(state.lines);level.textContent=String(state.level);
    pauseButton.textContent=state.status==="paused"?"Resume":"Pause";pauseButton.disabled=state.status==="over";
    status.textContent=state.status==="over"?"Game over. Start a new game to play again.":state.status==="paused"?"Paused.":"Use the buttons or keyboard to move and rotate.";
    if(state.status!=="playing")stopTimer();else if(timer===null)startTimer();
  }
  function action(name){
    if(destroyed)return;
    if(name==="left")state=moveBlockDrop(state,-1);
    else if(name==="right")state=moveBlockDrop(state,1);
    else if(name==="down")state=tickBlockDrop(state);
    else if(name==="rotate")state=rotateBlockDrop(state);
    else if(name==="drop")state=dropBlockDrop(state);
    else if(name==="pause")state=pauseBlockDrop(state);
    else if(name==="restart"){state=resetBlockDrop();stopTimer();}
    render();
  }
  function onClick(event){const control=event.target.closest("[data-block-action]");if(control&&root.contains(control))action(control.dataset.blockAction);}
  function onKeyDown(event){
    const target=event.target;
    if(target&&(target.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(target.tagName)))return;
    const keys={ArrowLeft:"left",ArrowRight:"right",ArrowDown:"down",ArrowUp:"rotate"," ":"drop",p:"pause",P:"pause"};
    const name=keys[event.key];if(!name)return;event.preventDefault();action(name);
  }
  function onVisibility(){if(document.hidden&&state.status==="playing")action("pause");}
  root.addEventListener("click",onClick);document.addEventListener("keydown",onKeyDown);document.addEventListener("visibilitychange",onVisibility);
  render();
  return {
    start(){render();},restart(){action("restart");},getState(){return state;},
    destroy(){if(destroyed)return;destroyed=true;stopTimer();root.removeEventListener("click",onClick);document.removeEventListener("keydown",onKeyDown);document.removeEventListener("visibilitychange",onVisibility);board.replaceChildren();}
  };
}
