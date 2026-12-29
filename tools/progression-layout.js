export const width=194,height=74

export function arrange(ids,edges,states,sizes={},dagre=null,bends=new Map()){
  const size=id=>sizes[id]??{width,height}
  const points=new Map()
  if(dagre){
    try{
      const graph=new dagre.graphlib.Graph()
      graph.setGraph({rankdir:'RL',ranksep:67,nodesep:28,edgesep:10,marginx:26,marginy:26,ranker:'longest-path'})
      graph.setDefaultEdgeLabel(()=>({}))
      for(const id of ids)graph.setNode(id,{...size(id)})
      for(const {source,target} of edges)graph.setEdge(target,source)
      dagre.layout(graph)
      for(const id of ids){
        const v=graph.node(id)
        if(!Number.isFinite(v.x+v.y))throw Error('Invalid coordinates')
        points.set(id,{x:v.x-v.width/2,y:v.y-v.height/2})
      }
      // Keep prerequisite leaves on the left. Route long curves through Dagre's vacant lanes.
      for(const {source,target} of edges){
        const points=graph.edge(target,source).points.slice(1,-1).reverse()
        if(points.length>1)bends.set(source+'>'+target,points)
      }
      return points
    }catch{points.clear();bends.clear()}
  }
  // Compact sparse step numbers and leave room for measured widths.
  const columns=new Map()
  for(const id of [...ids].sort((a,b)=>states.get(a).step-states.get(b).step||a.localeCompare(b))){
    const step=states.get(id).step
    if(!columns.has(step))columns.set(step,[])
    columns.get(step).push(id)
  }
  let x=26
  for(const col of columns.values()){
    let y=26
    for(const id of col){
      points.set(id,{x,y})
      y+=size(id).height+36
    }
    x+=Math.max(...col.map(id=>size(id).width))+67
  }
  return points
}
