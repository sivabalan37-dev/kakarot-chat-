import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {BLOCK_DROP_HEIGHT,BLOCK_DROP_SHAPES,BLOCK_DROP_WIDTH,canBlockDropPlace,createBlockDropPiece,createBlockDropState,dropBlockDrop,getBlockDropCells,lockBlockDropPiece,moveBlockDrop,pauseBlockDrop,resetBlockDrop,rotateBlockDrop,tickBlockDrop} from "../block-drop-logic.mjs";
import {getGameById} from "../games.mjs";
const fixed=()=>0;
function fixture(piece,board=Array.from({length:20},()=>Array(10).fill(null))){
 return {board,piece:{...piece,cells:piece.cells.map(([x,y])=>[x,y])},nextPiece:createBlockDropPiece("O"),score:0,lines:0,level:1,status:"playing"};
}
test("creates an empty 10 by 20 board and valid active piece",()=>{
 const state=createBlockDropState(fixed);
 assert.equal(state.board.length,BLOCK_DROP_HEIGHT);
 assert.ok(state.board.every(row=>row.length===BLOCK_DROP_WIDTH&&row.every(cell=>cell===null)));
 assert.ok(Object.hasOwn(BLOCK_DROP_SHAPES,state.piece.type));
 assert.equal(state.piece.cells.length,4);
});
test("all seven tetrominoes contain four distinct cells",()=>{
 for(const shape of Object.values(BLOCK_DROP_SHAPES)){
  assert.equal(shape.length,4);
  assert.equal(new Set(shape.map(cell=>cell.join(","))).size,4);
 }
});
test("placement detects walls and occupied cells",()=>{
 const piece=createBlockDropPiece("O");
 const empty=Array.from({length:20},()=>Array(10).fill(null));
 assert.equal(canBlockDropPlace(empty,piece),true);
 assert.equal(canBlockDropPlace(empty,{...piece,x:-1}),false);
 empty[0][4]="I";
 assert.equal(canBlockDropPlace(empty,piece),false);
});
test("moves horizontally without mutating the original",()=>{
 const state=fixture(createBlockDropPiece("O"));
 const left=moveBlockDrop(state,-1);
 assert.equal(left.piece.x,state.piece.x-1);
 assert.equal(state.piece.x,3);
 assert.equal(moveBlockDrop(left,-10),left);
});
test("soft drop moves one row and hard drop locks four cells",()=>{
 const state=fixture(createBlockDropPiece("O"));
 assert.equal(tickBlockDrop(state,fixed).piece.y,1);
 const dropped=dropBlockDrop(state,fixed);
 assert.equal(dropped.board.flat().filter(Boolean).length,4);
 assert.equal(dropped.piece.y,0);
});
test("rotation preserves four unique blocks and remains in bounds",()=>{
 const state=fixture(createBlockDropPiece("T"));
 const rotated=rotateBlockDrop(state);
 assert.equal(rotated.piece.cells.length,4);
 assert.equal(new Set(rotated.piece.cells.map(cell=>cell.join(","))).size,4);
 assert.equal(canBlockDropPlace(rotated.board,rotated.piece),true);
});
test("O piece rotation is unchanged",()=>{
 const state=fixture(createBlockDropPiece("O"));
 assert.equal(rotateBlockDrop(state),state);
});
test("clears two completed rows and awards score",()=>{
 const board=Array.from({length:20},()=>Array(10).fill(null));
 board[19]=Array(10).fill("I");board[18]=Array(10).fill("T");
 const piece={type:"O",cells:[[0,0],[1,0],[0,1],[1,1]],x:4,y:16};
 const result=lockBlockDropPiece(fixture(piece,board),fixed);
 assert.equal(result.lines,2);assert.equal(result.score,300);
 assert.equal(result.board.length,20);assert.ok(result.board[0].every(cell=>cell===null));
});
test("level increases every ten cleared rows",()=>{
 const state=createBlockDropState(fixed),board=state.board.map(row=>row.slice());
 board[19]=Array(10).fill("J");
 const piece={type:"O",cells:[[0,0],[1,0],[0,1],[1,1]],x:4,y:16};
 const result=lockBlockDropPiece({...state,board,lines:9,piece},fixed);
 assert.equal(result.lines,10);assert.equal(result.level,2);
});
test("game ends when the next piece cannot spawn",()=>{
 const board=Array.from({length:20},()=>Array(10).fill(null));
 for(let x=3;x<=6;x++)board[1][x]="I";
 const piece={type:"O",cells:[[0,0],[1,0],[0,1],[1,1]],x:4,y:18};
 assert.equal(lockBlockDropPiece(fixture(piece,board),fixed).status,"over");
});
test("pause and resume toggle active games only",()=>{
 const state=createBlockDropState(fixed),paused=pauseBlockDrop(state);
 assert.equal(paused.status,"paused");assert.equal(pauseBlockDrop(paused).status,"playing");
 const over={...state,status:"over"};assert.equal(pauseBlockDrop(over),over);
});
test("reset creates a fresh playable board",()=>{
 const reset=resetBlockDrop(fixed);
 assert.equal(reset.status,"playing");assert.equal(reset.score,0);
 assert.ok(reset.board.flat().every(cell=>cell===null));
});
test("rendered board contains the active falling piece",()=>{
 const state=createBlockDropState(fixed);
 assert.equal(getBlockDropCells(state).flat().filter(Boolean).length,4);
});
test("Block Drop is playable in the catalog and connected to its screen",()=>{
 const app=readFileSync(new URL("../index.html",import.meta.url),"utf8");
 assert.equal(getGameById("block-drop").players,"1 player");
 assert.equal(getGameById("block-drop").playable,true);
 assert.match(app,/id="blockDropGame"/);assert.match(app,/createBlockDropController/);
 assert.match(app,/blockDropPause/);
});
