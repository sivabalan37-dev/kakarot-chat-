export const BREAKOUT_WIDTH = 100;
export const BREAKOUT_HEIGHT = 100;
export const BREAKOUT_COLUMNS = 10;
export const BREAKOUT_ROWS = 5;
export const BREAKOUT_PADDLE_WIDTH = 22;
export const BREAKOUT_BALL_RADIUS = 1.2;

function makeBricks() {
  return Array(BREAKOUT_COLUMNS * BREAKOUT_ROWS).fill(true);
}
function resetBall(state, vx = 0.65, vy = -0.7) {
  return {...state, ball:{x:50,y:70,vx,vy}, paddle:{x:50}};
}
export function createBreakoutState() {
  return {
    bricks: makeBricks(),
    ball:{x:50,y:70,vx:0.65,vy:-0.7},
    paddle:{x:50},
    score:0,
    lives:3,
    level:1,
    status:"playing"
  };
}
export function moveBreakoutPaddle(state, direction) {
  if (!state || state.status !== "playing" || ![-1,1].includes(direction)) return state;
  return {...state,paddle:{x:Math.max(BREAKOUT_PADDLE_WIDTH/2,Math.min(100-BREAKOUT_PADDLE_WIDTH/2,state.paddle.x+direction*7))}};
}
export function setBreakoutPaddle(state, position) {
  if (!state || state.status !== "playing" || !Number.isFinite(position)) return state;
  return {...state,paddle:{x:Math.max(BREAKOUT_PADDLE_WIDTH/2,Math.min(100-BREAKOUT_PADDLE_WIDTH/2,position))}};
}
export function pauseBreakout(state) {
  if (!state) return state;
  if (state.status === "playing") return {...state,status:"paused"};
  if (state.status === "paused") return {...state,status:"playing"};
  return state;
}
export function tickBreakout(state) {
  if (!state || state.status !== "playing") return state;
  const old = state.ball;
  let x = old.x + old.vx, y = old.y + old.vy, vx = old.vx, vy = old.vy;
  if (x < BREAKOUT_BALL_RADIUS) {x=BREAKOUT_BALL_RADIUS;vx=Math.abs(vx);}
  if (x > 100-BREAKOUT_BALL_RADIUS) {x=100-BREAKOUT_BALL_RADIUS;vx=-Math.abs(vx);}
  if (y < 5) {y=5;vy=Math.abs(vy);}
  const paddleTop=91;
  const paddleHalf=BREAKOUT_PADDLE_WIDTH/2;
  if (vy>0 && old.y<=paddleTop && y>=paddleTop && Math.abs(x-state.paddle.x)<=paddleHalf+BREAKOUT_BALL_RADIUS) {
    y=paddleTop-BREAKOUT_BALL_RADIUS;
    const speed=Math.max(0.9,Math.hypot(vx,vy));
    const offset=(x-state.paddle.x)/paddleHalf;
    vx=Math.max(-1.25,Math.min(1.25,offset*speed*0.85));
    vy=-Math.sqrt(Math.max(0.2,speed*speed-vx*vx));
  }
  let bricks=state.bricks;
  let hitIndex=-1;
  for(let row=0;row<BREAKOUT_ROWS&&hitIndex<0;row++)for(let col=0;col<BREAKOUT_COLUMNS;col++){
    const index=row*BREAKOUT_COLUMNS+col;
    if(!bricks[index])continue;
    const left=4.5+col*9.2,right=left+8.1,top=13+row*5.8,bottom=top+4.3;
    if(x>=left-BREAKOUT_BALL_RADIUS&&x<=right+BREAKOUT_BALL_RADIUS&&y>=top-BREAKOUT_BALL_RADIUS&&y<=bottom+BREAKOUT_BALL_RADIUS){hitIndex=index;break;}
  }
  let score=state.score,level=state.level;
  if(hitIndex>=0){
    bricks=bricks.slice();bricks[hitIndex]=false;score+=10*level;
    const row=Math.floor(hitIndex/BREAKOUT_COLUMNS),col=hitIndex%BREAKOUT_COLUMNS;
    const top=13+row*5.8,bottom=top+4.3,left=4.5+col*9.2,right=left+8.1;
    if(old.y<top-BREAKOUT_BALL_RADIUS||old.y>bottom+BREAKOUT_BALL_RADIUS)vy=-vy;else vx=-vx;
  }
  if(hitIndex>=0&&bricks.every(value=>!value)){
    level++;
    return {...state,bricks:makeBricks(),score,level,ball:{x:50,y:70,vx:Math.min(1.2,0.65+level*0.05),vy:-(0.7+Math.min(0.5,level*0.05))},paddle:{x:50}};
  }
  if(y>100+BREAKOUT_BALL_RADIUS){
    const lives=state.lives-1;
    if(lives<=0)return {...state,bricks,score,lives:0,status:"over",ball:{x:50,y:70,vx:0,vy:0}};
    return {...state,bricks,score,lives,ball:{x:50,y:70,vx:0.65,vy:-0.7},paddle:{x:50}};
  }
  return {...state,bricks,score,ball:{x,y,vx,vy}};
}
export function resetBreakout() { return createBreakoutState(); }
