// Clip the optical segment to the current viewport before drawing.
function visibleRay(l,state,shot){
 if(shot?.done)return null
 let low=l.clipStart/l.dist || 0
 let high=1-(l.clipEnd/l.dist || 0)
 if(low>=high)return null
 const dx=l.X-l.x, dy=l.Y-l.y
 for(const [point,delta,extent] of [[l.x-state.cx,dx,8.5/state.zoom],[l.y-state.cy,dy,6.5/state.zoom]]){
  if(Math.abs(delta)<1e-9){if(Math.abs(point)>extent)return null;continue}
  const a=(-extent-point)/delta,b=(extent-point)/delta
  low=Math.max(low,Math.min(a,b));high=Math.min(high,Math.max(a,b))
  if(low>=high)return null
 }
 return {...l,x:l.x+dx*low,y:l.y+dy*low,X:l.x+dx*high,Y:l.y+dy*high,offset:l.dist*low}
}
