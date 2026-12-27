import fs from 'fs';
import * as d3 from 'd3-geo';
const W=1000,H=1000;
const proj=d3.geoConicConformal().rotate([-17,0]).parallels([40,62]);
const box={type:'Feature',geometry:{type:'MultiPoint',coordinates:[[-10,36],[42,36],[-10,61],[42,61],[17,66],[17,35]]}};
proj.fitExtent([[10,10],[W-10,H-10]],box).clipExtent([[-700,-900],[W+700,H+900]]);
const draw=d3.geoPath(proj).digits(1);
// после округления соседние точки часто совпадают: повторы только раздувают файл
const path=Object.assign((f)=>draw(f)?.replace(/([ML])([^MLZ]+)(?:L\2(?=[LZM]|$))+/g,'$1$2'),{area:draw.area,centroid:draw.centroid})
const fc=JSON.parse(fs.readFileSync('tools/map/regions1800.geojson'));
const out={W,H,land:path(fc.features.find(f=>f.id==='base:land')),reg:{}};
for(const f of fc.features){
  if(f.id==='base:land')continue;
  if(f.id==='lakes'){out.lakes=path(f);continue;}
  if(f.id.startsWith('inner:')){(out.inner??={})[f.id.slice(6)]=path(f);continue;}
  if(f.id.startsWith('union:')){(out.unions??={})[f.id.slice(6)]=path(f);continue;}
  if(f.id.startsWith('state:')){(out.states??={})[f.id.slice(6)]=path(f);continue;}
  const era=f.id.match(/^(state|inner)@(\w+):(.+)$/);
  if(era){const e=((out.eras??={})[era[2]]??={states:{},inner:{}});e[era[1]==='state'?'states':'inner'][era[3]]=path(f);continue;}
  if(f.id.startsWith('state7:')){(out.states7??={})[f.id.slice(7)]=path(f);continue;}
  if(f.id.startsWith('inner7:')){(out.inner7??={})[f.id.slice(7)]=path(f);continue;}
  const a=d3.geoArea(f); if(a>2*Math.PI) console.error('WINDING?',f.id,a);
  // кружок с войсками — в центре самой большой части земли, а не всех островов разом
  const parts=f.geometry.type==='MultiPolygon'?f.geometry.coordinates.map(c=>({type:'Polygon',coordinates:c})):[f.geometry];
  const big=parts.reduce((a,b)=>path.area(b)>path.area(a)?b:a);
  out.reg[f.id]={d:path(f),c:path.centroid(big).map(Math.round)};
}
fs.writeFileSync('src/assets/map1800.json',JSON.stringify(out));
console.log(JSON.stringify(Object.fromEntries(Object.entries(out.reg).map(([k,v])=>[k,v.c]))),'size',JSON.stringify(out).length);
