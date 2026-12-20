export const CHECKERS_SIZE=8;
export function createCheckersState(){
 const board=Array.from({length:8},()=>Array(8).fill(null));
 for(let r=0;r<3;r++)for(let c=0;c<8;c++)if((r+c)%2===1)board[r][c]={player:"black",king:false};
 for(let r=5;r<8;r++)for(let c=0;c<8;c++)if((r+c)%2===1)board[r][c]={player:"red",king:false};
 return {board,turn:"red",selected:null,forced:null,status:"playing",winner:null,captures:0};
}
const inside=(r,c)=>r>=0&&r<8&&c>=0&&c<8;
function directions(piece){return piece.king?[-1,1]:piece.player==="red"?[-1]:[1];}
function capturesFor(board,r,c){
 const p=board[r][c];if(!p)return [];
 const out=[];for(const dr of directions(p))for(const dc of [-1,1]){
  const mr=r+dr,mc=c+dc,tr=r+2*dr,tc=c+2*dc;
  if(inside(tr,tc)&&board[mr]?.[mc]&&board[mr][mc].player!==p.player&&!board[tr][tc])out.push({from:{r,c},to:{r:tr,c:tc},capture:{r:mr,c:mc}});
 }return out;
}
function allCaptures(board,player){const out=[];for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(board[r][c]?.player===player)out.push(...capturesFor(board,r,c));return out;}
function simpleMoves(board,r,c){const p=board[r][c];if(!p)return [];const out=[];for(const dr of directions(p))for(const dc of [-1,1]){const nr=r+dr,nc=c+dc;if(inside(nr,nc)&&!board[nr][nc])out.push({r:nr,c:nc});}return out;}
export function getCheckersMoves(state,r,c){
 if(!state||state.status!=="playing"||!inside(r,c))return [];
 const p=state.board[r][c];if(!p||p.player!==state.turn)return [];
 if(state.forced&&(state.forced.r!==r||state.forced.c!==c))return [];
 const captures=capturesFor(state.board,r,c);
 if(captures.length)return captures.map(x=>({...x.to,capture:x.capture}));
 if(state.forced)return [];
 if(allCaptures(state.board,state.turn).length)return [];
 return simpleMoves(state.board,r,c);
}
export function selectCheckersPiece(state,r,c){
 if(!state||state.status!=="playing"||!inside(r,c))return state;
 const p=state.board[r][c];
 if(p?.player===state.turn&&getCheckersMoves(state,r,c).length)return {...state,selected:{r,c}};
 return {...state,selected:null};
}
export function moveCheckersPiece(state,toR,toC){
 if(!state||state.status!=="playing"||!state.selected||!inside(toR,toC))return state;
 const {r,c}=state.selected;const legal=getCheckersMoves(state,r,c);
 const move=legal.find(m=>m.r===toR&&m.c===toC);if(!move)return state;
 const board=state.board.map(row=>row.slice());const piece={...board[r][c]};board[r][c]=null;
 if(move.capture)board[move.capture.r][move.capture.c]=null;
 if((piece.player==="red"&&toR===0)||(piece.player==="black"&&toR===7))piece.king=true;
 board[toR][toC]=piece;
 const captured=!!move.capture;
 const nextCaptures=captured?capturesFor(board,toR,toC):[];
 const forced=nextCaptures.length?{r:toR,c:toC}:null;
 // A chained capture keeps the same player's turn. Otherwise, the other
 // player must have at least one piece and one legal move to continue.
 const nextTurn=forced?state.turn:(state.turn==="red"?"black":"red");
 const nextState={...state,board,turn:nextTurn,selected:forced,forced};
 const nextPlayerPieces=board.flat().filter(x=>x?.player===nextTurn).length;
 const hasMoves=board.some((row,rr)=>row.some((x,cc)=>x?.player===nextTurn&&getCheckersMoves(nextState,rr,cc).length));
 const winner=nextPlayerPieces===0||!hasMoves?piece.player:null;
 return {...nextState,status:winner?"over":"playing",winner,captures:state.captures+(captured?1:0)};
}
export function resetCheckers(){return createCheckersState();}
