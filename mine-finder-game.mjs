import {createMineFinderState,revealMineFinderCell,toggleMineFinderFlag,getMineFinderRemaining} from "./mine-finder-logic.mjs";

export function createMineFinderController(root) {
  if(!root) throw new TypeError("Mine Finder root is required.");
  const board=root.querySelector("#mineFinderBoard");
  const status=root.querySelector("#mineFinderStatus");
  const remaining=root.querySelector("#mineFinderRemaining");
  const restartButton=root.querySelector("#mineFinderRestart");
  const flagButton=root.querySelector("#mineFinderFlagMode");
  if(!board||!status||!remaining||!restartButton||!flagButton) throw new Error("Mine Finder screen is incomplete.");
  let state=createMineFinderState(), flagMode=false, destroyed=false;
  function render(){
    if(destroyed)return;
    board.replaceChildren();
    for(let i=0;i<81;i++){
      const cell=document.createElement("button");
      cell.type="button";
      cell.className="mine-cell";
      cell.dataset.cell=String(i);
      const revealed=state.revealed.includes(i), flagged=state.flagged.includes(i), mine=state.mines.includes(i);
      cell.disabled=revealed || state.status!=="playing";
      if(flagged){cell.textContent="⚑";cell.classList.add("flagged");cell.setAttribute("aria-label",`Cell ${i+1}, flagged`);}
      else if(revealed){cell.classList.add("revealed");cell.textContent=mine?"✹":state.counts[i]||"";cell.setAttribute("aria-label",mine?"Mine":`Cell ${i+1}, ${state.counts[i]} nearby mines`);}
      else {cell.textContent="";cell.setAttribute("aria-label",`Hidden cell ${i+1}`);}
      if(state.status==="lost"&&mine){cell.classList.add("mine");cell.textContent="✹";}
      board.append(cell);
    }
    remaining.textContent=String(getMineFinderRemaining(state));
    flagButton.setAttribute("aria-pressed",String(flagMode));
    flagButton.textContent=flagMode?"Flag mode: on":"Flag mode: off";
    status.textContent=state.status==="won"?"All safe cells cleared — you win!":state.status==="lost"?"A mine was revealed. Start a new game to try again.":"Reveal safe cells and use flags to mark the hidden mines.";
  }
  function onClick(event){
    const cell=event.target.closest("[data-cell]");
    if(cell&&board.contains(cell)){
      const index=Number(cell.dataset.cell);
      state=flagMode?toggleMineFinderFlag(state,index):revealMineFinderCell(state,index);
      render();return;
    }
    if(event.target.closest("#mineFinderRestart")){state=createMineFinderState();flagMode=false;render();}
    if(event.target.closest("#mineFinderFlagMode")){flagMode=!flagMode;render();}
  }
  root.addEventListener("click",onClick);
  render();
  return {start:render,restart(){state=createMineFinderState();flagMode=false;render();},getState:()=>state,destroy(){if(destroyed)return;destroyed=true;root.removeEventListener("click",onClick);board.replaceChildren();}};
}
