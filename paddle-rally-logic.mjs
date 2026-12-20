export const PADDLE_WIDTH=0.035;
export const PADDLE_HEIGHT=0.22;
export function createPaddleRallyState(){return {ball:{x:.5,y:.5,vx:.006,vy:.0035},paddles:{left:.5,right:.5},score:{left:0,right:0},status:"playing",winner:null};}
export function movePaddleRally(state,side,direction){if(!state||state.status!=="playing"||!(side in state.paddles)||![-1,1].includes(direction))return state;return {...state,paddles:{...state.paddles,[side]:Math.max(PADDLE_HEIGHT/2,Math.min(1-PADDLE_HEIGHT/2,state.paddles[side]+direction*.055))}};}
export function tickPaddleRally(state){if(!state||state.status!=="playing")return state;let {x,y,vx,vy}=state.ball;let left=state.paddles.left,right=state.paddles.right; y+=vy;if(y<.02||y>.98){y=Math.max(.02,Math.min(.98,y));vy=-vy;}x+=vx;
 if(vx<0&&x<=.075&&x>=.035&&Math.abs(y-left)<=PADDLE_HEIGHT/2+.025){x=.075;vx=Math.abs(vx)*1.04;vy+=((y-left)/PADDLE_HEIGHT)*.004;}
 if(vx>0&&x>=.925&&x<=.965&&Math.abs(y-right)<=PADDLE_HEIGHT/2+.025){x=.925;vx=-Math.abs(vx)*1.04;vy+=((y-right)/PADDLE_HEIGHT)*.004;}
 let score={...state.score},status="playing",winner=null;
 if(x<0){score.right++;x=.5;y=.5;vx=-.006;vy=.0035;}
 if(x>1){score.left++;x=.5;y=.5;vx=.006;vy=-.0035;}
 if(score.left>=7||score.right>=7){status="over";winner=score.left>=7?"left":"right";}
 return {...state,ball:{x,y,vx,vy},score,status,winner};
}
export function pausePaddleRally(state){if(!state)return state;if(state.status==="playing")return {...state,status:"paused"};if(state.status==="paused")return {...state,status:"playing"};return state;}
