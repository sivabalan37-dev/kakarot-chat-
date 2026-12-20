import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {BREAKOUT_COLUMNS,BREAKOUT_ROWS,createBreakoutState,moveBreakoutPaddle,pauseBreakout,resetBreakout,setBreakoutPaddle,tickBreakout} from "../breakout-logic.mjs";
import {getGameById} from "../games.mjs";

test("starts with a full brick layout, three lives and level one",()=>{const s=createBreakoutState();assert.equal(s.bricks.length,BREAKOUT_COLUMNS*BREAKOUT_ROWS);assert.ok(s.bricks.every(Boolean));assert.equal(s.lives,3);assert.equal(s.level,1);});
test("paddle movement stays inside both arena edges",()=>{let s=createBreakoutState();for(let i=0;i<20;i++)s=moveBreakoutPaddle(s,-1);assert.ok(s.paddle.x>=11);for(let i=0;i<40;i++)s=moveBreakoutPaddle(s,1);assert.ok(s.paddle.x<=89);});
test("pointer paddle position is clamped and rejects invalid values",()=>{let s=createBreakoutState();assert.equal(setBreakoutPaddle(s,-20).paddle.x,11);assert.equal(setBreakoutPaddle(s,120).paddle.x,89);assert.equal(setBreakoutPaddle(s,NaN),s);});
test("ball bounces off side wall and ceiling",()=>{let s=createBreakoutState();s={...s,bricks:s.bricks.map(()=>false),ball:{x:1.3,y:50,vx:-.65,vy:0}};let n=tickBreakout(s);assert.ok(n.ball.vx>0);s={...s,ball:{x:50,y:5.2,vx:0,vy:-.7}};n=tickBreakout(s);assert.ok(n.ball.vy>0);});
test("paddle contact returns the ball upward",()=>{let s=createBreakoutState();s={...s,bricks:s.bricks.map(()=>false),ball:{x:50,y:90.6,vx:0,vy:.7}};const n=tickBreakout(s);assert.ok(n.ball.vy<0);});
test("a brick hit removes one brick and awards points",()=>{let s=createBreakoutState();s={...s,ball:{x:8.5,y:18.2,vx:0,vy:-.7}};const n=tickBreakout(s);assert.equal(n.bricks.filter(Boolean).length,s.bricks.filter(Boolean).length-1);assert.equal(n.score,10);});
test("clearing the final brick advances level and rebuilds the field",()=>{let s=createBreakoutState();const bricks=s.bricks.map(()=>false);bricks[0]=true;s={...s,bricks,ball:{x:8.5,y:18.2,vx:0,vy:-.7}};const n=tickBreakout(s);assert.equal(n.level,2);assert.equal(n.bricks.length,50);assert.ok(n.bricks.every(Boolean));assert.equal(n.score,10);});
test("missing the paddle costs a life and resets the ball",()=>{let s=createBreakoutState();s={...s,bricks:s.bricks.map(()=>false),ball:{x:50,y:100.5,vx:0,vy:1}};const n=tickBreakout(s);assert.equal(n.lives,2);assert.equal(n.ball.x,50);assert.equal(n.ball.y,70);});
test("losing the final life ends the game and blocks further ticks",()=>{let s=createBreakoutState();s={...s,lives:1,bricks:s.bricks.map(()=>false),ball:{x:50,y:100.5,vx:0,vy:1}};const n=tickBreakout(s);assert.equal(n.status,"over");assert.equal(n.lives,0);assert.equal(tickBreakout(n),n);});
test("pause and resume only toggle active games",()=>{const s=createBreakoutState(),p=pauseBreakout(s);assert.equal(p.status,"paused");assert.equal(pauseBreakout(p).status,"playing");const over={...s,status:"over"};assert.equal(pauseBreakout(over),over);});
test("reset creates a fresh playable game",()=>{const s=resetBreakout();assert.equal(s.status,"playing");assert.equal(s.score,0);assert.equal(s.lives,3);assert.ok(s.bricks.every(Boolean));});
test("Brick Breaker is playable and connected to its Game Library screen",()=>{const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");assert.equal(getGameById("breakout").playable,true);assert.match(html,/id="breakoutArena"/);assert.match(html,/createBreakoutController/);});
