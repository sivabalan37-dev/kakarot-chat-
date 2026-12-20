import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createMineFinderState,revealMineFinderCell,toggleMineFinderFlag,getMineFinderRemaining} from "../mine-finder-logic.mjs";
import {getGameById} from "../games.mjs";
const fixed=()=>0;
function safeState(){return {mines:[80],counts:Array(81).fill(0),revealed:[],flagged:[],status:"playing",firstReveal:true};}

test("creates a 9 by 9 board with exactly ten distinct mines",()=>{
 const s=createMineFinderState(fixed);
 assert.equal(s.counts.length,81);assert.equal(s.mines.length,10);assert.equal(new Set(s.mines).size,10);
});
test("flags and unflags hidden cells and tracks remaining mines",()=>{
 let s=safeState();s=toggleMineFinderFlag(s,2);assert.deepEqual(s.flagged,[2]);assert.equal(getMineFinderRemaining(s),9);
 s=toggleMineFinderFlag(s,2);assert.equal(s.flagged.length,0);assert.equal(getMineFinderRemaining(s),10);
});
test("does not flag a revealed cell or exceed ten flags",()=>{
 let s={...safeState(),revealed:[1],flagged:Array.from({length:10},(_,i)=>i+2)};
 assert.equal(toggleMineFinderFlag(s,1),s);assert.equal(toggleMineFinderFlag(s,20),s);
});
test("reveals safe cells and expands empty areas",()=>{
 const s=safeState();const next=revealMineFinderCell(s,0);
 assert.ok(next.revealed.includes(0));assert.ok(next.revealed.length>1);assert.equal(next.status,"won");
});
test("the first reveal is safe even when it initially contains a mine",()=>{
 const s={...safeState(),mines:[0],counts:Array(81).fill(0)};
 const next=revealMineFinderCell(s,0);
 assert.notEqual(next.status,"lost");assert.ok(next.revealed.includes(0));assert.equal(next.mines.includes(0),false);
});
test("a later mine reveal ends the game and reveals the selected mine",()=>{
 const s={...safeState(),mines:[0],counts:Array(81).fill(0)};
 const next=revealMineFinderCell({...s,firstReveal:false},0);assert.equal(next.status,"lost");assert.ok(next.revealed.includes(0));
});
test("cannot reveal flagged, already revealed, invalid or terminal cells",()=>{
 const s={...safeState(),flagged:[1],revealed:[2]};
 assert.equal(revealMineFinderCell(s,1),s);assert.equal(revealMineFinderCell(s,2),s);assert.equal(revealMineFinderCell(s,-1),s);
 const terminal={...s,status:"lost"};assert.equal(revealMineFinderCell(terminal,3),terminal);
});
test("Mine Finder is catalogued and connected to its app screen",()=>{
 const app=readFileSync(new URL("../index.html",import.meta.url),"utf8");
 assert.equal(getGameById("minesweeper").players,"1 player");
 assert.match(app,/id="mineFinderGame"/);assert.match(app,/createMineFinderController/);assert.match(app,/mineFinderFlagMode/);
});
