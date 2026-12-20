import {createCheckersState,getCheckersMoves,moveCheckersPiece,resetCheckers,selectCheckersPiece} from "./checkers-logic.mjs";
export function createCheckersController(root){
 if(!root)throw new TypeError("Checkers root is required.");
 const boardEl=root.querySelector("#checkersBoard"),status=root.querySelector("#checkersStatus"),redScore=root.querySelector("#checkersRedCount"),blackScore=root.querySelector("#checkersBlackCount"),restart=root.querySelector("#checkersRestart");
 if(![boardEl,status,redScore,blackScore,restart].every(Boolean))throw new Error("Checkers screen is incomplete.");
 let state=createCheckersState(),destroyed=false;
 function render(){
  if(destroyed)return;boardEl.replaceChildren();
  const legal=state.selected?getCheckersMoves(state,state.selected.r,state.selected.c):[];
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
   const cell=document.createElement("button");cell.type="button";cell.className="checkers-cell "+((r+c)%2?"dark":"light");
   cell.dataset.row=String(r);cell.dataset.col=String(c);cell.setAttribute("aria-label",`Row ${r+1}, column ${c+1}${state.board[r][c]?", "+state.board[r][c].player+(state.board[r][c].king?" king":"")+" piece":""}`);
   if(state.selected?.r===r&&state.selected?.c===c)cell.classList.add("selected");
   if(legal.some(m=>m.r===r&&m.c===c))cell.classList.add("legal");
   const piece=state.board[r][c];if(piece){const disc=document.createElement("span");disc.className="checkers-piece "+piece.player+(piece.king?" king":"");disc.textContent=piece.king?"♛":"";cell.append(disc);}
   boardEl.append(cell);
  }
  redScore.textContent=String(state.board.flat().filter(p=>p?.player==="red").length);
  blackScore.textContent=String(state.board.flat().filter(p=>p?.player==="black").length);
  status.textContent=state.status==="over"?(state.winner==="red"?"Red":"Black")+" wins!":state.forced?"Continue the capture with the same piece.":(state.turn==="red"?"Red":"Black")+"'s turn"+(getCheckersMoves(state,...(state.selected?[state.selected.r,state.selected.c]:[-1,-1])).length?"":" — select a highlighted piece.");
 }
 function click(event){
  const cell=event.target.closest("[data-row]");if(!cell||!root.contains(cell)||state.status!=="playing")return;
  const r=Number(cell.dataset.row),c=Number(cell.dataset.col);
  if(state.selected){const moved=moveCheckersPiece(state,r,c);if(moved!==state){state=moved;render();return;}}
  state=selectCheckersPiece(state,r,c);render();
 }
 function reset(){state=resetCheckers();render();}
 boardEl.addEventListener("click",click);restart.addEventListener("click",reset);render();
 return {start:render,restart:reset,getState:()=>state,destroy(){if(destroyed)return;destroyed=true;boardEl.removeEventListener("click",click);restart.removeEventListener("click",reset);boardEl.replaceChildren();}};
}
